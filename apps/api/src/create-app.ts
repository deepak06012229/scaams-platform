import { INestApplication } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { AppConfigService } from './common/config/app-config.module';
import { GlobalExceptionFilter } from './common/exceptions/global-exception.filter';
import { RequestIdInterceptor } from './common/interceptors/request-id.interceptor';
import { ResponseTransformInterceptor } from './common/interceptors/response-transform.interceptor';
import { createGlobalValidationPipe } from './common/pipes/global-validation.pipe';

export async function configureApiApp(app: INestApplication): Promise<void> {
  const config = app.get(AppConfigService);
  const reflector = app.get(Reflector);

  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.corsAllowedOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Institution-Id',
      'X-Request-Id',
      'Idempotency-Key',
    ],
  });

  app.setGlobalPrefix(config.apiPrefix);
  app.useGlobalPipes(createGlobalValidationPipe());
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(
    new RequestIdInterceptor(),
    new ResponseTransformInterceptor(reflector),
  );

  if (!config.isProduction) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('SCAAMS 2.0 API')
      .setDescription(
        'Multi-Tenant SaaS Smart Curriculum Activity & Attendance Management System by EditoLabs',
      )
      .setVersion('2.0.0')
      .addBearerAuth()
      .addCookieAuth('scaams_at')
      .build();
    const doc = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, doc, {
      swaggerOptions: { persistAuthorization: true },
    });
  }
}

export async function createConfiguredApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  await configureApiApp(app);
  return app;
}
