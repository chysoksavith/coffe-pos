import { IsNotEmpty, IsString } from 'class-validator';

export class ResendLoginOtpDto {
  @IsString()
  @IsNotEmpty()
  challengeToken!: string;
}
