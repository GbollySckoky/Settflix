import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CreateMerchantUseCase } from '../../application/use-cases/create-merchant.use-case.js';
import { MerchantMemberUseCase } from '../../application/use-cases/merchant-member.use-case.js';
import { GetMerchantUseCase } from '../../application/use-cases/get-merchant.use-case.js';
import {
  MerchantDto,
  InviteMemberDto,
  AcceptInvitationDto,
} from '../dto/merchant.dto.js';

type AuthRequest = { user: { userId: string } };

@Controller('merchants')
@UseGuards(AuthGuard('jwt'))
export class MerchantController {
  constructor(
    private readonly createMerchant: CreateMerchantUseCase,
    private readonly members: MerchantMemberUseCase,
    private readonly merchants: GetMerchantUseCase,
  ) {}
  @Post()
  create(@Req() req: AuthRequest, @Body() dto: MerchantDto) {
    return this.createMerchant.execute({
      ...dto,
      createdById: req.user.userId,
    });
  }
  @Post(':merchantId/invite')
  invite(
    @Req() req: AuthRequest,
    @Param('merchantId') id: string,
    @Body() dto: InviteMemberDto,
  ) {
    return this.members.invite(req.user.userId, id, dto);
  }
  @Post('invitations/accept')
  accept(@Req() req: AuthRequest, @Body() dto: AcceptInvitationDto) {
    return this.members.accept(req.user.userId, dto.token);
  }
  @Get()
  list(@Req() req: AuthRequest) {
    return this.merchants.execute(req.user.userId);
  }
  @Get(':merchantId')
  get(@Req() req: AuthRequest, @Param('merchantId') id: string) {
    return this.merchants.findMerchantById(req.user.userId, id);
  }
  @Get(':merchantId/members')
  listMembers(@Req() req: AuthRequest, @Param('merchantId') id: string) {
    return this.members.getMerchantMembers(req.user.userId, id);
  }
}
