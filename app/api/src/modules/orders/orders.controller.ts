import {
  Body,
  Controller,
  Get,
  Param,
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
import { CreateOrderDto } from './dto/create-order.dto.js';
import { DashboardSummaryQueryDto } from './dto/dashboard-summary-query.dto.js';
import { ListOrdersQueryDto } from './dto/list-orders-query.dto.js';
import { VoidOrderDto } from './dto/void-order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /** Creates a new POS order with payment inside a transaction. */
  @Post()
  @RequirePermissions('order:create')
  async create(
    @Body() dto: CreateOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const order = await this.ordersService.createOrder(dto, user);
    return sendSuccess(order, 'Order created');
  }

  /** Returns branch-scoped business overview KPIs, sales trend, payment split, and top products. */
  @Get('dashboard')
  @RequirePermissions('order:read')
  async getDashboard(
    @Query() query: DashboardSummaryQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const summary = await this.ordersService.getDashboardSummary(query, user);
    return sendSuccess(summary, 'Dashboard summary fetched');
  }

  /** Lists branch-scoped orders with pagination and filters. */
  @Get()
  @RequirePermissions('order:read')
  async findAll(
    @Query() query: ListOrdersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const { items, total } = await this.ordersService.listOrders(query, user);
    return sendList(items, total, query.page, query.limit, 'Orders fetched');
  }

  /** Fetches a single order receipt and payment breakdown by ID. */
  @Get(':id')
  @RequirePermissions('order:read')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const order = await this.ordersService.getOrderById(id, user);
    return sendSuccess(order, 'Order fetched');
  }

  /** Voids a completed order. */
  @Post(':id/void')
  @RequirePermissions('order:void')
  async voidOrder(
    @Param('id') id: string,
    @Body() dto: VoidOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const order = await this.ordersService.voidOrRefundOrder(
      id,
      dto,
      user,
      'VOIDED',
    );
    return sendSuccess(order, 'Order voided');
  }

  /** Refunds a completed order. */
  @Post(':id/refund')
  @RequirePermissions('order:void')
  async refundOrder(
    @Param('id') id: string,
    @Body() dto: VoidOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const order = await this.ordersService.voidOrRefundOrder(
      id,
      dto,
      user,
      'REFUNDED',
    );
    return sendSuccess(order, 'Order refunded');
  }
}
