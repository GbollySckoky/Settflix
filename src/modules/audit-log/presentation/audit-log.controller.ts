import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiForbiddenResponse,
  type SchemaObject,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { ApiPage } from '../../../common/presentation/decorator/api-page.decorator.js';
import { AuditLogService } from '../application/audit-log.service.js';
import { actions } from '../domain/audit-log.js';
import { AuditFiltersDto } from './audit-log.dto.js';
const uuid: SchemaObject = { type: 'string', format: 'uuid' };
const entry: SchemaObject = {
  type: 'object',
  properties: {
    id: uuid,
    merchantId: uuid,
    resourceId: uuid,
    action: { type: 'string', enum: [...actions] },
    actorType: {
      type: 'string',
      enum: ['user', 'platform_admin', 'guest', 'gateway', 'system'],
    },
    actorId: { ...uuid, nullable: true },
    previous: { type: 'string', nullable: true },
    current: { type: 'string', nullable: true },
    createdAt: { type: 'string', format: 'date-time' },
  },
};
type AuthRequest = { user: { userId: string } };
@ApiTags('Audit logs')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@ApiForbiddenResponse({ description: 'Merchant owner access required' })
@Controller('merchants/:merchantId/audit-logs')
export class AuditLogController {
  constructor(private readonly logs: AuditLogService) {}
  @Get()
  @ApiOperation({ summary: 'Search merchant audit history, newest first' })
  @ApiPage(entry)
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: AuditFiltersDto,
  ) {
    return this.logs.list(req.user.userId, merchantId, filters);
  }
  @Get(':id')
  @ApiOperation({ summary: 'View one merchant audit entry' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { success: { type: 'boolean', example: true }, data: entry },
    },
  })
  get(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.logs.get(req.user.userId, merchantId, id);
  }
}
