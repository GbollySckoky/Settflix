// Exposes HTTP endpoints
import {
  Controller,
  Get,
  Patch,
  Req,
  Query,
  Param,
  ParseUUIDPipe,
  UseGuards,
  Header,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiOkResponse,
  ApiForbiddenResponse,
  type SchemaObject,
} from '@nestjs/swagger';
import { AdminJwtGuard } from './admin-jwt.guard.js';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
import { merchantStatuses } from '../domain/admin.repository.js';
import { ApiPage } from '../../../common/presentation/decorator/api-page.decorator.js';
import { AdminService } from '../application/admin.service.js';
import { PlatformAdminGuard, PlatformRoles } from './platform-admin.guard.js';
import {
  DirectoryDto,
  MerchantFiltersDto,
  ReconciliationsDto,
  RecordsDto,
  TransactionsDto,
} from './admin.dto.js';
function detail(data: SchemaObject) {
  return ApiOkResponse({
    schema: {
      type: 'object',
      properties: { success: { type: 'boolean' }, data },
    },
  });
}
const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date-time' };
const str = { type: 'string' };
const count = { type: 'integer' };
const users: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    firstName: str,
    lastName: str,
    email: str,
    emailVerified: { type: 'boolean' },
    isSuspended: { type: 'boolean' },
    createdAt: date,
  },
};
const merchants: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    businessName: str,
    status: { type: 'string', enum: [...merchantStatuses] },
    country: str,
    website: str,
    createdById: uuid,
    createdAt: date,
  },
};
const transactions: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    merchantId: uuid,
    customerId: uuid,
    reference: str,
    amount: str,
    currency: str,
    status: str,
    paymentGateway: str,
    paidAt: { ...date, nullable: true },
    createdAt: date,
  },
};
const refunds: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    merchantId: uuid,
    paymentId: uuid,
    requestedById: uuid,
    amount: str,
    currency: str,
    gateway: str,
    status: str,
    createdAt: date,
  },
};
const settlements: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    merchantId: uuid,
    reference: str,
    gateway: str,
    currency: str,
    grossAmount: str,
    feeAmount: str,
    netAmount: str,
    status: str,
    createdAt: date,
  },
};
const reconciliations: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    merchantId: uuid,
    paymentId: uuid,
    gateway: str,
    paymentStatus: str,
    outcome: str,
    expectedAmount: str,
    expectedCurrency: str,
    gatewayAmount: { ...str, nullable: true },
    gatewayCurrency: { ...str, nullable: true },
    createdAt: date,
  },
};
const auditLogs: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    merchantId: uuid,
    action: str,
    actorType: str,
    actorId: { ...uuid, nullable: true },
    resourceId: uuid,
    previous: { ...str, nullable: true },
    current: { ...str, nullable: true },
    createdAt: date,
  },
};
@Controller('admin')
@ApiTags('Settlix Admin')
@ApiBearerAuth('adminBearer')
@ApiForbiddenResponse({
  description: 'Verified platform staff access required',
})
@UseGuards(AdminJwtGuard, PlatformAdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE')
  @Get('analytics')
  @ApiOperation({ summary: 'Platform totals across all time' })
  @detail({
    type: 'object',
    properties: {
      users: count,
      merchants: count,
      transactions: count,
      successfulPayments: count,
      failedPayments: count,
    },
  })
  overview() {
    return this.admin.overview();
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'SUPPORT')
  @Get('users')
  @ApiOperation({ summary: 'List platform users' })
  @ApiPage(users)
  users(@Query() filters: DirectoryDto) {
    return this.admin.users(filters);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'SUPPORT')
  @Get('users/:id')
  @ApiOperation({ summary: 'Get one user' })
  @detail(users)
  user(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.user(id);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
  @Get('merchants')
  @ApiOperation({ summary: 'List platform merchants' })
  @ApiPage(merchants)
  merchants(@Query() filters: MerchantFiltersDto) {
    return this.admin.merchants(filters);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
  @Get('merchants/:id')
  @ApiOperation({ summary: 'Get one merchant' })
  @detail(merchants)
  merchant(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.merchant(id);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
  @Get('merchants/:id/members')
  @ApiOperation({ summary: 'List members and their merchant roles' })
  @ApiPage({
    type: 'object',
    properties: {
      id: uuid,
      userId: uuid,
      merchantId: uuid,
      role: str,
      createdAt: date,
    },
  })
  merchantMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() filters: PaginationDto,
  ) {
    return this.admin.merchantMembers(id, filters);
  }

  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN')
  @Patch('merchants/:id/suspend')
  @ApiOperation({
    summary: 'Suspend new checkouts, payment initialization and retries',
  })
  @detail(merchants)
  suspend(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: { adminId: string } },
  ) {
    return this.admin.setMerchantStatus(id, 'SUSPENDED', req.user.adminId);
  }

  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN')
  @Patch('merchants/:id/reactivate')
  @ApiOperation({ summary: 'Restore merchant checkout access' })
  @detail(merchants)
  reactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: { adminId: string } },
  ) {
    return this.admin.setMerchantStatus(id, 'ACTIVE', req.user.adminId);
  }

  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
  @Get('transactions')
  @ApiOperation({ summary: 'List platform transactions' })
  @ApiPage(transactions)
  transactions(@Query() filters: TransactionsDto) {
    return this.admin.transactions(filters);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
  @Get('refunds')
  @ApiOperation({ summary: 'List platform refunds' })
  @ApiPage(refunds)
  refunds(@Query() filters: RecordsDto) {
    return this.admin.refunds(filters);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE')
  @Get('settlements')
  @ApiOperation({ summary: 'List platform settlements' })
  @ApiPage(settlements)
  settlements(@Query() filters: RecordsDto) {
    return this.admin.settlements(filters);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE')
  @Get('reconciliations')
  @ApiOperation({ summary: 'List platform reconciliations' })
  @ApiPage(reconciliations)
  reconciliations(@Query() filters: ReconciliationsDto) {
    return this.admin.reconciliations(filters);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN')
  @Get('audit-logs')
  @ApiOperation({ summary: 'List platform audit logs' })
  @ApiPage(auditLogs)
  auditLogs(@Query() filters: RecordsDto) {
    return this.admin.auditLogs(filters);
  }
  @Header('Cache-Control', 'no-store')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
  @Get('merchants/:id/transactions')
  @ApiOperation({ summary: 'List transactions for one merchant' })
  @ApiPage(transactions)
  merchantTransactions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() filters: TransactionsDto,
  ) {
    return this.admin.merchantTransactions(id, filters);
  }
}
