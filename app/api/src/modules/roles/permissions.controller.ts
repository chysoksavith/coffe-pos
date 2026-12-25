import { Controller, Get, UseGuards } from '@nestjs/common';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import { RolesService } from './roles.service.js';

@Controller('permissions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PermissionsController {
  constructor(private readonly rolesService: RolesService) {}

  /** Lists all permissions grouped by resource group. */
  @Get()
  @RequirePermissions('role:read')
  async findAll() {
    const groups = await this.rolesService.listPermissionsGrouped();
    return sendSuccess(groups, 'Permissions fetched');
  }
}
