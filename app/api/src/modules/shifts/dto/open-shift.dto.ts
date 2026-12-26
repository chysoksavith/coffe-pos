import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class OpenShiftDto {
  @IsOptional()
  @IsString()
  branchId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  openingCashCents!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
