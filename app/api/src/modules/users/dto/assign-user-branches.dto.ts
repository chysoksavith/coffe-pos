import { ArrayMaxSize, IsArray, IsOptional, IsString } from 'class-validator';

export class AssignUserBranchesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  branchIds!: string[];

  @IsOptional()
  @IsString()
  defaultBranchId?: string;
}
