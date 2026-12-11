import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class ConfirmQueryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  token: string;
}
