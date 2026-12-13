import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/presentation/filters/http-exception.filter.js';
import { ResponseInterceptor } from './common/presentation/interceptor/response.interceptor.js';
import { CustomValidationPipe } from './common/presentation/pipe/validation.pipe.js';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Apply the global exception filter to handle HTTP exceptions across the application.
  app.useGlobalFilters(new HttpExceptionFilter);
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());

  const config = new DocumentBuilder()
    .setTitle('Settflix API')
    .setDescription('The Settflix API description')
    .setVersion('1.0')
    .addTag('Settflix')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  
  SwaggerModule.setup('api/v1/docs', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
