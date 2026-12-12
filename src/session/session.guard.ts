import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Response } from 'express';
import cookieParser from 'cookie-parser';
import { BallRequest } from '../common/ball-request.js';
import { SessionService } from './session.service.js';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<BallRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    await new Promise<void>((resolve, reject) => {
      cookieParser()(request, response, (error?: unknown) => {
        if (error) reject(error instanceof Error ? error : new Error('Cookie inválida'));
        else resolve();
      });
    });
    await this.sessions.attach(request, response);
    return true;
  }
}
