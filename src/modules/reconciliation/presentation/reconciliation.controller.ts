import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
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
import { ReconciliationService } from '../application/reconciliation.service.js';
import { ReconciliationFilters } from './reconciliation.dto.js';
import { CreateReconciliationRunDto } from './reconciliation.dto.js';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
type AuthRequest = { user: { userId: string } };
@ApiTags('Reconciliation')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@ApiForbiddenResponse({ description: 'Insufficient merchant permissions' })
@Controller('merchants/:merchantId/reconciliations')
export class ReconciliationController {
  constructor(private readonly service: ReconciliationService) {}
  @Get('runs')
  @ApiOperation({ summary: 'List batch reconciliation runs' })
  listRuns(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: PaginationDto,
  ) {
    return this.service.listRuns(req.user.userId, merchantId, filters);
  }
  @Post('runs')
  @ApiOperation({ summary: 'Reconcile a batch of merchant payments' })
  runBatch(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateReconciliationRunDto,
  ) {
    return this.service.runBatch(req.user.userId, merchantId, dto.paymentIds);
  }
  @Get('runs/:runId')
  @ApiOperation({ summary: 'Get batch reconciliation results' })
  runDetails(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.service.runDetails(req.user.userId, merchantId, runId);
  }
  @Get()
  @ApiOperation({ summary: 'List reconciliations for this merchant' })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      createdAt: { type: 'string', format: 'date-time' },
      paymentId: { type: 'string', format: 'uuid' },
      outcome: { type: 'string' },
      reason: { type: 'string' },
    },
  })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: ReconciliationFilters,
  ) {
    return this.service.list(req.user.userId, merchantId, filters);
  }
  @Post(':paymentId')
  @ApiOperation({
    summary: 'Check a payment against its gateway and save the result',
    description:
      'Owners, admins and finance members can run checks. Inspect data.outcome. This does not change payment status.',
  })
  @ApiConflictResponse({ description: 'Payment changed during reconciliation' })
  run(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
  ) {
    return this.service.run(req.user.userId, merchantId, paymentId);
  }
}
