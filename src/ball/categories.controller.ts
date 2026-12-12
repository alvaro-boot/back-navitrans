import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { BallRequest } from '../common/ball-request.js';
import { ParticipantGuard } from '../common/guards.js';
import { BallService } from './ball.service.js';

@Controller('categories')
@UseGuards(ParticipantGuard)
export class CategoriesController {
  constructor(private readonly ball: BallService) {}

  @Get()
  list(@Req() request: BallRequest) {
    return this.ball.list(request.participant!.id);
  }

  @Get(':slug')
  detail(@Param('slug') slug: string, @Req() request: BallRequest) {
    return this.ball.detail(slug, request.participant!.id);
  }

  @Post(':slug/nominate')
  nominate(
    @Param('slug') slug: string,
    @Req() request: BallRequest,
    @Body() body: { nomineeId?: unknown; name?: unknown },
  ) {
    return this.ball.nominate(slug, request.participant!.id, body);
  }

  @Post(':slug/vote')
  vote(
    @Param('slug') slug: string,
    @Req() request: BallRequest,
    @Body() body: { nomineeId?: unknown },
  ) {
    return this.ball.vote(slug, request.participant!.id, body?.nomineeId);
  }
}
