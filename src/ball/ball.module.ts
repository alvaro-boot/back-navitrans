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
} from '../entities.js';
import { SessionModule } from '../session/session.module.js';
import { AdminController } from './admin.controller.js';
import { BallService } from './ball.service.js';
import { BootstrapService } from './bootstrap.service.js';
import { CategoriesController } from './categories.controller.js';
import { ResultsController } from './results.controller.js';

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
  controllers: [CategoriesController, AdminController, ResultsController],
  providers: [BallService, BootstrapService],
})
export class BallModule {}
