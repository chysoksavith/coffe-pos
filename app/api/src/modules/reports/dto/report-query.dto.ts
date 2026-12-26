import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Shared query parameters for date-range and branch-scoped report endpoints. */
export class ReportQueryDto {
  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY_REGEX, { message: 'startDate must be YYYY-MM-DD' })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY_REGEX, { message: 'endDate must be YYYY-MM-DD' })
  endDate?: string;

  @IsOptional()
  @IsString()
  branchId?: string;
}

/** Query parameters for the top-products and categories report endpoint. */
export class TopProductsReportQueryDto extends ReportQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;
}
