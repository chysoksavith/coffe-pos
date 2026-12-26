import { IsOptional, IsString } from 'class-validator';

export class CurrentShiftQueryDto {
  @IsOptional()
  @IsString()
  branchId?: string;
}
