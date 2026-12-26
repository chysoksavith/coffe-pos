import { IsString, MaxLength, MinLength } from 'class-validator';

export class VoidOrderDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  reason!: string;
}
