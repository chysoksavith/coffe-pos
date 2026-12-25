import { Module } from '@nestjs/common';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { ModifiersController } from './modifiers.controller.js';
import { ModifiersService } from './modifiers.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ModifiersController],
  providers: [ModifiersService, PermissionsGuard],
  exports: [ModifiersService],
})
export class ModifiersModule {}
