import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { BallRequest } from './ball-request.js';

@Injectable()
export class ParticipantGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<BallRequest>();
    if (!request.participant) {
      throw new UnauthorizedException('Entra con tu AKA para continuar.');
    }
    return true;
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<BallRequest>();
    if (!request.admin) {
      throw new UnauthorizedException('Entra a la mesa para continuar.');
    }
    return true;
  }
}
