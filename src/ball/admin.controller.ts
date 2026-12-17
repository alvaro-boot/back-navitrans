import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { BallRequest } from '../common/ball-request.js';
import { AdminGuard } from '../common/guards.js';
import { SessionService } from '../session/session.service.js';
import { BallService } from './ball.service.js';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly sessions: SessionService,
    private readonly ball: BallService,
  ) {}

  @Post('login')
  login(
    @Req() request: BallRequest,
    @Body() body: { username?: unknown; password?: unknown },
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.sessions.loginAdmin(body?.username, body?.password, request, response);
  }

  @Post('logout')
  logout(
    @Req() request: BallRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.sessions.logoutAdmin(response, request);
  }

  @Get('overview')
  @UseGuards(AdminGuard)
  overview() {
    return this.ball.overview();
  }

  @Post('phase')
  @UseGuards(AdminGuard)
  phase(@Body() body: { phase?: unknown }) {
    return this.ball.advance(body?.phase);
  }

  @Post('process')
  @UseGuards(AdminGuard)
  process(@Body() body: { open?: unknown }) {
    return this.ball.setProcess(body?.open);
  }

  @Post('reset')
  @UseGuards(AdminGuard)
  reset() {
    return this.ball.resetNight();
  }

  @Patch('nominees/:id')
  @UseGuards(AdminGuard)
  renameNominee(@Param('id') id: string, @Body() body: { name?: unknown }) {
    return this.ball.renameNominee(id, body?.name);
  }

  @Delete('nominees/:id')
  @UseGuards(AdminGuard)
  removeNominee(@Param('id') id: string) {
    return this.ball.removeNominee(id);
  }

  @Post('nominees/:id/advance')
  @UseGuards(AdminGuard)
  advance(@Param('id') id: string, @Body() body: { pass?: unknown }) {
    return this.ball.setAdvance(id, body?.pass);
  }

  @Delete('participants/:id')
  @UseGuards(AdminGuard)
  removeParticipant(@Param('id') id: string) {
    return this.ball.removeParticipant(id);
  }
}
