import {
  Controller,
  Get,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import {
  ReportQueryDto,
  TopProductsReportQueryDto,
} from './dto/report-query.dto.js';
import { ReportsService } from './reports.service.js';

@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /** Returns revenue, order count, average ticket, voids/refunds, daily trend, and payment breakdown. */
  @Get('summary')
  @RequirePermissions('report:read')
  async getSummary(
    @Query() query: ReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const summary = await this.reportsService.getSummary(query, actor);
    return sendSuccess(summary, 'Sales summary report fetched');
  }

  /** Returns best-selling drinks and categories for the date range and branch scope. */
  @Get('top-products')
  @RequirePermissions('report:read')
  async getTopProducts(
    @Query() query: TopProductsReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const data = await this.reportsService.getTopProducts(query, actor);
    return sendSuccess(data, 'Top products report fetched');
  }

  /** Returns branch-by-branch sales comparison across all branches. */
  @Get('branches')
  @RequirePermissions('report:read', 'branch:manage_all')
  async getBranchComparison(@Query() query: ReportQueryDto) {
    const data = await this.reportsService.getBranchComparison(query);
    return sendSuccess(data, 'Branch comparison report fetched');
  }

  /** Downloads a CSV accounting report of orders for the date range and branch scope. */
  @Get('export')
  @RequirePermissions('report:read')
  async exportCsv(
    @Query() query: ReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const { filename, csv } = await this.reportsService.exportOrdersCsv(
      query,
      actor,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }
}
