import { WebhookMonitor } from '../application/webhook-monitor.js';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  Req,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
  Header,
  applyDecorators,
} from '@nestjs/common';
import {
  ApiProperty,
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { IsInt, Min, Max } from 'class-validator';
import { PlatformRoles, PlatformAdminGuard } from './platform-admin.guard.js';
import { AdminJwtGuard } from './admin-jwt.guard.js';
import { DashboardStore } from '../../../infrastructure/database/dashboard-store.js';
import { RecordsDto } from './admin.dto.js';
import {
  PlatformPeriodDto,
  PlatformAttemptsDto,
} from '../../../common/presentation/dto/dashboard.dto.js';
import type { PlatformRole } from '../domain/admin.repository.js';
const states = ['failed', 'completed', 'active', 'delayed', 'waiting'] as const;
class JobsDto extends PaginationDto {
  @ApiPropertyOptional({ enum: [...states], default: 'failed' })
  @IsOptional()
  @IsIn(states)
  state?: (typeof states)[number];
}
class PriorityDto {
  @ApiProperty({
    minimum: 1,
    maximum: 1000,
    description: 'Lower numbers are tried first for automatic checkout.',
  })
  @IsInt()
  @Min(1)
  @Max(1000)
  priority: number;
}
function access(summary: string, ...extra: PlatformRole[]) {
  return applyDecorators(
    PlatformRoles('SUPER_ADMIN', 'ADMIN', ...extra),
    ApiOperation({ summary }),
    Header('Cache-Control', 'no-store'),
  );
}
@ApiTags('Settlix Admin')
@Controller('admin')
@ApiBearerAuth('adminBearer')
@UseGuards(AdminJwtGuard, PlatformAdminGuard)
export class DashboardController {
  constructor(
    private readonly store: DashboardStore,
    private readonly monitor: WebhookMonitor,
  ) {}
  @Get('webhooks')
  @access('Inspect retained inbound webhook jobs and queue counts', 'SUPPORT')
  jobs(@Query() filters: JobsDto) {
    return this.monitor.jobs(filters);
  }
  @Post('webhooks/:id/retry')
  @access('Retry a retained failed inbound verification job')
  retry(@Param('id') id: string) {
    return this.monitor.retry(id);
  }
  @Patch('users/:id/suspend')
  @access('Suspend a merchant user and invalidate their sessions')
  suspend(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.setSuspended(id, true);
  }
  @Patch('users/:id/reactivate')
  @access('Restore merchant user login')
  activate(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.setSuspended(id, false);
  }
  @Get('refunds/:id')
  @access('View a refund and provider references', 'FINANCE', 'SUPPORT')
  refund(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.detail('refund', id);
  }
  @Get('settlements/:id')
  @access('View settlement and receipt details', 'FINANCE')
  settlement(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.detail('settlement', id);
  }
  @Get('reconciliations/:id')
  @access('View reconciliation outcome and reason', 'FINANCE')
  check(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.detail('reconciliation', id);
  }
  @Get('unreconciled-payments')
  @access(
    'Successful payments with no recorded reconciliation check',
    'FINANCE',
  )
  unreconciled(@Query() f: RecordsDto) {
    return this.store.unreconciled(f);
  }
  @Get('audit-logs/:id')
  @access('View a merchant audit entry')
  audit(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.detail('audit', id);
  }
  @Get('customers')
  @access('List customer records by merchant and date', 'SUPPORT')
  customers(@Query() f: RecordsDto) {
    return this.store.customers(f);
  }
  @Get('customers/:id')
  @access('Look up a merchant customer', 'SUPPORT')
  customer(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.detail('customer', id);
  }
  @Get('transactions/:id')
  @access('View a payment by ID', 'FINANCE', 'SUPPORT')
  transaction(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.payment(id);
  }
  @Get('transactions/:id/attempts')
  @access('View payment attempt history', 'FINANCE', 'SUPPORT')
  history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() f: PlatformAttemptsDto,
  ) {
    return this.store.attempts(f, id);
  }
  @Get('payment-attempts')
  @access(
    'Search attempts by merchant, date, gateway and status',
    'FINANCE',
    'SUPPORT',
  )
  attempts(@Query() f: PlatformAttemptsDto) {
    return this.store.attempts(f);
  }
  @Get('analytics/payments')
  @access('View gross volume and payment counts by currency', 'FINANCE')
  analytics(@Query() f: PlatformPeriodDto) {
    return this.store.metrics(f);
  }
  @Get('providers')
  @access('Gateway attempt outcomes and last activity', 'FINANCE', 'SUPPORT')
  providers(@Query() f: PlatformPeriodDto) {
    return this.store.providers(f);
  }
  @Get('merchants/:id/routing')
  @access('View automatic payment provider order', 'FINANCE', 'SUPPORT')
  routing(@Param('id', ParseUUIDPipe) id: string) {
    return this.store.routing(id);
  }
  @Patch('merchants/:id/routing/:providerId')
  @access('Change routing priority for a merchant provider')
  priority(
    @Req() req: { user: { adminId: string } },
    @Param('id', ParseUUIDPipe) id: string,
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Body() dto: PriorityDto,
  ) {
    return this.store.priority(req.user.adminId, id, providerId, dto.priority);
  }
  @Get('ledger/accounts')
  @access('View ledger accounts', 'FINANCE')
  accounts(@Query() f: RecordsDto) {
    return this.store.ledger('accounts', f);
  }
  @Get('ledger/entries')
  @access('View ledger entries', 'FINANCE')
  entries(@Query() f: RecordsDto) {
    return this.store.ledger('entries', f);
  }
  @Get('ledger/journals')
  @access('View journal entries', 'FINANCE')
  journals(@Query() f: RecordsDto) {
    return this.store.ledger('journals', f);
  }
}
