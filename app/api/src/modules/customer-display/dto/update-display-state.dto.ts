import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class DisplayModifierDto {
  @IsString()
  groupNameEn!: string;

  @IsOptional()
  @IsString()
  groupNameKm?: string | null;

  @IsString()
  optionNameEn!: string;

  @IsOptional()
  @IsString()
  optionNameKm?: string | null;

  @IsInt()
  priceDeltaCents!: number;
}

export class DisplayItemDto {
  @IsString()
  key!: string;

  @IsString()
  productId!: string;

  @IsString()
  nameEn!: string;

  @IsOptional()
  @IsString()
  nameKm?: string | null;

  @IsOptional()
  @IsString()
  imageUrl?: string | null;

  @IsOptional()
  @IsString()
  variantNameEn?: string | null;

  @IsOptional()
  @IsString()
  variantNameKm?: string | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DisplayModifierDto)
  modifiers!: DisplayModifierDto[];

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsInt()
  @Min(0)
  unitPriceCents!: number;

  @IsInt()
  @Min(0)
  lineTotalCents!: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class DisplayReceiptSummaryDto {
  @IsString()
  orderNumber!: string;

  @IsInt()
  @Min(0)
  totalCents!: number;

  @IsInt()
  @Min(0)
  tenderedUsdCents!: number;

  @IsInt()
  @Min(0)
  tenderedKhr!: number;

  @IsInt()
  @Min(0)
  changeCents!: number;
}

/** Sanitized customer-facing order state pushed from the cashier POS to paired tablets. */
export class UpdateDisplayStateDto {
  @IsIn(['IDLE', 'ORDERING', 'CHECKOUT', 'COMPLETED'])
  status!: 'IDLE' | 'ORDERING' | 'CHECKOUT' | 'COMPLETED';

  @IsString()
  branchName!: string;

  @IsIn(['DINE_IN', 'TAKEAWAY'])
  orderType!: 'DINE_IN' | 'TAKEAWAY';

  @IsIn(['CASH', 'KHQR', 'CARD'])
  paymentMethod!: 'CASH' | 'KHQR' | 'CARD';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerName?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DisplayItemDto)
  items!: DisplayItemDto[];

  @IsInt()
  @Min(0)
  subtotalCents!: number;

  @IsInt()
  @Min(0)
  taxRateBps!: number;

  @IsInt()
  @Min(0)
  taxCents!: number;

  @IsInt()
  @Min(0)
  totalCents!: number;

  @IsInt()
  @Min(1)
  exchangeRateKhr!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => DisplayReceiptSummaryDto)
  receipt?: DisplayReceiptSummaryDto | null;
}
