import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { RolesService } from './roles.service.js';

@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  /** Lists all roles with permissions and user counts. */
  @Get()
  @RequirePermissions('role:read')
  async findAll() {
    const roles = await this.rolesService.listRoles();
    return sendSuccess(roles, 'Roles fetched');
  }

  /** Fetches a single role by ID. */
  @Get(':id')
  @RequirePermissions('role:read')
  async findOne(@Param('id') id: string) {
    const role = await this.rolesService.getRoleById(id);
    return sendSuccess(role, 'Role fetched');
  }

  /** Creates a new role with optional permissions. */
  @Post()
  @RequirePermissions('role:manage')
  async create(
    @Body() dto: CreateRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const role = await this.rolesService.createRole(dto, actor);
    return sendSuccess(role, 'Role created');
  }

  /** Updates an existing role and its permission assignments. */
  @Patch(':id')
  @RequirePermissions('role:manage')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const role = await this.rolesService.updateRole(id, dto, actor);
    return sendSuccess(role, 'Role updated');
  }

  /** Deletes a non-system role with no assigned users. */
  @Delete(':id')
  @RequirePermissions('role:manage')
  async remove(@Param('id') id: string) {
    const result = await this.rolesService.deleteRole(id);
    return sendSuccess(result, 'Role deleted');
  }
}
