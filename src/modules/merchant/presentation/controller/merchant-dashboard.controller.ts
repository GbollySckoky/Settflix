import {
  Controller,
  Body,
  Get,
  Patch,
  Delete,
  UseGuards,
  Param,
  ParseUUIDPipe,
  ForbiddenException,
  Req,
  Query,
  Header,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { DashboardStore } from '../../../../infrastructure/database/dashboard-store.js';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';
import { MerchantRole } from '../../domain/enum/merchant.role.js';
import { MerchantDto, InviteMemberDto } from '../dto/merchant.dto.js';
import { IsInt, Max, Min } from 'class-validator';
import { PaginationDto } from '../../../../common/presentation/dto/pagination.dto.js';
import {
  AttemptsDto,
  PeriodDto,
} from '../../../../common/presentation/dto/dashboard.dto.js';
class ProfileDto extends PartialType(MerchantDto, {
  skipNullProperties: false,
}) {}
class MemberRoleDto extends PickType(InviteMemberDto, ['role'] as const) {}
class RoutingPriorityDto {
  @ApiProperty({
    minimum: 1,
    maximum: 1000,
    description: 'Lower numbers are tried first during automatic checkout.',
  })
  @IsInt()
  @Min(1)
  @Max(1000)
  priority: number;
}
type ReqUser = { user: { userId: string } };
@ApiTags('Merchant dashboard')
@Controller('merchants/:merchantId')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth()
export class MerchantDashboardController {
  constructor(
    private readonly store: DashboardStore,
    private readonly merchants: MerchantRepository,
  ) {}
  private async access(req: ReqUser, id: string, ownerOnly = false) {
    const role = await this.merchants.getMemberRole(req.user.userId, id);
    if (
      role !== MerchantRole.OWNER &&
      (ownerOnly ||
        (role !== MerchantRole.ADMIN && role !== MerchantRole.FINANCE))
    )
      throw new ForbiddenException();
  }
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'View your role in this merchant' })
  async me(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
  ) {
    const role = await this.merchants.getMemberRole(req.user.userId, id);
    if (role == null) throw new ForbiddenException();
    return {
      merchantId: id,
      userId: req.user.userId,
      role: MerchantRole[role],
    };
  }
  @Patch()
  @ApiOperation({ summary: 'Owner updates the business profile' })
  profile(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Body() dto: ProfileDto,
  ) {
    return this.store.profile(req.user.userId, id, dto);
  }
  @Patch('members/:memberId/role')
  @ApiOperation({ summary: 'Owner changes a non-owner member role' })
  role(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: MemberRoleDto,
  ) {
    return this.store.member(req.user.userId, id, memberId, dto.role);
  }
  @Delete('members/:memberId')
  @ApiOperation({ summary: 'Owner removes a non-owner membership' })
  remove(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.store.member(req.user.userId, id, memberId);
  }
  @Get('routing')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'View this merchant’s payment gateway routing order',
  })
  async routing(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
  ) {
    await this.access(req, id);
    return this.store.routing(id);
  }
  @Patch('routing/:providerId')
  @ApiOperation({
    summary:
      'Set routing priority for one of this merchant’s gateways as owner',
    description: 'Lower priorities are tried first for automatic checkout.',
  })
  priority(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Body() dto: RoutingPriorityDto,
  ) {
    return this.store.priority(req.user.userId, id, providerId, dto.priority);
  }
  @Get('invitations')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Owner lists unexpired pending invitations. Invite the same email again to replace one.',
  })
  async invitations(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Query() filters: PaginationDto,
  ) {
    await this.access(req, id, true);
    return this.store.invitations(id, filters);
  }
  @Patch('invitations/:invitationId/revoke')
  @ApiOperation({ summary: 'Owner revokes a pending invitation' })
  revoke(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Param('invitationId', ParseUUIDPipe) inviteId: string,
  ) {
    return this.store.revoke(req.user.userId, id, inviteId);
  }
  @Get('analytics')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Gross payment volume and status counts by currency',
  })
  async analytics(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Query() f: PeriodDto,
  ) {
    await this.access(req, id);
    return this.store.metrics({ ...f, merchantId: id });
  }
  @Get('payment-attempts')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Merchant payment attempts by gateway, status and date',
  })
  async attempts(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Query() f: AttemptsDto,
  ) {
    await this.access(req, id);
    return this.store.attempts({ ...f, merchantId: id });
  }
  @Get('payments/:paymentId/attempts')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Attempt history for a merchant payment' })
  async history(
    @Req() req: ReqUser,
    @Param('merchantId', ParseUUIDPipe) id: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Query() f: AttemptsDto,
  ) {
    await this.access(req, id);
    return this.store.attempts({ ...f, merchantId: id }, paymentId);
  }
}
