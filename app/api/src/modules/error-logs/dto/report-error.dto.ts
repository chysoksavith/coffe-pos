import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class ReportErrorDto {
  @IsOptional()
  @IsIn(['API', 'WEB'])
  source?: 'API' | 'WEB';

  @IsOptional()
  @IsIn(['ERROR', 'WARN'])
  level?: 'ERROR' | 'WARN';

  @IsOptional()
  @IsInt()
  statusCode?: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  method?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  path?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  stack?: string;

  @IsOptional()
  @IsObject()
  context?: Record<string, unknown>;
}
