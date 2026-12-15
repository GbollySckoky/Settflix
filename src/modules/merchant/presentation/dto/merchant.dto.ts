import { IsString, IsEmail, IsIn, Matches, IsUrl } from 'class-validator';
import {
  invitationRoles,
  type InvitationRole,
} from '../../domain/entities/merchant.entity.js';

export class MerchantDto {
  @IsString() @Matches(/\S/) businessName: string;
  @IsUrl() website: string;
  @IsString() @Matches(/\S/) country: string;
}

export class InviteMemberDto {
  @IsEmail() email: string;
  @IsString() @Matches(/\S/) firstName: string;
  @IsString() @Matches(/\S/) lastName: string;
  @IsIn(invitationRoles) role: InvitationRole;
}

export class AcceptInvitationDto {
  @Matches(/^[a-f0-9]{64}$/) token: string;
}
