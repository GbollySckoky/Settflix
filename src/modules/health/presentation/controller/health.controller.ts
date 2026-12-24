import {
  Controller,
  Get,
  Header,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { HealthService } from '../../domain/health.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Check that the application is running without querying dependencies',
  })
  @ApiOkResponse({
    schema: { example: { success: true, data: { status: 'alive' } } },
  })
  live() {
    return { status: 'alive' };
  }

  @Get()
  @ApiExcludeEndpoint()
  @Header('Cache-Control', 'no-store')
  legacy() {
    return this.ready();
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check application readiness' })
  @ApiOkResponse({
    description: 'Database and Redis are reachable',
    schema: { example: { success: true, data: { status: 'healthy' } } },
  })
  @ApiServiceUnavailableResponse({
    description: 'Database or Redis is unavailable',
    schema: {
      example: {
        success: false,
        statusCode: 503,
        message: 'unhealthy',
        path: '/api/v1/health/ready',
        timestamp: '2026-12-21T12:00:00.000Z',
      },
    },
  })
  async ready() {
    const { status } = await this.healthService.checkHealth();
    if (status === 'unhealthy')
      throw new ServiceUnavailableException('unhealthy');
    return { status };
  }
}
