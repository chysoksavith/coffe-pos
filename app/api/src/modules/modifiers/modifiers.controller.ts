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
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import { CreateModifierGroupDto } from './dto/create-modifier-group.dto.js';
import { ListModifiersQueryDto } from './dto/list-modifiers-query.dto.js';
import { UpdateModifierGroupDto } from './dto/update-modifier-group.dto.js';
import { ModifiersService } from './modifiers.service.js';

@Controller('modifiers')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ModifiersController {
  constructor(private readonly modifiersService: ModifiersService) {}

  /** Lists all modifier groups with nested options. */
  @Get()
  @RequirePermissions('menu:read')
  async findAll(@Query() query: ListModifiersQueryDto) {
    const groups = await this.modifiersService.listModifierGroups(query);
    return sendSuccess(groups, 'Modifier groups fetched');
  }

  /** Fetches a single modifier group with its options. */
  @Get(':id')
  @RequirePermissions('menu:read')
  async findOne(@Param('id') id: string) {
    const group = await this.modifiersService.getModifierGroupById(id);
    return sendSuccess(group, 'Modifier group fetched');
  }

  /** Creates a modifier group and its options. */
  @Post()
  @RequirePermissions('menu:manage')
  async create(@Body() dto: CreateModifierGroupDto) {
    const group = await this.modifiersService.createModifierGroup(dto);
    return sendSuccess(group, 'Modifier group created');
  }

  /** Updates a modifier group and replaces its options when provided. */
  @Patch(':id')
  @RequirePermissions('menu:manage')
  async update(@Param('id') id: string, @Body() dto: UpdateModifierGroupDto) {
    const group = await this.modifiersService.updateModifierGroup(id, dto);
    return sendSuccess(group, 'Modifier group updated');
  }

  /** Deletes a modifier group and its options. */
  @Delete(':id')
  @RequirePermissions('menu:manage')
  async remove(@Param('id') id: string) {
    const result = await this.modifiersService.deleteModifierGroup(id);
    return sendSuccess(result, 'Modifier group deleted');
  }
}
