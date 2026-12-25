import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import {
  RATE_LIMITS,
  RateLimit,
} from './common/decorators/rate-limit.decorator.js';
import { sendResponse } from './common/utils/api-response.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @RateLimit(RATE_LIMITS.PUBLIC_READ)
  getHello() {
    return sendResponse(this.appService.getHello());
  }
}
