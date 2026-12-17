import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PaginationDto } from '../../../../common/presentation/dto/pagination.dto.js';
import { ApiPage } from '../../../../common/presentation/decorator/api-page.decorator.js';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Query,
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

@ApiTags('Merchants')
@ApiBearerAuth()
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
  @ApiOperation({ summary: 'List merchants for the signed-in user' })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      businessName: { type: 'string' },
      website: { type: 'string' },
      country: { type: 'string' },
      createdById: { type: 'string', format: 'uuid' },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' },
    },
  })
  list(@Req() req: AuthRequest, @Query() pagination: PaginationDto) {
    return this.merchants.execute(req.user.userId, pagination);
  }
  @Get(':merchantId')
  get(@Req() req: AuthRequest, @Param('merchantId') id: string) {
    return this.merchants.findMerchantById(req.user.userId, id);
  }
  @Get(':merchantId/members')
  @ApiOperation({ summary: 'List members of a merchant you belong to' })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      merchantId: { type: 'string', format: 'uuid' },
      userId: { type: 'string', format: 'uuid' },
      role: {
        type: 'integer',
        enum: [0, 1, 2, 3, 4],
        description: '0 OWNER, 1 ADMIN, 2 DEVELOPER, 3 FINANCE, 4 VIEWER',
      },
    },
  })
  listMembers(
    @Req() req: AuthRequest,
    @Param('merchantId') id: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.members.getMerchantMembers(req.user.userId, id, pagination);
  }
}
