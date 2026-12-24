import 'dotenv/config';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';
import { NestFactory } from '@nestjs/core';
import { createApiDocument } from './swagger.js';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/presentation/filters/http-exception.filter.js';
import { ResponseInterceptor } from './common/presentation/interceptor/response.interceptor.js';
import { CustomValidationPipe } from './common/presentation/pipe/validation.pipe.js';
import { SwaggerModule } from '@nestjs/swagger';

const localOriginPattern =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const allowedOrigins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

async function bootstrap() {
  // Gateway signatures cover the original JSON bytes.
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Apply the global exception filter to handle HTTP exceptions across the application.
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());

  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests with no Origin (Postman, mobile apps, curl)
      if (!origin) {
        return callback(null, true);
      }

      // Allow localhost during development
      if (localOriginPattern.test(origin)) {
        return callback(null, true);
      }

      // If no CORS_ORIGINS is configured, allow all origins
      if (allowedOrigins.length === 0) {
        return callback(null, true);
      }

      // Allow configured production origins
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked origin: ${origin}`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Server-Timing', 'X-Request-Id'],
  } satisfies CorsOptions);

  app.setGlobalPrefix('api/v1');

  const document = createApiDocument(app);
  SwaggerModule.setup('api/v1/docs', app, document, {
    customSiteTitle: 'Settlix API',
    swaggerOptions: {
      filter: true,
      docExpansion: 'list',
      displayRequestDuration: true,
    },
  });

  const port = process.env.PORT ?? 3000;

  await app.listen(port, '0.0.0.0');

  console.log(`Application running on port ${port}`);

}
await bootstrap();
