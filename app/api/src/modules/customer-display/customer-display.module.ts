import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CustomerDisplayController } from './customer-display.controller.js';
import { CustomerDisplayService } from './customer-display.service.js';

@Module({
  imports: [AuthModule],
  controllers: [CustomerDisplayController],
  providers: [CustomerDisplayService],
  exports: [CustomerDisplayService],
})
export class CustomerDisplayModule {}
