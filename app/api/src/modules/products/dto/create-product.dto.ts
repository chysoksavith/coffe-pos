import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const SAFE_URL_PATTERN = /^$|^(https?:\/\/|\/uploads\/)/i;
const MAX_PRICE_CENTS = 100_000_000;

export class ProductVariantInputDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @MaxLength(60)
  nameEn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  nameKm?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-MAX_PRICE_CENTS)
  @Max(MAX_PRICE_CENTS)
  priceDeltaCents?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateProductDto {
  @IsString()
  @MaxLength(40)
  sku!: string;

  @IsString()
  @MaxLength(120)
  nameEn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameKm?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(SAFE_URL_PATTERN, {
    message: 'imageUrl must start with http://, https://, or /uploads/',
  })
  imageUrl?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE_CENTS)
  basePriceCents!: number;

  @IsString()
  categoryId!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ProductVariantInputDto)
  variants?: ProductVariantInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  modifierGroupIds?: string[];
}
