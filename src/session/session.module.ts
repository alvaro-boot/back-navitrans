import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Admin, Event, Participant, Session } from '../entities.js';
import { SessionController } from './session.controller.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Session, Participant, Admin, Event])],
  controllers: [SessionController],
  providers: [SessionService, SessionGuard],
  exports: [SessionService],
})
export class SessionModule {}
