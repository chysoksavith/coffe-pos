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
import { CustomersService } from './customers.service.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { ListCustomersQueryDto } from './dto/list-customers-query.dto.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';

@Controller('customers')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  /** Lists customers with pagination, search, and active filter. */
  @Get()
  @RequirePermissions('customer:read')
  async findAll(@Query() query: ListCustomersQueryDto) {
    const { items, total } = await this.customersService.listCustomers(query);
    return sendList(items, total, query.page, query.limit, 'Customers fetched');
  }

  /** Returns the default Walk-In customer record for POS checkout. */
  @Get('walk-in')
  @RequirePermissions('customer:read')
  async findWalkIn() {
    const customer = await this.customersService.getWalkInCustomer();
    return sendSuccess(customer, 'Walk-In customer fetched');
  }

  /** Fetches a single customer by ID. */
  @Get(':id')
  @RequirePermissions('customer:read')
  async findOne(@Param('id') id: string) {
    const customer = await this.customersService.getCustomerById(id);
    return sendSuccess(customer, 'Customer fetched');
  }

  /** Creates a new customer profile. */
  @Post()
  @RequirePermissions('customer:manage')
  async create(
    @Body() dto: CreateCustomerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const customer = await this.customersService.createCustomer(dto, user);
    return sendSuccess(customer, 'Customer created');
  }

  /** Updates an existing customer profile. */
  @Patch(':id')
  @RequirePermissions('customer:manage')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const customer = await this.customersService.updateCustomer(id, dto, user);
    return sendSuccess(customer, 'Customer updated');
  }

  /** Deletes a customer profile (except the default Walk-In customer). */
  @Delete(':id')
  @RequirePermissions('customer:manage')
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.customersService.deleteCustomer(id, user);
    return sendSuccess(result, 'Customer deleted');
  }
}
