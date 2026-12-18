import {
  Controller,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
  Body,
  Patch,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiConflictResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { ApiPage } from '../../../common/presentation/decorator/api-page.decorator.js';
import { SettlementService } from '../application/settlement.service.js';
import { CreateSettlementDto, ReportReceiptDto } from './settlement.dto.js';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
type AuthRequest = { user: { userId: string } };
@ApiTags('Settlements')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@ApiForbiddenResponse({ description: 'Insufficient merchant permissions' })
@Controller('merchants/:merchantId/settlements')
export class SettlementController {
  constructor(private readonly service: SettlementService) {}
  @Get()
  @ApiOperation({ summary: 'List settlements for this merchant' })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      createdAt: { type: 'string', format: 'date-time' },
      reference: { type: 'string' },
      currency: { type: 'string' },
      grossAmount: { type: 'string' },
      feeAmount: { type: 'string' },
      netAmount: { type: 'string' },
      status: { type: 'string' },
    },
  })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: PaginationDto,
  ) {
    return this.service.list(req.user.userId, merchantId, filters);
  }
  @Post()
  @ApiOperation({
    summary: 'Record a pending settlement batch',
    description:
      'Owner or finance only. Select matched successful payments from one gateway and currency. No funds are transferred.',
  })
  @ApiConflictResponse({
    description: 'Ineligible payments, duplicate batch or invalid fees',
  })
  create(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateSettlementDto,
  ) {
    return this.service.create(req.user.userId, merchantId, dto);
  }
  @Get(':id')
  @ApiOperation({ summary: 'Get a settlement and its payments' })
  details(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.details(req.user.userId, merchantId, id);
  }
  @Patch(':id/receipt')
  @ApiOperation({
    summary: 'Report the amount received and flag any discrepancy',
    description:
      'Owner or finance only. This is a merchant report, not bank confirmation.',
  })
  @ApiConflictResponse({
    description: 'A different receipt is already recorded',
  })
  report(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportReceiptDto,
  ) {
    return this.service.report(
      req.user.userId,
      merchantId,
      id,
      dto.receivedAmount,
    );
  }
}
