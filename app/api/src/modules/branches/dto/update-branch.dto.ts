import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateBranchDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsIn(['USD', 'KHR'])
  currency?: 'USD' | 'KHR';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  exchangeRateKhr?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  taxRateBps?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  receiptHeader?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  receiptFooter?: string;

  @IsOptional()
  @ValidateIf((_o, value) => value !== null && value !== '')
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'primaryColor must be a 6-digit hex color (e.g. #6f4e37)',
  })
  primaryColor?: string | null;

  @IsOptional()
  @IsIn(['sm', 'md', 'lg'])
  fontSize?: 'sm' | 'md' | 'lg';

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
