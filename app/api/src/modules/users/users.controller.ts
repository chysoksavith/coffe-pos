import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { sendList, sendSuccess } from '../../common/utils/api-response.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { ResetUserPasswordDto } from './dto/reset-user-password.dto.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** Lists paginated users with optional search, role, and active filters. */
  @Get()
  @RequirePermissions('user:read')
  async findAll(@Query() query: ListUsersQueryDto) {
    const result = await this.usersService.listUsers(query);
    return sendList(
      result.items,
      result.total,
      result.page,
      result.limit,
      'Users fetched',
    );
  }

  /** Fetches a single user by ID. */
  @Get(':id')
  @RequirePermissions('user:read')
  async findOne(@Param('id') id: string) {
    const user = await this.usersService.getUserById(id);
    return sendSuccess(user, 'User fetched');
  }

  /** Creates a new staff user account. */
  @Post()
  @RequirePermissions('user:manage')
  async create(@Body() dto: CreateUserDto) {
    const user = await this.usersService.createUser(dto);
    return sendSuccess(user, 'User created');
  }

  /** Updates a user's profile details. */
  @Patch(':id')
  @RequirePermissions('user:manage')
  async update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    const user = await this.usersService.updateUser(id, dto);
    return sendSuccess(user, 'User updated');
  }

  /** Assigns a new role to the specified user. */
  @Patch(':id/role')
  @RequirePermissions('user:manage')
  async updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.usersService.updateUserRole(id, dto, actor.id);
    return sendSuccess(user, 'User role updated');
  }

  /** Activates or deactivates the specified user account. */
  @Patch(':id/status')
  @RequirePermissions('user:manage')
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.usersService.updateUserStatus(id, dto, actor.id);
    return sendSuccess(user, 'User status updated');
  }

  /** Resets the specified user's password. */
  @Patch(':id/password')
  @RequirePermissions('user:manage')
  async resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetUserPasswordDto,
  ) {
    const result = await this.usersService.resetUserPassword(id, dto);
    return sendSuccess(result, 'User password reset');
  }
}
