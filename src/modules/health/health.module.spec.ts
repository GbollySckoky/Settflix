import { Test } from '@nestjs/testing';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { HttpExceptionFilter } from '../../common/presentation/filters/http-exception.filter.js';
import { ResponseInterceptor } from '../../common/presentation/interceptor/response.interceptor.js';
import { createApiDocument } from '../../swagger.js';
import { HealthModule } from './health.module.js';
import { HealthService } from './domain/health.service.js';

it('documents both readiness responses and keeps diagnostics private', async () => {
  const redis = {
    ping: vi
      .fn()
      .mockResolvedValueOnce('PONG')
      .mockRejectedValue(new Error('offline')),
    disconnect: vi.fn(),
  };
  const mod = await Test.createTestingModule({ imports: [HealthModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider('REDIS_CLIENT')
    .useValue(redis)
    .compile();
  const app = mod.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    vi.spyOn(app.get(HealthService), 'checkDatabase').mockResolvedValue(true);
    const path = '/api/v1/health/ready';
    const operation = createApiDocument(app).paths[path]?.get;
    expect(operation?.tags).toEqual(['Health']);
    expect(Object.keys(operation!.responses)).toEqual(['200', '503']);
    const api = request(app.getHttpServer());
    await api
      .get('/api/v1/health/live')
      .expect(200, { success: true, data: { status: 'alive' } });
    expect(redis.ping).not.toHaveBeenCalled();
    expect(app.get(HealthService).checkDatabase).not.toHaveBeenCalled();
    await api
      .get(path)
      .expect('Cache-Control', 'no-store')
      .expect(200, { success: true, data: { status: 'healthy' } });
    const { body } = await api.get(path).expect(503);
    await api.get('/api/v1/health').expect(503);
    expect(body).toEqual({
      success: false,
      statusCode: 503,
      message: 'unhealthy',
      path,
      timestamp: expect.any(String),
    });
  } finally {
    await app.close();
  }
  expect(redis.disconnect).toHaveBeenCalledOnce();
});
