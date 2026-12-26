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
import { CloseShiftDto } from './dto/close-shift.dto.js';
import { CreateCashMovementDto } from './dto/create-cash-movement.dto.js';
import { CurrentShiftQueryDto } from './dto/current-shift-query.dto.js';
import { ListShiftsQueryDto } from './dto/list-shifts-query.dto.js';
import { OpenShiftDto } from './dto/open-shift.dto.js';
import { ShiftsService } from './shifts.service.js';

@Controller('shifts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ShiftsController {
  constructor(private readonly shiftsService: ShiftsService) {}

  /** Returns the active open shift for the current cashier and branch. */
  @Get('current')
  @RequirePermissions('shift:read')
  async getCurrent(
    @Query() query: CurrentShiftQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const shift = await this.shiftsService.getCurrentShift(query, actor);
    return sendSuccess(shift, 'Current shift fetched');
  }

  /** Lists paginated shift history and Z-report summary scoped by branch access. */
  @Get()
  @RequirePermissions('shift:read')
  async findAll(
    @Query() query: ListShiftsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.shiftsService.listShifts(query, actor);
    return {
      ...sendList(
        result.items,
        result.total,
        result.page,
        result.limit,
        'Shifts fetched',
      ),
      summary: result.zReportSummary,
    };
  }

  /** Opens a new cash drawer shift for the current cashier and branch. */
  @Post('open')
  @RequirePermissions('shift:manage')
  async open(
    @Body() dto: OpenShiftDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const shift = await this.shiftsService.openShift(dto, actor);
    return sendSuccess(shift, 'Shift opened');
  }

  /** Records a petty cash pay-in or pay-out movement for an open shift. */
  @Post(':id/cash-movement')
  @RequirePermissions('shift:manage')
  async addCashMovement(
    @Param('id') id: string,
    @Body() dto: CreateCashMovementDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.shiftsService.addCashMovement(id, dto, actor);
    return sendSuccess(result, 'Cash movement recorded');
  }

  /** Closes an open shift and computes drawer reconciliation totals. */
  @Post(':id/close')
  @RequirePermissions('shift:manage')
  async close(
    @Param('id') id: string,
    @Body() dto: CloseShiftDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const shift = await this.shiftsService.closeShift(id, dto, actor);
    return sendSuccess(shift, 'Shift closed');
  }
}
