import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import 'reflect-metadata';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { StateVersionInterceptor } from './common/interceptors/state-version.interceptor';
import { PersistenceRouterService } from './database/persistence-router.service';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  const rawCorsOrigin = process.env.CORS_ORIGIN || 'http://localhost:3000';
  const corsOrigins = rawCorsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    exposedHeaders: ['X-State-Version'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const persistence = app.get(PersistenceRouterService);
  app.useGlobalInterceptors(new StateVersionInterceptor(persistence));

  const uploadDir =
    process.env.UPLOAD_DIR && process.env.UPLOAD_DIR.trim()
      ? path.resolve(process.env.UPLOAD_DIR.trim())
      : path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  app.use('/uploads', express.static(uploadDir));
  app.use('/api/uploads', express.static(uploadDir));

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  logger.log(`LMS API listening on http://localhost:${port}/api`);
}

void bootstrap();
