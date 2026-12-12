import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Admin,
  Category,
  Event,
  Finalist,
  Nomination,
  Nominee,
  Participant,
  Vote,
} from '../entities';
import { SessionModule } from '../session/session.module';
import { AdminController } from './admin.controller';
import { BallService } from './ball.service';
import { BootstrapService } from './bootstrap.service';
import { CategoriesController } from './categories.controller';

@Module({
  imports: [
    SessionModule,
    TypeOrmModule.forFeature([
      Event,
      Category,
      Nominee,
      Nomination,
      Finalist,
      Vote,
      Participant,
      Admin,
    ]),
  ],
  controllers: [CategoriesController, AdminController],
  providers: [BallService, BootstrapService],
})
export class BallModule {}
