import {
  Body,
  Controller,
  Delete,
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
import { BranchesService } from './branches.service.js';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { ListBranchesQueryDto } from './dto/list-branches-query.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';

@Controller('branches')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  /** Returns active branches accessible to the current user for the branch switcher. */
  @Get('my')
  async listMyBranches(@CurrentUser() actor: AuthenticatedUser) {
    const branches = await this.branchesService.listMyBranches(actor);
    return sendSuccess(branches, 'Accessible branches fetched');
  }

  /** Lists paginated branches scoped by the user's branch access. */
  @Get()
  @RequirePermissions('branch:read')
  async findAll(
    @Query() query: ListBranchesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.branchesService.listBranches(query, actor);
    return sendList(
      result.items,
      result.total,
      result.page,
      result.limit,
      'Branches fetched',
    );
  }

  /** Fetches a single branch by ID after enforcing branch access. */
  @Get(':id')
  @RequirePermissions('branch:read')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const branch = await this.branchesService.getBranchById(id, actor);
    return sendSuccess(branch, 'Branch fetched');
  }

  /** Creates a new branch (restricted to cross-branch admins). */
  @Post()
  @RequirePermissions('branch:manage_all')
  async create(@Body() dto: CreateBranchDto) {
    const branch = await this.branchesService.createBranch(dto);
    return sendSuccess(branch, 'Branch created');
  }

  /** Updates an existing branch's configuration. */
  @Patch(':id')
  @RequirePermissions('branch:manage')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBranchDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const branch = await this.branchesService.updateBranch(id, dto, actor);
    return sendSuccess(branch, 'Branch updated');
  }

  /** Deletes an unassigned branch. */
  @Delete(':id')
  @RequirePermissions('branch:manage')
  async remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.branchesService.deleteBranch(id, actor);
    return sendSuccess(result, 'Branch deleted');
  }
}
