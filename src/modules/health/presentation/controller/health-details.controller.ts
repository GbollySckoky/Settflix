import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminJwtGuard } from '../../../admin/presentation/admin-jwt.guard.js';
import {
  PlatformAdminGuard,
  PlatformRoles,
} from '../../../admin/presentation/platform-admin.guard.js';
import { HealthService } from '../../domain/health.service.js';

// Registered in AdminModule so the public probes do not depend on staff auth.
@ApiTags('Health')
@ApiBearerAuth('adminBearer')
@UseGuards(AdminJwtGuard, PlatformAdminGuard)
@Controller('health')
export class HealthDetailsController {
  constructor(private readonly health: HealthService) {}

  @Get('details')
  @PlatformRoles('SUPER_ADMIN', 'ADMIN')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Inspect database, Redis, memory and process diagnostics',
  })
  @ApiOkResponse({
    description: 'Diagnostic report, including when a dependency is down',
  })
  @ApiUnauthorizedResponse({ description: 'Staff login required' })
  @ApiForbiddenResponse({
    description: 'Only Settlix ADMIN and SUPER_ADMIN have access',
  })
  details() {
    return this.health.checkHealth();
  }
}
