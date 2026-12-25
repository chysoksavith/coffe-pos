import { IsArray, IsOptional, IsString } from 'class-validator';

export class AssignUserBranchesDto {
  @IsArray()
  @IsString({ each: true })
  branchIds!: string[];

  @IsOptional()
  @IsString()
  defaultBranchId?: string;
}
