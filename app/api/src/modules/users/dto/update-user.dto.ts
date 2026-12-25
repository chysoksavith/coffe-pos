import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const SAFE_URL_PATTERN = /^$|^(https?:\/\/|\/uploads\/)/i;

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(SAFE_URL_PATTERN, {
    message: 'avatarUrl must start with http://, https://, or /uploads/',
  })
  avatarUrl?: string;
}
