import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import {
  RATE_LIMITS,
  RateLimit,
} from '../../common/decorators/rate-limit.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { sendList, sendSuccess } from '../../common/utils/api-response.js';
import { AssignUserBranchesDto } from './dto/assign-user-branches.dto.js';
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

  /** Lists paginated users scoped to the actor's accessible branches. */
  @Get()
  @RequirePermissions('user:read')
  async findAll(
    @Query() query: ListUsersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.usersService.listUsers(query, actor);
    return sendList(
      result.items,
      result.total,
      result.page,
      result.limit,
      'Users fetched',
    );
  }

  /** Fetches a single user by ID after verifying branch access. */
  @Get(':id')
  @RequirePermissions('user:read')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.usersService.getUserById(id, actor);
    return sendSuccess(user, 'User fetched');
  }

  /** Creates a new staff user account within the actor's authorized branch(es). */
  @Post()
  @RequirePermissions('user:manage')
  async create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.usersService.createUser(dto, actor);
    return sendSuccess(user, 'User created');
  }

  /** Updates a user's profile details within the actor's authorized branch(es). */
  @Patch(':id')
  @RequirePermissions('user:manage')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.usersService.updateUser(id, dto, actor);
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
    const user = await this.usersService.updateUserRole(id, dto, actor);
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
    const user = await this.usersService.updateUserStatus(id, dto, actor);
    return sendSuccess(user, 'User status updated');
  }

  /** Resets the specified user's password and revokes their active sessions. */
  @Patch(':id/password')
  @RequirePermissions('user:manage')
  @RateLimit(RATE_LIMITS.STRICT)
  async resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetUserPasswordDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.usersService.resetUserPassword(id, dto, actor);
    return sendSuccess(result, 'User password reset');
  }

  /** Assigns one or more branches to the specified staff user. */
  @Put(':id/branches')
  @RequirePermissions('user:manage')
  async assignBranches(
    @Param('id') id: string,
    @Body() dto: AssignUserBranchesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.usersService.assignUserBranches(id, dto, actor);
    return sendSuccess(user, 'User branches updated');
  }

  /** Deletes a staff user account. */
  @Delete(':id')
  @RequirePermissions('user:manage')
  async remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.usersService.deleteUser(id, actor);
    return sendSuccess(result, 'User deleted');
  }
}
