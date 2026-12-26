import { IsOptional, IsString } from 'class-validator';

/** Request payload to create a branch-scoped customer display pairing session. */
export class CreateDisplaySessionDto {
  @IsOptional()
  @IsString()
  branchId?: string;
}
