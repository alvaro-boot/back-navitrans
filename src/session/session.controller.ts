import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { BallRequest } from '../common/ball-request.js';
import { SessionService } from './session.service.js';

@Controller()
export class SessionController {
  constructor(private readonly sessions: SessionService) {}

  @Post('session')
  enter(
    @Req() request: BallRequest,
    @Body() body: { aka?: unknown },
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.sessions.enterAka(body?.aka, request, response);
  }

  @Post('logout')
  logout(
    @Req() request: BallRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.sessions.logout(response, request);
  }

  @Get('me')
  me(@Req() request: BallRequest) {
    return this.sessions.me(request);
  }

  @Get('event')
  async event(@Req() request: BallRequest) {
    const me = await this.sessions.me(request);
    return { phase: me.phase, open: me.open };
  }
}
