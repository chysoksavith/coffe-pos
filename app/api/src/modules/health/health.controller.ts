import { Controller, Get } from '@nestjs/common';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';
import { sendResponse } from '../../common/utils/api-response.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RateLimit({ limit: 30, ttlMs: 60_000 })
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return sendResponse({ status: 'ok', database: 'connected' }, 'Healthy');
    } catch {
      return sendResponse(
        { status: 'degraded', database: 'disconnected' },
        'Database disconnected',
      );
    }
  }
}
