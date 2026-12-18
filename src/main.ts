import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { createApiDocument } from './swagger.js';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/presentation/filters/http-exception.filter.js';
import { ResponseInterceptor } from './common/presentation/interceptor/response.interceptor.js';
import { CustomValidationPipe } from './common/presentation/pipe/validation.pipe.js';
import { SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  // Gateway signatures cover the original JSON bytes.
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Apply the global exception filter to handle HTTP exceptions across the application.
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());

  const document = createApiDocument(app);
  SwaggerModule.setup('api/v1/docs', app, document, {
    customSiteTitle: 'Settlix API',
    swaggerOptions: {
      filter: true,
      docExpansion: 'list',
      displayRequestDuration: true,
    },
  });

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
