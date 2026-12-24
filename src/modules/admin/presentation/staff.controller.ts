import {
  applyDecorators,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
import { StaffService } from '../application/staff.service.js';
import type { PlatformRole } from '../domain/admin.repository.js';
import { AdminJwtGuard } from './admin-jwt.guard.js';
import { PlatformAdminGuard, PlatformRoles } from './platform-admin.guard.js';
const roles: PlatformRole[] = ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT'];
type StaffRequest = { user: { adminId: string } };
export class ChangeStaffRoleDto {
  @ApiProperty({ enum: roles }) @IsIn(roles) role: PlatformRole;
}
export class InviteStaffDto extends ChangeStaffRoleDto {
  @ApiProperty({ format: 'email' }) @IsEmail() @MaxLength(254) email: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(100) firstName: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(100) lastName: string;
}
export class AcceptStaffDto {
  @ApiProperty({ writeOnly: true }) @Matches(/^[a-f0-9]{64}$/) token: string;
  @ApiProperty({
    format: 'password',
    writeOnly: true,
    description:
      'Set an independent staff password. Passwords require 12 or more characters and at most 72 bytes.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024)
  password: string;
}
function SuperAdmin() {
  return applyDecorators(
    ApiBearerAuth('adminBearer'),
    UseGuards(AdminJwtGuard, PlatformAdminGuard),
    PlatformRoles('SUPER_ADMIN'),
    Header('Cache-Control', 'no-store'),
  );
}
@ApiTags('Settlix Staff')
@Controller('admin')
export class StaffController {
  constructor(private readonly staff: StaffService) {}
  @Post('auth/invite')
  @SuperAdmin()
  @ApiOperation({
    summary:
      'Email a 24-hour invitation and replace any pending invitation for that email',
  })
  invite(@Req() req: StaffRequest, @Body() dto: InviteStaffDto) {
    return this.staff.invite(req.user.adminId, dto);
  }
  @Post('auth/accept-invite')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Redeem a single-use invitation, then sign in with admin login',
  })
  accept(@Body() dto: AcceptStaffDto) {
    return this.staff.accept(dto.token, dto.password);
  }
  @Patch('auth/invitations/:id/revoke')
  @SuperAdmin()
  @ApiOperation({
    summary: 'Revoke a pending invitation using the ID returned by invite',
  })
  revoke(@Req() req: StaffRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.staff.revoke(req.user.adminId, id);
  }
  @Get('auth/invitations')
  @SuperAdmin()
  @ApiOperation({
    summary: 'List pending staff invitations without invitation tokens',
  })
  pending(@Query() filters: PaginationDto) {
    return this.staff.pending(filters);
  }
  @Get('staff')
  @SuperAdmin()
  @ApiOperation({
    summary: 'List staff. Use the staff id for role and access changes.',
  })
  list(@Query() filters: PaginationDto) {
    return this.staff.list(filters);
  }
  @Patch('staff/:id/role')
  @SuperAdmin()
  @ApiOperation({ summary: 'Change another staff member’s platform role' })
  role(
    @Req() req: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStaffRoleDto,
  ) {
    return this.staff.change(req.user.adminId, id, { role: dto.role });
  }
  @Patch('staff/:id/deactivate')
  @SuperAdmin()
  @ApiOperation({
    summary: 'Deactivate another staff member and revoke their pending invites',
  })
  deactivate(@Req() req: StaffRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.staff.change(req.user.adminId, id, { isActive: false });
  }
  @Patch('staff/:id/reactivate')
  @SuperAdmin()
  @ApiOperation({ summary: 'Reactivate a staff member' })
  reactivate(@Req() req: StaffRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.staff.change(req.user.adminId, id, { isActive: true });
  }
}
