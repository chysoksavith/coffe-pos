import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ErrorLogsController } from './error-logs.controller.js';
import { ErrorLogsService } from './error-logs.service.js';
import { TelegramService } from './telegram.service.js';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [ErrorLogsController],
  providers: [ErrorLogsService, TelegramService],
  exports: [ErrorLogsService, TelegramService],
})
export class ErrorLogsModule {}
