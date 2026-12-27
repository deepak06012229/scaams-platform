import 'reflect-metadata';
import { INestApplicationContext, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import { WorkerModule } from './worker.module';

export async function createWorkerContext(): Promise<INestApplicationContext> {
  const ctx = await NestFactory.createApplicationContext(WorkerModule, {
    bufferLogs: true,
  });
  ctx.useLogger(ctx.get(PinoLogger));
  ctx.enableShutdownHooks();
  return ctx;
}

export async function bootstrapWorker(): Promise<INestApplicationContext> {
  const ctx = await createWorkerContext();
  const logger = new Logger('BootstrapWorker');
  logger.log(
    'SCAAMS 2.0 Worker process started (Outbox dispatcher + BullMQ consumers active)',
  );
  return ctx;
}
