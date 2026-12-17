import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { parseAka } from '../common/aka.js';
import {
  Category,
  Event,
  Finalist,
  Nomination,
  Nominee,
  Participant,
  Session,
  Vote,
} from '../entities.js';

type Phase = 'nominations' | 'voting' | 'results';

@Injectable()
export class BallService {
  private readonly logger = new Logger(BallService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Event) private readonly events: Repository<Event>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(Nominee) private readonly nominees: Repository<Nominee>,
    @InjectRepository(Nomination)
    private readonly nominations: Repository<Nomination>,
    @InjectRepository(Finalist) private readonly finalists: Repository<Finalist>,
    @InjectRepository(Vote) private readonly votes: Repository<Vote>,
  ) {}

  async list(participantId: string) {
    const night = await this.night();
    const phase = night.phase;
    const categories = await this.categories.find({ order: { sortOrder: 'ASC' } });
    const [myNominations, myVotes, finalists] = await Promise.all([
      this.nominations.find({
        where: { participantId },
        relations: { nominee: true },
      }),
      this.votes.find({ where: { participantId }, relations: { nominee: true } }),
      this.finalists.find({ relations: { nominee: true } }),
    ]);
    const nominationByCategory = new Map(
      myNominations.map((row) => [row.categoryId, row.nominee.name]),
    );
    const voteByCategory = new Map(
      myVotes.map((row) => [row.categoryId, row.nominee.name]),
    );
    const finalistCount = new Map<string, number>();
    for (const row of finalists) {
      finalistCount.set(row.categoryId, (finalistCount.get(row.categoryId) ?? 0) + 1);
    }
    const leaders = await this.leadersByCategory(phase);

    const payload = categories.map((category) => {
      const count = finalistCount.get(category.id) ?? 0;
      const actionable =
        phase === 'nominations' || (phase === 'voting' && count > 0);
      const myChoiceName =
        phase === 'nominations'
          ? (nominationByCategory.get(category.id) ?? null)
          : phase === 'voting'
            ? (voteByCategory.get(category.id) ?? null)
            : null;
      return {
        slug: category.slug,
        name: category.name,
        isMention: category.isMention,
        sortOrder: category.sortOrder,
        actionable,
        myChoiceName,
        finalistCount: phase === 'nominations' ? null : count,
        leaders: leaders.get(category.id) ?? [],
      };
    });

    const tracked = payload.filter((category) => category.actionable);
    const done = tracked.filter((category) => category.myChoiceName).length;
    return {
      phase,
      open: night.open,
      progress: { done, total: tracked.length },
      categories: payload,
    };
  }

  async detail(slug: string, participantId: string) {
    const night = await this.night();
    const phase = night.phase;
    const category = await this.category(slug);
    const ordered = await this.categories.find({ order: { sortOrder: 'ASC' } });
    const index = ordered.findIndex((item) => item.id === category.id);
    const mine =
      phase === 'voting'
        ? await this.votes.findOne({
            where: { participantId, categoryId: category.id },
            relations: { nominee: true },
          })
        : await this.nominations.findOne({
            where: { participantId, categoryId: category.id },
            relations: { nominee: true },
          });

    let entries: Array<{
      id: string;
      name: string;
      nominations?: number;
      votes?: number;
      winner?: boolean;
    }> = [];

    if (phase === 'nominations') {
      const nominees = await this.nominees.find({
        where: { categoryId: category.id },
      });
      entries = nominees
        .map((nominee) => ({
          id: nominee.id,
          name: nominee.name,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    } else {
      const rows = await this.finalists.find({
        where: { categoryId: category.id },
        relations: { nominee: true },
        order: { rank: 'ASC', nominationCount: 'DESC' },
      });
      const counts = await this.voteCounts(category.id);
      const max = Math.max(0, ...rows.map((row) => counts.get(row.nomineeId) ?? 0));
      entries = rows.map((row) => {
        const votes = counts.get(row.nomineeId) ?? 0;
        return {
          id: row.nomineeId,
          name: row.nominee.name,
          nominations: row.nominationCount,
          ...(phase === 'results'
            ? { votes, winner: max > 0 && votes === max }
            : {}),
        };
      });
      if (phase === 'results') {
        entries.sort((a, b) => {
          const byVotes = (b.votes ?? 0) - (a.votes ?? 0);
          if (byVotes !== 0) return byVotes;
          return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
        });
      }
    }

    return {
      phase,
      open: night.open,
      step: {
        index: index + 1,
        total: ordered.length,
        prev: index > 0 ? ordered[index - 1].slug : null,
        next: index >= 0 && index < ordered.length - 1 ? ordered[index + 1].slug : null,
      },
      category: {
        slug: category.slug,
        name: category.name,
        isMention: category.isMention,
        sortOrder: category.sortOrder,
      },
      tied: entries.length > 5,
      shortList: entries.length > 0 && entries.length < 5,
      entries,
      myChoiceId: mine?.nomineeId ?? null,
      myChoiceName: mine?.nominee.name ?? null,
    };
  }

  async nominate(slug: string, participantId: string, body: { nomineeId?: unknown; name?: unknown }) {
    const category = await this.category(slug);
    const nomineeId = typeof body.nomineeId === 'string' ? body.nomineeId : '';
    const parsed = nomineeId ? null : parseAka(body.name);
    if (!nomineeId && !parsed) {
      throw new BadRequestException(
        'El AKA necesita entre 2 y 40 caracteres: letras, números y espacios.',
      );
    }

    await this.dataSource.transaction(async (tx) => {
      const event = await tx.findOne(Event, { where: { id: 1 } });
      if (event?.phase !== 'nominations') {
        throw new ConflictException('Las nominaciones ya están cerradas.');
      }
      if (event.processOpen === false) {
        throw new ConflictException('Las nominaciones están en pausa.');
      }
      const nominee = nomineeId
        ? await tx.findOne(Nominee, { where: { id: nomineeId, categoryId: category.id } })
        : await this.findOrCreateNominee(tx.getRepository(Nominee), category.id, parsed!);
      if (!nominee) throw new BadRequestException('Esa persona no está en la lista.');

      const current = await tx.findOne(Nomination, {
        where: { participantId, categoryId: category.id },
      });
      if (current?.nomineeId === nominee.id) return;
      if (current) {
        await tx.delete(Nomination, { id: current.id });
        await this.recount(tx.getRepository(Nominee), tx.getRepository(Nomination), current.nomineeId);
      }
      await tx.save(
        tx.create(Nomination, {
          participantId,
          categoryId: category.id,
          nomineeId: nominee.id,
        }),
      );
      await this.recount(tx.getRepository(Nominee), tx.getRepository(Nomination), nominee.id);
    });

    return this.detail(slug, participantId);
  }

  async vote(slug: string, participantId: string, nomineeId: unknown) {
    const category = await this.category(slug);
    if (typeof nomineeId !== 'string' || nomineeId.trim() === '') {
      throw new BadRequestException('Elige a alguien de la papeleta.');
    }

    await this.dataSource.transaction(async (tx) => {
      const event = await tx.findOne(Event, { where: { id: 1 } });
      if (event?.phase !== 'voting') {
        throw new ConflictException(
          event?.phase === 'nominations'
            ? 'La votación todavía no abre.'
            : 'La votación ya está cerrada.',
        );
      }
      if (event.processOpen === false) {
        throw new ConflictException('La votación está en pausa.');
      }
      const finalist = await tx.findOne(Finalist, {
        where: { categoryId: category.id, nomineeId },
      });
      if (!finalist) throw new BadRequestException('Esa persona no pasó a votación.');
      const current = await tx.findOne(Vote, {
        where: { participantId, categoryId: category.id },
      });
      if (current) {
        current.nomineeId = nomineeId;
        await tx.save(current);
      } else {
        await tx.save(
          tx.create(Vote, {
            participantId,
            categoryId: category.id,
            nomineeId,
          }),
        );
      }
    });

    return this.detail(slug, participantId);
  }

  async overview() {
    const night = await this.night();
    const phase = night.phase;
    const [participants, nominationRows, voteRows, categories] = await Promise.all([
      this.dataSource.getRepository(Participant).find(),
      this.nominations.find({ relations: { participant: true } }),
      this.votes.find({ relations: { participant: true, nominee: true } }),
      this.categories.find({
        order: { sortOrder: 'ASC' },
        relations: { nominees: true, finalists: true },
      }),
    ]);
    const voteGroups = await this.votes
      .createQueryBuilder('vote')
      .select('vote.nomineeId', 'nomineeId')
      .addSelect('COUNT(*)', 'total')
      .groupBy('vote.nomineeId')
      .getRawMany<{ nomineeId: string; total: string }>();
    const votesByNominee = new Map(
      voteGroups.map((row) => [row.nomineeId, Number(row.total)]),
    );
    const categoryName = new Map(categories.map((category) => [category.id, category.name]));
    const nominatedBy = new Map<string, string[]>();
    const votedBy = new Map<string, string[]>();
    const nominationsByPerson = new Map<string, { category: string; nominee: string }[]>();
    const votesByPerson = new Map<string, { category: string; nominee: string }[]>();
    const nomineeName = new Map<string, string>();
    for (const category of categories) {
      for (const nominee of category.nominees) nomineeName.set(nominee.id, nominee.name);
    }
    for (const row of nominationRows) {
      const aka = row.participant?.aka;
      if (!aka) continue;
      const names = nominatedBy.get(row.nomineeId) ?? [];
      names.push(aka);
      nominatedBy.set(row.nomineeId, names);
      const book = nominationsByPerson.get(row.participantId) ?? [];
      book.push({
        category: categoryName.get(row.categoryId) ?? '',
        nominee: nomineeName.get(row.nomineeId) ?? '',
      });
      nominationsByPerson.set(row.participantId, book);
    }
    for (const row of voteRows) {
      const aka = row.participant?.aka;
      if (!aka) continue;
      const names = votedBy.get(row.nomineeId) ?? [];
      names.push(aka);
      votedBy.set(row.nomineeId, names);
      const book = votesByPerson.get(row.participantId) ?? [];
      book.push({
        category: categoryName.get(row.categoryId) ?? '',
        nominee: row.nominee?.name ?? nomineeName.get(row.nomineeId) ?? '',
      });
      votesByPerson.set(row.participantId, book);
    }
    const advancingIds = new Map<string, Set<string>>();
    if (phase === 'nominations') {
      for (const category of categories) {
        advancingIds.set(
          category.id,
          new Set(category.nominees.filter((nominee) => nominee.advances).map((nominee) => nominee.id)),
        );
      }
    } else {
      for (const category of categories) {
        advancingIds.set(
          category.id,
          new Set(category.finalists.map((finalist) => finalist.nomineeId)),
        );
      }
    }

    const byName = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });
    return {
      phase,
      open: night.open,
      participantCount: participants.length,
      nominationCount: nominationRows.length,
      voteCount: voteRows.length,
      people: participants
        .map((person) => ({
          id: person.id,
          aka: person.aka,
          nominations: nominationsByPerson.get(person.id) ?? [],
          votes: votesByPerson.get(person.id) ?? [],
        }))
        .sort((a, b) => byName(a.aka, b.aka)),
      categories: categories.map((category) => ({
        slug: category.slug,
        name: category.name,
        isMention: category.isMention,
        sortOrder: category.sortOrder,
        nominees: [...category.nominees]
          .map((nominee) => ({
            id: nominee.id,
            name: nominee.name,
            nominations: nominee.nominationCount,
            votes: votesByNominee.get(nominee.id) ?? 0,
            advancing: advancingIds.get(category.id)?.has(nominee.id) ?? false,
            nominatedBy: (nominatedBy.get(nominee.id) ?? []).sort(byName),
            votedBy: (votedBy.get(nominee.id) ?? []).sort(byName),
          }))
          .sort((a, b) =>
            phase === 'nominations' ? b.nominations - a.nominations : b.votes - a.votes,
          ),
      })),
    };
  }

  async advance(next: unknown) {
    if (next !== 'voting' && next !== 'results') {
      throw new BadRequestException('La fase no es válida.');
    }
    if (next === 'voting') {
      await this.openVoting();
      this.logger.log('Fase -> voting');
    } else {
      const result = await this.events.update(
        { id: 1, phase: 'voting' },
        { phase: 'results', processOpen: false },
      );
      if (!result.affected) {
        throw new ConflictException('La noche no está en votación.');
      }
      this.logger.log('Fase -> results');
    }
    return { phase: next, open: next === 'voting' };
  }

  async setProcess(open: unknown) {
    if (typeof open !== 'boolean') {
      throw new BadRequestException('Indica si el proceso queda activo.');
    }
    const event = await this.events.findOne({ where: { id: 1 } });
    if (!event) throw new NotFoundException('La noche no está lista.');
    if (event.phase === 'results') {
      throw new ConflictException('Los resultados ya están publicados.');
    }
    event.processOpen = open;
    await this.events.save(event);
    this.logger.log(`${event.phase} ${open ? 'activo' : 'en pausa'}`);
    return { phase: event.phase, open };
  }

  async reveal() {
    const night = await this.night();
    if (night.phase !== 'results') return { published: false, categories: [] };
    const [categories, grouped] = await Promise.all([
      this.categories.find({
        order: { sortOrder: 'ASC' },
        relations: { finalists: { nominee: true } },
      }),
      this.votes
        .createQueryBuilder('vote')
        .select('vote.nomineeId', 'nomineeId')
        .addSelect('COUNT(*)', 'total')
        .groupBy('vote.nomineeId')
        .getRawMany<{ nomineeId: string; total: string }>(),
    ]);
    const counts = new Map(grouped.map((row) => [row.nomineeId, Number(row.total)]));
    return {
      published: true,
      categories: categories.map((category) => {
        const rows = category.finalists ?? [];
        const max = Math.max(0, ...rows.map((row) => counts.get(row.nomineeId) ?? 0));
        const winners = rows
          .filter((row) => row.nominee && max > 0 && (counts.get(row.nomineeId) ?? 0) === max)
          .map((row) => ({
            name: row.nominee.name,
            votes: counts.get(row.nomineeId) ?? 0,
          }))
          .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
        return {
          slug: category.slug,
          name: category.name,
          isMention: category.isMention,
          sortOrder: category.sortOrder,
          winners,
        };
      }),
    };
  }

  async renameNominee(id: string, rawName: unknown) {
    this.assertNomineeId(id);
    const parsed = parseAka(rawName);
    if (!parsed) {
      throw new BadRequestException(
        'El nombre necesita entre 2 y 40 caracteres: letras, números y espacios.',
      );
    }
    await this.dataSource.transaction(async (tx) => {
      const nominee = await tx.findOne(Nominee, { where: { id } });
      if (!nominee) throw new NotFoundException('Esa persona ya no está en la lista.');
      if (nominee.nameNormalized === parsed.normalized) {
        if (nominee.name !== parsed.display) {
          await tx.update(Nominee, { id: nominee.id }, { name: parsed.display });
        }
        return;
      }
      const other = await tx.findOne(Nominee, {
        where: { categoryId: nominee.categoryId, nameNormalized: parsed.normalized },
      });
      if (!other) {
        await tx.update(Nominee, { id: nominee.id }, {
          name: parsed.display,
          nameNormalized: parsed.normalized,
        });
        return;
      }
      await this.mergeNominee(tx, nominee, other);
    });
    this.logger.log(`Nominada corregida: ${parsed.display}`);
    return this.overview();
  }

  async setAdvance(id: string, pass: unknown) {
    this.assertNomineeId(id);
    if (typeof pass !== 'boolean') {
      throw new BadRequestException('Indica si esa persona pasa a votación.');
    }
    await this.dataSource.transaction(async (tx) => {
      const nominee = await tx.findOne(Nominee, { where: { id } });
      if (!nominee) throw new NotFoundException('Esa persona ya no está en la lista.');
      const event = await tx.findOne(Event, { where: { id: 1 } });
      if (!event || event.phase === 'results') {
        throw new ConflictException('Los resultados ya están publicados.');
      }
      nominee.advances = pass;
      await tx.save(nominee);
      if (event.phase !== 'voting') return;
      if (pass) {
        const existing = await tx.findOne(Finalist, { where: { nomineeId: nominee.id } });
        if (!existing) {
          const rank = (await tx.count(Finalist, { where: { categoryId: nominee.categoryId } })) + 1;
          await tx.save(
            tx.create(Finalist, {
              categoryId: nominee.categoryId,
              nomineeId: nominee.id,
              nominationCount: nominee.nominationCount,
              rank,
            }),
          );
        }
        return;
      }
      await tx.delete(Vote, { nomineeId: nominee.id });
      await tx.delete(Finalist, { nomineeId: nominee.id });
    });
    this.logger.log(pass ? 'Pasa a votación' : 'Sale de la votación');
    return this.overview();
  }

  async removeParticipant(id: string) {
    this.assertNomineeId(id);
    await this.dataSource.transaction(async (tx) => {
      const person = await tx.findOne(Participant, { where: { id } });
      if (!person) throw new NotFoundException('Ese AKA ya no está.');
      const nominations = await tx.find(Nomination, { where: { participantId: id } });
      await tx.delete(Nomination, { participantId: id });
      for (const row of nominations) {
        await this.recount(
          tx.getRepository(Nominee),
          tx.getRepository(Nomination),
          row.nomineeId,
        );
      }
      await tx.delete(Vote, { participantId: id });
      await tx.delete(Session, { participantId: id });
      await tx.delete(Participant, { id });
    });
    this.logger.log('AKA eliminado con sus nominaciones y votos');
    return this.overview();
  }

  async removeNominee(id: string) {
    this.assertNomineeId(id);
    await this.dataSource.transaction(async (tx) => {
      const nominee = await tx.findOne(Nominee, { where: { id } });
      if (!nominee) throw new NotFoundException('Esa persona ya no está en la lista.');
      await this.deleteNominee(tx, nominee.id);
    });
    this.logger.log('Nominada eliminada');
    return this.overview();
  }

  async resetNight() {
    await this.dataSource.transaction(async (tx) => {
      await tx.createQueryBuilder().delete().from(Vote).execute();
      await tx.createQueryBuilder().delete().from(Nomination).execute();
      await tx.createQueryBuilder().delete().from(Finalist).execute();
      await tx.createQueryBuilder().delete().from(Nominee).execute();
      await tx
        .createQueryBuilder()
        .delete()
        .from(Session)
        .where('"participantId" IS NOT NULL')
        .execute();
      await tx.createQueryBuilder().delete().from(Participant).execute();
      await tx.update(Event, { id: 1 }, { phase: 'nominations', processOpen: true });
    });
    this.logger.log('Noche reiniciada: sin AKA, nominaciones ni votos');
    return this.overview();
  }

  private async openVoting() {
    await this.dataSource.transaction(async (tx) => {
      const event = await tx.findOne(Event, { where: { id: 1 } });
      if (!event || event.phase !== 'nominations') {
        throw new ConflictException('Las nominaciones ya están cerradas.');
      }
      await tx.createQueryBuilder().delete().from(Finalist).execute();
      const categories = await tx.find(Category, { relations: { nominees: true } });
      for (const category of categories) {
        const picked = category.nominees
          .filter((nominee) => nominee.advances)
          .sort((a, b) => {
            if (b.nominationCount !== a.nominationCount) return b.nominationCount - a.nominationCount;
            return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
          });
        for (const [index, person] of picked.entries()) {
          await tx.save(
            tx.create(Finalist, {
              categoryId: category.id,
              nomineeId: person.id,
              nominationCount: person.nominationCount,
              rank: index + 1,
            }),
          );
        }
      }
      event.phase = 'voting';
      event.processOpen = true;
      await tx.save(event);
    });
  }

  private async night(): Promise<{ phase: Phase; open: boolean }> {
    const event = await this.events.findOne({ where: { id: 1 } });
    const phase: Phase =
      event?.phase === 'voting' || event?.phase === 'results' ? event.phase : 'nominations';
    return { phase, open: event?.processOpen !== false && phase !== 'results' };
  }

  private async phase(): Promise<Phase> {
    return (await this.night()).phase;
  }

  private async category(slug: string) {
    const category = await this.categories.findOne({ where: { slug } });
    if (!category) throw new NotFoundException('Esa categoría no existe.');
    return category;
  }

  private async voteCounts(categoryId: string) {
    const rows = await this.votes
      .createQueryBuilder('vote')
      .select('vote.nomineeId', 'nomineeId')
      .addSelect('COUNT(*)', 'total')
      .where('vote.categoryId = :categoryId', { categoryId })
      .groupBy('vote.nomineeId')
      .getRawMany<{ nomineeId: string; total: string }>();
    return new Map(rows.map((row) => [row.nomineeId, Number(row.total)]));
  }

  private async leadersByCategory(phase: Phase) {
    const map = new Map<string, string[]>();
    if (phase !== 'results') return map;
    const finalists = await this.finalists.find({ relations: { nominee: true } });
    const counts = new Map<string, number>();
    const grouped = await this.votes
      .createQueryBuilder('vote')
      .select('vote.nomineeId', 'nomineeId')
      .addSelect('COUNT(*)', 'total')
      .groupBy('vote.nomineeId')
      .getRawMany<{ nomineeId: string; total: string }>();
    for (const row of grouped) counts.set(row.nomineeId, Number(row.total));
    const byCategory = new Map<string, Finalist[]>();
    for (const row of finalists) {
      const list = byCategory.get(row.categoryId) ?? [];
      list.push(row);
      byCategory.set(row.categoryId, list);
    }
    for (const [categoryId, rows] of byCategory) {
      const max = Math.max(0, ...rows.map((row) => counts.get(row.nomineeId) ?? 0));
      map.set(
        categoryId,
        max === 0
          ? []
          : rows
              .filter((row) => (counts.get(row.nomineeId) ?? 0) === max)
              .map((row) => row.nominee.name),
      );
    }
    return map;
  }

  private assertNomineeId(id: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      throw new NotFoundException('Esa persona ya no está en la lista.');
    }
  }

  private async mergeNominee(tx: EntityManager, source: Nominee, target: Nominee) {
    await this.moveToNominee(tx, Nomination, source.id, target.id);
    await this.moveToNominee(tx, Vote, source.id, target.id);
    const sourceFinalist = await tx.findOne(Finalist, { where: { nomineeId: source.id } });
    const targetFinalist = await tx.findOne(Finalist, { where: { nomineeId: target.id } });
    if (sourceFinalist && !targetFinalist) {
      sourceFinalist.nomineeId = target.id;
      await tx.save(sourceFinalist);
    }
    await this.deleteNominee(tx, source.id);
    const nominationCount = await tx.count(Nomination, { where: { nomineeId: target.id } });
    await tx.update(Nominee, { id: target.id }, { nominationCount });
    await tx.update(Finalist, { nomineeId: target.id }, { nominationCount });
  }

  private async moveToNominee(
    tx: EntityManager,
    entity: typeof Nomination | typeof Vote,
    sourceId: string,
    targetId: string,
  ) {
    const rows = await tx.find(entity, { where: { nomineeId: sourceId } });
    for (const row of rows) {
      const occupied = await tx.findOne(entity, {
        where: { participantId: row.participantId, categoryId: row.categoryId },
      });
      if (occupied && occupied.id !== row.id) {
        await tx.delete(entity, { id: row.id });
        continue;
      }
      row.nomineeId = targetId;
      await tx.save(row);
    }
  }

  private async deleteNominee(tx: EntityManager, nomineeId: string) {
    await tx.delete(Nomination, { nomineeId });
    await tx.delete(Vote, { nomineeId });
    await tx.delete(Finalist, { nomineeId });
    await tx.delete(Nominee, { id: nomineeId });
  }

  private async findOrCreateNominee(
    nominees: Repository<Nominee>,
    categoryId: string,
    parsed: { display: string; normalized: string },
  ) {
    const existing = await nominees.findOne({
      where: { categoryId, nameNormalized: parsed.normalized },
    });
    if (existing) return existing;
    return nominees.save(
      nominees.create({
        categoryId,
        name: parsed.display,
        nameNormalized: parsed.normalized,
        nominationCount: 0,
      }),
    );
  }

  private async recount(
    nominees: Repository<Nominee>,
    nominations: Repository<Nomination>,
    nomineeId: string,
  ) {
    const nominationCount = await nominations.count({ where: { nomineeId } });
    if (nominationCount === 0) {
      await nominations.manager.delete(Vote, { nomineeId });
      await nominations.manager.delete(Finalist, { nomineeId });
      await nominees.delete({ id: nomineeId });
      return;
    }
    await nominees.update({ id: nomineeId }, { nominationCount });
  }
}
