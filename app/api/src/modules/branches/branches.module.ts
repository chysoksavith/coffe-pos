import { Module } from '@nestjs/common';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { BranchMenuService } from './branch-menu.service.js';
import { BranchesController } from './branches.controller.js';
import { BranchesService } from './branches.service.js';

@Module({
  imports: [AuthModule],
  controllers: [BranchesController],
  providers: [BranchesService, BranchMenuService, PermissionsGuard],
  exports: [BranchesService, BranchMenuService],
})
export class BranchesModule {}
