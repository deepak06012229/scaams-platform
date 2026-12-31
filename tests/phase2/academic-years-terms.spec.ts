import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  PrismaService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 2 Module 2 — AcademicYearsModule & AcademicTermsModule', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instAId: string;
  let instBId: string;
  let principalAJwt: string;
  let principalBJwt: string;
  let studentAJwt: string;

  async function loginMobile(email: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password, platform: 'ANDROID' })
      .expect(200);
    return res.body.data.accessToken as string;
  }

  beforeAll(async () => {
    app = await createConfiguredApp();
    await app.listen(0);
    prisma = app.get(PrismaService);

    const pwd = 'Cal#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instAId = generateUuidV7();
    instBId = generateUuidV7();
    const userPA = generateUuidV7();
    const userPB = generateUuidV7();
    const userSA = generateUuidV7();
    const memPA = generateUuidV7();
    const memPB = generateUuidV7();
    const memSA = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          { id: instAId, code: `Y_A_${tag}`, name: 'Year College A', subdomain: `ya-${tag}`.replace(/_/g, '-') },
          { id: instBId, code: `Y_B_${tag}`, name: 'Year College B', subdomain: `yb-${tag}`.replace(/_/g, '-') },
        ],
      });
      await tx.user.createMany({
        data: [
          { id: userPA, email: `ypa.${tag}@a.test`, passwordHash: pwdHash, firstName: 'P', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userPB, email: `ypb.${tag}@b.test`, passwordHash: pwdHash, firstName: 'P', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userSA, email: `ysa.${tag}@a.test`, passwordHash: pwdHash, firstName: 'S', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memPA, institutionId: instAId, userId: userPA, status: 'ACTIVE' },
          { id: memPB, institutionId: instBId, userId: userPB, status: 'ACTIVE' },
          { id: memSA, institutionId: instAId, userId: userSA, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: memPA, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: memPB, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memSA, role: 'STUDENT', isActive: true },
        ],
      });
    });

    principalAJwt = await loginMobile(`ypa.${tag}@a.test`, pwd);
    principalBJwt = await loginMobile(`ypb.${tag}@b.test`, pwd);
    studentAJwt = await loginMobile(`ysa.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('enforces date bounds, single-current partial uniqueness, parent-child lifecycle & RBAC across AcademicYears and AcademicTerms', async () => {
    // Student cannot create academic year
    await request(app.getHttpServer())
      .post('/api/v1/academic-years')
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({ name: '2026-27', startDate: '2026-07-01', endDate: '2027-06-30' })
      .expect(403);

    // Invalid date range rejected
    await request(app.getHttpServer())
      .post('/api/v1/academic-years')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ name: 'Invalid', startDate: '2027-07-01', endDate: '2026-06-30' })
      .expect(422);

    const y1Res = await request(app.getHttpServer())
      .post('/api/v1/academic-years')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ name: '2026-27', startDate: '2026-07-01', endDate: '2027-06-30' })
      .expect(201);
    const y1Id = y1Res.body.data.id;

    const y2Res = await request(app.getHttpServer())
      .post('/api/v1/academic-years')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ name: '2027-28', startDate: '2027-07-01', endDate: '2028-06-30' })
      .expect(201);
    const y2Id = y2Res.body.data.id;

    // Create Term 1 out of parent bounds rejected
    await request(app.getHttpServer())
      .post('/api/v1/academic-terms')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({
        academicYearId: y1Id,
        name: 'Out of Bounds',
        termType: 'ODD',
        termNumber: 1,
        startDate: '2026-06-01',
        endDate: '2026-12-15',
      })
      .expect(422);

    const t1Res = await request(app.getHttpServer())
      .post('/api/v1/academic-terms')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({
        academicYearId: y1Id,
        name: 'Semester 1 (Odd)',
        termType: 'ODD',
        termNumber: 1,
        startDate: '2026-07-01',
        endDate: '2026-12-15',
      })
      .expect(201);
    const t1Id = t1Res.body.data.id;

    const t2Res = await request(app.getHttpServer())
      .post('/api/v1/academic-terms')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({
        academicYearId: y1Id,
        name: 'Semester 2 (Even)',
        termType: 'EVEN',
        termNumber: 2,
        startDate: '2027-01-01',
        endDate: '2027-05-31',
      })
      .expect(201);
    const t2Id = t2Res.body.data.id;

    // Cannot activate term while parent AcademicYear is still UPCOMING
    await request(app.getHttpServer())
      .post(`/api/v1/academic-terms/${t1Id}/activate`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(422);

    // Activate y1 -> Student can fetch /academic-years/current
    await request(app.getHttpServer())
      .post(`/api/v1/academic-years/${y1Id}/activate`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(200);

    const curYear = await request(app.getHttpServer())
      .get('/api/v1/academic-years/current')
      .set('Authorization', `Bearer ${studentAJwt}`)
      .expect(200);
    expect(curYear.body.data.id).toBe(y1Id);

    // Activate t1, then switch current to t2 cleanly (single is_current enforced)
    await request(app.getHttpServer())
      .post(`/api/v1/academic-terms/${t1Id}/activate`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/academic-terms/${t2Id}/activate`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(200);

    const curTerm = await request(app.getHttpServer())
      .get('/api/v1/academic-terms/current')
      .set('Authorization', `Bearer ${studentAJwt}`)
      .expect(200);
    expect(curTerm.body.data.id).toBe(t2Id);

    // Switch current year cleanly to y2 without partial unique violation
    await request(app.getHttpServer())
      .post(`/api/v1/academic-years/${y2Id}/activate`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(200);

    // Cannot close y1 while open terms exist
    await request(app.getHttpServer())
      .post(`/api/v1/academic-years/${y1Id}/close`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ archive: false })
      .expect(409);

    // Close both terms, then archive y1
    await request(app.getHttpServer())
      .post(`/api/v1/academic-terms/${t1Id}/close`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({})
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/academic-terms/${t2Id}/close`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({})
      .expect(200);

    const closedYear = await request(app.getHttpServer())
      .post(`/api/v1/academic-years/${y1Id}/close`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ archive: true })
      .expect(200);
    expect(closedYear.body.data.status).toBe('ARCHIVED');

    // Cross-tenant isolation: Inst B cannot see Inst A's academic years/terms
    await request(app.getHttpServer())
      .get('/api/v1/academic-years/current')
      .set('Authorization', `Bearer ${principalBJwt}`)
      .expect(404);
  });
});
