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
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { ListCategoriesQueryDto } from './dto/list-categories-query.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

@Controller('categories')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  /** Lists all menu categories with optional search and active filter. */
  @Get()
  @RequirePermissions('menu:read')
  async findAll(@Query() query: ListCategoriesQueryDto) {
    const categories = await this.categoriesService.listCategories(query);
    return sendSuccess(categories, 'Categories fetched');
  }

  /** Fetches a single menu category by ID. */
  @Get(':id')
  @RequirePermissions('menu:read')
  async findOne(@Param('id') id: string) {
    const category = await this.categoriesService.getCategoryById(id);
    return sendSuccess(category, 'Category fetched');
  }

  /** Creates a new menu category. */
  @Post()
  @RequirePermissions('menu:manage')
  async create(@Body() dto: CreateCategoryDto) {
    const category = await this.categoriesService.createCategory(dto);
    return sendSuccess(category, 'Category created');
  }

  /** Updates an existing menu category. */
  @Patch(':id')
  @RequirePermissions('menu:manage')
  async update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    const category = await this.categoriesService.updateCategory(id, dto);
    return sendSuccess(category, 'Category updated');
  }

  /** Deletes an unused menu category. */
  @Delete(':id')
  @RequirePermissions('menu:manage')
  async remove(@Param('id') id: string) {
    const result = await this.categoriesService.deleteCategory(id);
    return sendSuccess(result, 'Category deleted');
  }
}
