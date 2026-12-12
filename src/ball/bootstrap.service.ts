import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash } from 'bcryptjs';
import { Not, Repository } from 'typeorm';
import { CATEGORIES } from '../common/catalog.js';
import { Admin, Category, Event } from '../entities.js';

@Injectable()
export class BootstrapService implements OnModuleInit {
  private readonly logger = new Logger(BootstrapService.name);

  constructor(
    @InjectRepository(Event) private readonly events: Repository<Event>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(Admin) private readonly admins: Repository<Admin>,
  ) {}

  async onModuleInit() {
    const existing = await this.events.findOne({ where: { id: 1 } });
    if (!existing) {
      await this.events.save(
        this.events.create({ id: 1, phase: 'nominations', processOpen: true }),
      );
    }

    for (const [index, category] of CATEGORIES.entries()) {
      const current = await this.categories.findOne({ where: { slug: category.slug } });
      if (current) {
        current.name = category.name;
        current.sortOrder = index + 1;
        current.isMention = category.isMention;
        await this.categories.save(current);
      } else {
        await this.categories.save(
          this.categories.create({
            slug: category.slug,
            name: category.name,
            sortOrder: index + 1,
            isMention: category.isMention,
          }),
        );
      }
    }

    const username = (process.env.ADMIN_USER || 'admin').trim() || 'admin';
    const password = process.env.ADMIN_PASSWORD || 'navitrans';
    if (!process.env.ADMIN_PASSWORD) {
      this.logger.warn('ADMIN_PASSWORD no está definido. Se usa la clave de desarrollo.');
    }
    const passwordHash = await hash(password, 10);
    await this.admins.delete({ username: Not(username) });
    const admin = await this.admins.findOne({ where: { username } });
    if (admin) {
      admin.passwordHash = passwordHash;
      await this.admins.save(admin);
    } else {
      await this.admins.save(this.admins.create({ username, passwordHash }));
    }

    const event = await this.events.findOne({ where: { id: 1 } });
    this.logger.log(
      `Lista la noche: ${CATEGORIES.length} categorías, fase ${event?.phase ?? 'nominations'}.`,
    );
  }
}
