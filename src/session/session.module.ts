import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Admin, Event, Participant, Session } from '../entities';
import { SessionController } from './session.controller';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';

@Module({
  imports: [TypeOrmModule.forFeature([Session, Participant, Admin, Event])],
  controllers: [SessionController],
  providers: [SessionService, SessionGuard],
  exports: [SessionService],
})
export class SessionModule {}
