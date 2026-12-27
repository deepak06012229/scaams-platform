import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import 'dotenv/config';
import type { INestApplication, INestApplicationContext } from '@nestjs/common';
import request from 'supertest';
import { QUEUES } from '@scaams/constants';
import { ScaamsApiClient } from '@scaams/api-client';
import { validateEnv } from '@scaams/validation';
import {
  CacheService,
  MailService,
  OutboxDispatcherService,
  OutboxWriterService,
  PrismaService,
  RedisService,
  StorageService,
  bootstrapWorker,
  createConfiguredApp,
  hashPasswordArgon2id,
  verifyPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 0 — Infrastructure, Health, Outbox, Redis, Storage & API Client', () => {
  let apiApp: INestApplication;
  let workerCtx: INestApplicationContext;
  let baseUrl: string;

  before(async () => {
    apiApp = await createConfiguredApp();
    await apiApp.listen(0);
    const addr = apiApp.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    workerCtx = await bootstrapWorker();
  });

  after(async () => {
    await workerCtx?.close();
    await apiApp?.close();
  });

  it('validates environment configuration strictly via Zod and rejects missing secrets', () => {
    const valid = validateEnv(process.env);
    assert.equal(valid.STORAGE_BUCKET, 'scaams-private');

    assert.throws(
      () =>
        validateEnv({
          ...process.env,
          JWT_ACCESS_SECRET: 'too_short',
        }),
      /Environment configuration validation failed/,
    );
  });

  it('exposes /api/v1/health/live and /api/v1/health/ready with standard envelope and security headers', async () => {
    const liveRes = await request(apiApp.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200);

    assert.equal(liveRes.body.success, true);
    assert.equal(liveRes.body.data.status, 'ok');
    assert.ok(liveRes.headers['x-request-id']);
    assert.equal(liveRes.headers['x-content-type-options'], 'nosniff');

    const readyRes = await request(apiApp.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200);

    assert.equal(readyRes.body.success, true);
    assert.equal(readyRes.body.data.status, 'ok');
    assert.equal(readyRes.body.data.dependencies.postgres.status, 'up');
    assert.equal(readyRes.body.data.dependencies.redis.status, 'up');
    assert.equal(readyRes.body.data.dependencies.storage.status, 'up');

    const errRes = await request(apiApp.getHttpServer())
      .get('/api/v1/nonexistent-route-phase0')
      .expect(404);
    assert.equal(errRes.body.success, false);
    assert.equal(errRes.body.error.code, 'RESOURCE_NOT_FOUND');
    assert.ok(errRes.body.meta.requestId);

    const swaggerRes = await request(apiApp.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    assert.equal(swaggerRes.body.info.title, 'SCAAMS 2.0 API');
    assert.ok(swaggerRes.body.paths['/api/v1/health/ready']);
  });

  it('supports shared @scaams/api-client against live NestJS HTTP endpoints', async () => {
    const client = new ScaamsApiClient({
      baseUrl,
      authMode: 'cookie',
    });
    const live = await client.healthLive();
    const ready = await client.healthReady();
    assert.equal(live.success, true);
    assert.equal(live.data.status, 'ok');
    assert.equal(ready.data.dependencies.postgres.status, 'up');
  });

  it('sets transaction-scoped PostgreSQL tenant setting cleanly inside PrismaService.runInTransaction', async () => {
    const prisma = apiApp.get(PrismaService);
    const fakeInstId = crypto.randomUUID();
    const observed = await prisma.runInTransaction(
      async (tx) => {
        const rows = await tx.$queryRaw<Array<{ current_inst: string | null }>>`
          SELECT current_setting('app.current_institution_id', true) AS current_inst
        `;
        return rows[0]?.current_inst ?? null;
      },
      { institutionId: fakeInstId },
    );
    assert.equal(observed, fakeInstId);

    const seededPlans = await prisma.subscriptionPlan.count();
    assert.ok(seededPlans >= 4, `Expected >= 4 seeded SaaS plans, got ${seededPlans}`);
  });

  it('isolates Redis cache entries by institution namespace cleanly', async () => {
    const cache = apiApp.get(CacheService);
    const instA = crypto.randomUUID();
    const instB = crypto.randomUUID();
    await cache.setJson(instA, 'phase0', 'sample', { ok: true }, 30);

    const fromA = await cache.getJson<{ ok: boolean }>(instA, 'phase0', 'sample');
    const fromB = await cache.getJson<{ ok: boolean }>(instB, 'phase0', 'sample');
    assert.deepEqual(fromA, { ok: true });
    assert.equal(fromB, null);

    await cache.delete(instA, 'phase0', 'sample');
  });

  it('verifies private MinIO bucket presigned upload/download and rejects anonymous public access', async () => {
    const storage = apiApp.get(StorageService);
    const key = `phase0-smoke/${crypto.randomUUID()}.txt`;
    const body = Buffer.from('SCAAMS 2.0 Private Object Storage Verification', 'utf8');

    const putUrl = await storage.createPresignedUploadUrl({
      key,
      contentType: 'text/plain',
      sizeBytes: body.length,
      expiresInSeconds: 60,
    });
    const putResp = await fetch(putUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'text/plain',
      },
      body,
    });
    assert.equal(putResp.status, 200);

    // Direct unsigned request to private bucket must fail with 403 Forbidden
    const unsignedUrl = `${process.env.STORAGE_ENDPOINT}/${process.env.STORAGE_BUCKET}/${key}`;
    const unsignedResp = await fetch(unsignedUrl);
    assert.equal(unsignedResp.status, 403);

    const getUrl = await storage.createPresignedDownloadUrl({
      key,
      filename: 'smoke-test.txt',
      expiresInSeconds: 60,
    });
    const getResp = await fetch(getUrl);
    assert.equal(getResp.status, 200);
    assert.equal(
      getResp.headers.get('content-disposition'),
      'attachment; filename="smoke-test.txt"',
    );
    const downloaded = await getResp.text();
    assert.equal(downloaded, body.toString('utf8'));

    await storage.deleteObject(key);
  });

  it('hashes and verifies passwords with Argon2id memory-hard parameters', async () => {
    const hash = await hashPasswordArgon2id('Scaams#Strong2026');
    assert.match(hash, /^\$argon2id\$/);
    assert.equal(await verifyPasswordArgon2id(hash, 'Scaams#Strong2026'), true);
    assert.equal(await verifyPasswordArgon2id(hash, 'WrongPassword!123'), false);
  });

  it('verifies SMTP connectivity and transactional Outbox -> Worker -> BullMQ roundtrip & atomic rollback', async () => {
    const prisma = apiApp.get(PrismaService);
    const outboxWriter = apiApp.get(OutboxWriterService);
    const dispatcher = workerCtx.get(OutboxDispatcherService);
    const redis = apiApp.get(RedisService);
    const mail = apiApp.get(MailService);

    const smtpOk = await mail.verifyConnection();
    assert.equal(smtpOk, true);

    // 1. Atomic rollback test: failed DB transaction must NOT persist outbox event
    const rollbackKey = `phase0-rollback-${crypto.randomUUID()}`;
    await assert.rejects(
      () =>
        prisma.runInTransaction(async (tx) => {
          await outboxWriter.enqueue(tx, {
            institutionId: null,
            aggregateType: 'System',
            aggregateId: crypto.randomUUID(),
            eventType: 'infra.smoke_ping',
            queueName: QUEUES.NOTIFICATIONS,
            idempotencyKey: rollbackKey,
            payload: { markerKey: 'should-not-run' },
          });
          throw new Error('Simulated domain failure');
        }),
      /Simulated domain failure/,
    );
    const rolledBackCount = await prisma.outboxEvent.count({
      where: { idempotencyKey: rollbackKey },
    });
    assert.equal(rolledBackCount, 0);

    // 2. Successful commit -> Worker OutboxDispatcher -> BullMQ NotificationsWorkerProcessor -> Redis marker
    const commitKey = `phase0-commit-${crypto.randomUUID()}`;
    const markerKey = `scaams:phase0:smoke:${crypto.randomUUID()}`;
    const created = await prisma.runInTransaction(async (tx) =>
      outboxWriter.enqueue(tx, {
        institutionId: null,
        aggregateType: 'System',
        aggregateId: crypto.randomUUID(),
        eventType: 'infra.smoke_ping',
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: commitKey,
        payload: { markerKey },
      }),
    );

    const dispatchStats = await dispatcher.dispatchPendingBatch(50);
    assert.ok(dispatchStats.published >= 1);

    let markerValue: string | null = null;
    for (let i = 0; i < 40; i++) {
      markerValue = await redis.client.get(markerKey);
      if (markerValue === 'processed') {
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(markerValue, 'processed');

    const persisted = await prisma.outboxEvent.findUnique({
      where: { id: created.id },
    });
    assert.equal(persisted?.status, 'PUBLISHED');
    assert.ok(persisted?.publishedAt);

    // Clean up smoke row & Redis marker
    await redis.client.del(markerKey);
    await prisma.outboxEvent.delete({ where: { id: created.id } });
  });
});
