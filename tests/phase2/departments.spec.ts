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

describe('Phase 2 Module 1 — DepartmentsModule (/api/v1/departments)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instAId: string;
  let instBId: string;
  let principalAJwt: string;
  let principalBJwt: string;
  let teacherAJwt: string;
  let staffTeacher1Id: string;
  let staffTeacher2Id: string;
  let deptCseId: string;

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

    const pwd = 'Dept#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instAId = generateUuidV7();
    instBId = generateUuidV7();
    const userP1 = generateUuidV7();
    const userP2 = generateUuidV7();
    const userT1 = generateUuidV7();
    const userT2 = generateUuidV7();
    const memP1 = generateUuidV7();
    const memP2 = generateUuidV7();
    const memT1 = generateUuidV7();
    const memT2 = generateUuidV7();
    staffTeacher1Id = generateUuidV7();
    staffTeacher2Id = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          {
            id: instAId,
            code: `D_A_${tag}`,
            name: 'Dept Test College A',
            subdomain: `da-${tag}`.replace(/_/g, '-'),
          },
          {
            id: instBId,
            code: `D_B_${tag}`,
            name: 'Dept Test College B',
            subdomain: `db-${tag}`.replace(/_/g, '-'),
          },
        ],
      });

      await tx.user.createMany({
        data: [
          { id: userP1, email: `pa.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Pri', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userP2, email: `pb.${tag}@b.test`, passwordHash: pwdHash, firstName: 'Pri', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT1, email: `t1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Tea', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT2, email: `t2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Tea', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });

      await tx.institutionMembership.createMany({
        data: [
          { id: memP1, institutionId: instAId, userId: userP1, status: 'ACTIVE' },
          { id: memP2, institutionId: instBId, userId: userP2, status: 'ACTIVE' },
          { id: memT1, institutionId: instAId, userId: userT1, status: 'ACTIVE' },
          { id: memT2, institutionId: instAId, userId: userT2, status: 'ACTIVE' },
        ],
      });

      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: memP1, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: memP2, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memT2, role: 'TEACHER', isActive: true },
        ],
      });

      await tx.staffProfile.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: memP1, employeeCode: `EP1_${tag}`, designation: 'Principal' },
          { id: generateUuidV7(), institutionId: instBId, membershipId: memP2, employeeCode: `EP2_${tag}`, designation: 'Principal' },
          { id: staffTeacher1Id, institutionId: instAId, membershipId: memT1, employeeCode: `ET1_${tag}`, designation: 'Asst Prof' },
          { id: staffTeacher2Id, institutionId: instAId, membershipId: memT2, employeeCode: `ET2_${tag}`, designation: 'Assoc Prof' },
        ],
      });
    });

    principalAJwt = await loginMobile(`pa.${tag}@a.test`, pwd);
    principalBJwt = await loginMobile(`pb.${tag}@b.test`, pwd);
    teacherAJwt = await loginMobile(`t1.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates, validates DTOs, prevents duplicates, and blocks non-Principal mutations on /api/v1/departments', async () => {
    // Teacher denied create
    await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ code: 'CSE', name: 'Computer Science' })
      .expect(403);

    // Invalid code rejected
    await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ code: 'X', name: 'Too Short Code' })
      .expect(400);

    // Principal creates CSE with staffTeacher1Id as initial HOD
    const created = await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ code: 'cse', name: 'Computer Engineering', hodStaffId: staffTeacher1Id })
      .expect(201);
    deptCseId = created.body.data.id;
    expect(created.body.data.code).toBe('CSE');
    expect(created.body.data.hodStaffId).toBe(staffTeacher1Id);

    // Duplicate code returns 409 DUPLICATE_IDENTIFIER
    const dup = await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ code: 'CSE', name: 'Duplicate CSE' })
      .expect(409);
    expect(dup.body.error.code).toBe('DUPLICATE_IDENTIFIER');

    // Re-login Teacher 1 -> now holds both TEACHER and synced HOD role
    const t1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: `t1.${tag}@a.test`, password: 'Dept#Strong2026!', platform: 'ANDROID' })
      .expect(200);
    expect(t1Login.body.data.roles).toEqual(expect.arrayContaining(['TEACHER', 'HOD']));
  });

  it('switches HOD and syncs HOD MembershipRole, enforces tenant isolation, and blocks deleting linked departments', async () => {
    // Reassign HOD to staffTeacher2Id
    const reassigned = await request(app.getHttpServer())
      .put(`/api/v1/departments/${deptCseId}/hod`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ hodStaffId: staffTeacher2Id, reason: 'Rotation of HOD duties' })
      .expect(200);
    expect(reassigned.body.data.hodStaffId).toBe(staffTeacher2Id);

    // Teacher 1 should have HOD role revoked, Teacher 2 should have HOD role active
    const t1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: `t1.${tag}@a.test`, password: 'Dept#Strong2026!', platform: 'ANDROID' })
      .expect(200);
    expect(t1Login.body.data.roles).toEqual(['TEACHER']);

    const t2Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: `t2.${tag}@a.test`, password: 'Dept#Strong2026!', platform: 'ANDROID' })
      .expect(200);
    expect(t2Login.body.data.roles).toEqual(expect.arrayContaining(['TEACHER', 'HOD']));

    // Cross-tenant isolation: Principal B cannot read or mutate Inst A department
    await request(app.getHttpServer())
      .get(`/api/v1/departments/${deptCseId}`)
      .set('Authorization', `Bearer ${principalBJwt}`)
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/api/v1/departments/${deptCseId}`)
      .set('Authorization', `Bearer ${principalBJwt}`)
      .send({ name: 'Cross Tenant Attack' })
      .expect(404);

    // Teacher A can read paginated list with search filter
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/departments?search=computer&page=1&limit=10')
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .expect(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.pagination.totalItems).toBe(1);

    // Cannot assign Inst A staff as HOD of Inst B department
    const instBDept = await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${principalBJwt}`)
      .send({ code: 'MECH', name: 'Mechanical' })
      .expect(201);
    await request(app.getHttpServer())
      .put(`/api/v1/departments/${instBDept.body.data.id}/hod`)
      .set('Authorization', `Bearer ${principalBJwt}`)
      .send({ hodStaffId: staffTeacher1Id })
      .expect(422);

    // Link a class directly -> DELETE must fail with 409 RESOURCE_IN_USE
    const ece = await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ code: 'ECE', name: 'Electronics' })
      .expect(201);
    const eceId = ece.body.data.id;

    await prisma.academicClass.create({
      data: {
        id: generateUuidV7(),
        institutionId: instAId,
        departmentId: eceId,
        code: 'FE-ECE',
        name: 'FE ECE',
        yearLevel: 1,
      },
    });
    const delConflict = await request(app.getHttpServer())
      .delete(`/api/v1/departments/${eceId}`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(409);
    expect(delConflict.body.error.code).toBe('RESOURCE_IN_USE');

    // Unused department soft-deletes cleanly and disappears from list
    await request(app.getHttpServer())
      .delete(`/api/v1/departments/${deptCseId}`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/departments/${deptCseId}`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(404);
  });
});
