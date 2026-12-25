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
import { sendList, sendSuccess } from '../../common/utils/api-response.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ListProductsQueryDto } from './dto/list-products-query.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductsService } from './products.service.js';

@Controller('products')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  /** Lists paginated catalog products with optional search, category, and active filters. */
  @Get()
  @RequirePermissions('menu:read')
  async findAll(@Query() query: ListProductsQueryDto) {
    const result = await this.productsService.listProducts(query);
    return sendList(
      result.items,
      result.total,
      result.page,
      result.limit,
      'Products fetched',
    );
  }

  /** Fetches a single catalog product with variants and modifier groups. */
  @Get(':id')
  @RequirePermissions('menu:read')
  async findOne(@Param('id') id: string) {
    const product = await this.productsService.getProductById(id);
    return sendSuccess(product, 'Product fetched');
  }

  /** Creates a new catalog product with variants and modifier group assignments. */
  @Post()
  @RequirePermissions('menu:manage')
  async create(@Body() dto: CreateProductDto) {
    const product = await this.productsService.createProduct(dto);
    return sendSuccess(product, 'Product created');
  }

  /** Updates an existing catalog product, its variants, and modifier links. */
  @Patch(':id')
  @RequirePermissions('menu:manage')
  async update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    const product = await this.productsService.updateProduct(id, dto);
    return sendSuccess(product, 'Product updated');
  }

  /** Deletes a catalog product. */
  @Delete(':id')
  @RequirePermissions('menu:manage')
  async remove(@Param('id') id: string) {
    const result = await this.productsService.deleteProduct(id);
    return sendSuccess(result, 'Product deleted');
  }
}
