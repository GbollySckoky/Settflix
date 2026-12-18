import {
  Controller,
  Get,
  Post,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
  Body,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiConflictResponse,
  ApiAcceptedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { ApiPage } from '../../../common/presentation/decorator/api-page.decorator.js';
import { RefundService } from '../application/refund.service.js';
import { RequestRefundDto, RefundFiltersDto } from './refund.dto.js';
type AuthRequest = { user: { userId: string } };
@ApiTags('Refunds')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/refunds')
export class RefundController {
  constructor(private readonly service: RefundService) {}
  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Request a full or partial refund as merchant owner',
    description:
      'Submits to the original gateway. This can move funds. Reuse the same idempotency key on retry. Check data.status before confirming a refund.',
  })
  @ApiAcceptedResponse({
    description: 'Refund recorded. Unknown outcomes require reconciliation.',
  })
  @ApiConflictResponse({
    description:
      'Ineligible payment, outstanding refund or insufficient refundable balance',
  })
  request(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: RequestRefundDto,
  ) {
    return this.service.request(req.user.userId, merchantId, dto);
  }
  @Get()
  @ApiOperation({ summary: 'List merchant refunds' })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      paymentId: { type: 'string', format: 'uuid' },
      amount: { type: 'string' },
      status: { type: 'string' },
    },
  })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: RefundFiltersDto,
  ) {
    return this.service.list(req.user.userId, merchantId, filters);
  }
  @Get(':id')
  @ApiOperation({ summary: 'Get a stored refund' })
  get(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(req.user.userId, merchantId, id);
  }
  @Post(':id/refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Check the refund status with the original gateway',
  })
  refresh(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.refresh(req.user.userId, merchantId, id);
  }
}
