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

describe('Phase 2 Module 3 — ClassesModule & DivisionsModule', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instAId: string;
  let instBId: string;
  let deptCseId: string;
  let deptEceId: string;
  let yearId: string;
  let staffTeacherId: string;
  let principalAJwt: string;
  let hodCseJwt: string;
  let principalBJwt: string;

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

    const pwd = 'ClsDiv#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instAId = generateUuidV7();
    instBId = generateUuidV7();
    deptCseId = generateUuidV7();
    deptEceId = generateUuidV7();
    yearId = generateUuidV7();
    const userPA = generateUuidV7();
    const userHod = generateUuidV7();
    const userT = generateUuidV7();
    const userPB = generateUuidV7();
    const memPA = generateUuidV7();
    const memHod = generateUuidV7();
    const memT = generateUuidV7();
    const memPB = generateUuidV7();
    const staffHodId = generateUuidV7();
    staffTeacherId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          { id: instAId, code: `CD_A_${tag}`, name: 'ClassDiv College A', subdomain: `cda-${tag}`.replace(/_/g, '-') },
          { id: instBId, code: `CD_B_${tag}`, name: 'ClassDiv College B', subdomain: `cdb-${tag}`.replace(/_/g, '-') },
        ],
      });
      await tx.user.createMany({
        data: [
          { id: userPA, email: `cdpa.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Pri', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userHod, email: `cdhod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Cse', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT, email: `cdt.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Tea', lastName: 'Ment', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userPB, email: `cdpb.${tag}@b.test`, passwordHash: pwdHash, firstName: 'Pri', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memPA, institutionId: instAId, userId: userPA, status: 'ACTIVE' },
          { id: memHod, institutionId: instAId, userId: userHod, status: 'ACTIVE' },
          { id: memT, institutionId: instAId, userId: userT, status: 'ACTIVE' },
          { id: memPB, institutionId: instBId, userId: userPB, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: memPA, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memT, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: memPB, role: 'PRINCIPAL', isActive: true },
        ],
      });
      await tx.staffProfile.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: memPA, employeeCode: `CDP_${tag}`, designation: 'Principal' },
          { id: staffHodId, institutionId: instAId, membershipId: memHod, employeeCode: `CDH_${tag}`, designation: 'HOD' },
          { id: staffTeacherId, institutionId: instAId, membershipId: memT, employeeCode: `CDT_${tag}`, designation: 'Prof' },
        ],
      });
      await tx.department.createMany({
        data: [
          { id: deptCseId, institutionId: instAId, code: 'CSE', name: 'Computer Engg', hodStaffId: staffHodId },
          { id: deptEceId, institutionId: instAId, code: 'ECE', name: 'Electronics', hodStaffId: null },
        ],
      });
      await tx.academicYear.create({
        data: { id: yearId, institutionId: instAId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true },
      });
    });

    principalAJwt = await loginMobile(`cdpa.${tag}@a.test`, pwd);
    hodCseJwt = await loginMobile(`cdhod.${tag}@a.test`, pwd);
    principalBJwt = await loginMobile(`cdpb.${tag}@b.test`, pwd);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('enforces HOD department scope on Classes/Divisions/Batches, capacity invariants & tenant isolation', async () => {
    // HOD CSE can create class inside CSE, CANNOT create inside ECE
    await request(app.getHttpServer())
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ departmentId: deptEceId, code: 'FE-ECE', name: 'FE ECE', yearLevel: 1 })
      .expect(403);

    const cseClassRes = await request(app.getHttpServer())
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ departmentId: deptCseId, code: 'se-cse', name: 'Second Year CSE', yearLevel: 2 })
      .expect(201);
    const cseClassId = cseClassRes.body.data.id;
    expect(cseClassRes.body.data.code).toBe('SE-CSE');

    const eceClassRes = await request(app.getHttpServer())
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ departmentId: deptEceId, code: 'SE-ECE', name: 'Second Year ECE', yearLevel: 2 })
      .expect(201);
    const eceClassId = eceClassRes.body.data.id;

    // HOD CSE cannot create division inside ECE class
    await request(app.getHttpServer())
      .post('/api/v1/divisions')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ academicYearId: yearId, classId: eceClassId, name: 'A', maxCapacity: 60 })
      .expect(403);

    // HOD CSE creates Division A in SE-CSE with classTeacherStaffId
    const divRes = await request(app.getHttpServer())
      .post('/api/v1/divisions')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ academicYearId: yearId, classId: cseClassId, name: 'a', maxCapacity: 60, classTeacherStaffId: staffTeacherId })
      .expect(201);
    const divId = divRes.body.data.id;
    expect(divRes.body.data.name).toBe('A');
    expect(divRes.body.data.classTeacherStaffId).toBe(staffTeacherId);

    // Duplicate division rejected
    await request(app.getHttpServer())
      .post('/api/v1/divisions')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ academicYearId: yearId, classId: cseClassId, name: 'A', maxCapacity: 60 })
      .expect(409);

    // Batch maxCapacity exceeding division maxCapacity rejected (422)
    await request(app.getHttpServer())
      .post(`/api/v1/divisions/${divId}/batches`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ code: 'A1', name: 'Batch A1', maxCapacity: 70 })
      .expect(422);

    const b1Res = await request(app.getHttpServer())
      .post(`/api/v1/divisions/${divId}/batches`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ code: 'a1', name: 'Batch A1', maxCapacity: 20 })
      .expect(201);
    const batchId = b1Res.body.data.id;
    expect(b1Res.body.data.code).toBe('A1');

    // Cannot delete SE-CSE class while Division A exists (409 RESOURCE_IN_USE)
    const delClassConflict = await request(app.getHttpServer())
      .delete(`/api/v1/classes/${cseClassId}`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .expect(409);
    expect(delClassConflict.body.error.code).toBe('RESOURCE_IN_USE');

    // Reassign class teacher cleanly & delete unused batch + unused class
    await request(app.getHttpServer())
      .put(`/api/v1/divisions/${divId}/class-teacher`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .send({ classTeacherStaffId: null })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/division-batches/${batchId}`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/classes/${eceClassId}`)
      .set('Authorization', `Bearer ${principalAJwt}`)
      .expect(200);

    // Cross-tenant isolation check
    await request(app.getHttpServer())
      .get(`/api/v1/divisions/${divId}`)
      .set('Authorization', `Bearer ${principalBJwt}`)
      .expect(404);
  });
});
