import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
export class CreateWebhookEndpointDto {
  @ApiProperty({ example: 'https://merchant.example.com/hooks/settlix' })
  @IsUrl({ require_protocol: true, protocols: ['https'] })
  url: string;
  @ApiProperty({
    type: [String],
    example: ['payment.succeeded', 'payment.failed'],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Matches(/^[a-z][a-z0-9_.-]{1,79}$/, { each: true })
  @MaxLength(80, { each: true })
  events: string[];
}
