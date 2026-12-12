import { Controller, Get } from '@nestjs/common';
import { BallService } from './ball.service.js';

@Controller()
export class ResultsController {
  constructor(private readonly ball: BallService) {}

  @Get('results')
  reveal() {
    return this.ball.reveal();
  }
}
