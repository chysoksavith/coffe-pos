import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateBranchProductDto {
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  priceCentsOverride?: number | null;

  @IsOptional()
  @IsBoolean()
  outOfStock?: boolean;
}
