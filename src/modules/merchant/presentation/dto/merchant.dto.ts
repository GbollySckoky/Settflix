import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsEmail, IsIn, Matches, IsUrl } from 'class-validator';
import {
  invitationRoles,
  type InvitationRole,
} from '../../domain/entities/merchant.entity.js';

export class MerchantDto {
  @ApiProperty({ example: 'Lagos Market', pattern: '\\S' })
  @IsString()
  @Matches(/\S/)
  businessName: string;
  @ApiProperty({ format: 'uri', example: 'https://example.com' })
  @IsUrl()
  website: string;
  @ApiProperty({ example: 'Nigeria', pattern: '\\S' })
  @IsString()
  @Matches(/\S/)
  country: string;
}

export class InviteMemberDto {
  @ApiProperty({ format: 'email', example: 'sam@example.com' })
  @IsEmail()
  email: string;
  @ApiProperty({ example: 'Sam', minLength: 1 })
  @IsString()
  @Matches(/\S/)
  firstName: string;
  @ApiProperty({ example: 'Lee', minLength: 1 })
  @IsString()
  @Matches(/\S/)
  lastName: string;
  @ApiProperty({ enum: [...invitationRoles], example: 'VIEWER' })
  @IsIn(invitationRoles)
  role: InvitationRole;
}

export class AcceptInvitationDto {
  @ApiProperty({
    pattern: '^[a-f0-9]{64}$',
    writeOnly: true,
    description: 'Token from the invitation email.',
  })
  @Matches(/^[a-f0-9]{64}$/)
  token: string;
}
