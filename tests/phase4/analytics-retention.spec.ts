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

describe('Phase 4 Modules 5 & 6 — AnalyticsModule & RetentionModule', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptId: string;
  let termId: string;
  let cycleId: string;

  let prinJwt: string;
  let hodJwt: string;
  let stuJwt: string;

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

    const pwd = 'Govern#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptId = generateUuidV7();
    const yearId = generateUuidV7();
    termId = generateUuidV7();
    const semId = generateUuidV7();
    const clsId = generateUuidV7();
    const divId = generateUuidV7();
    const subjId = generateUuidV7();
    const offId = generateUuidV7();
    cycleId = generateUuidV7();

    const uPrin = generateUuidV7();
    const uHod = generateUuidV7();
    const uStu = generateUuidV7();
    const mPrin = generateUuidV7();
    const mHod = generateUuidV7();
    const mStu = generateUuidV7();
    const stHod = generateUuidV7();
    const stuId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instId, code: `GOV_${tag}`, name: 'Governance Tech', subdomain: `gov-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: uPrin, email: `gprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'Gov', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uHod, email: `ghod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Gov', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uStu, email: `gstu.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'Gov', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mPrin, institutionId: instId, userId: uPrin, status: 'ACTIVE' },
          { id: mHod, institutionId: instId, userId: uHod, status: 'ACTIVE' },
          { id: mStu, institutionId: instId, userId: uStu, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: mPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mStu, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.staffProfile.create({ data: { id: stHod, institutionId: instId, membershipId: mHod, employeeCode: `GH_${tag}`, designation: 'HOD' } });
      await tx.department.create({ data: { id: deptId, institutionId: instId, code: 'CSE', name: 'CSE', hodStaffId: stHod } });
      await tx.staffProfile.update({ where: { id: stHod }, data: { departmentId: deptId } });
      await tx.studentProfile.create({ data: { id: stuId, institutionId: instId, membershipId: mStu, homeDepartmentId: deptId, admissionNumber: `GS_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' } });
      await tx.academicYear.create({ data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true } });
      await tx.academicTerm.create({ data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-20'), status: 'ACTIVE', isCurrent: true } });
      await tx.curriculumSemester.create({ data: { id: semId, institutionId: instId, semesterNumber: 1, code: 'S1', name: 'Sem 1', yearLevel: 1 } });
      await tx.academicClass.create({ data: { id: clsId, institutionId: instId, departmentId: deptId, code: 'FE', name: 'FE', yearLevel: 1 } });
      await tx.division.create({ data: { id: divId, institutionId: instId, academicYearId: yearId, classId: clsId, name: 'A' } });
      await tx.subject.create({ data: { id: subjId, institutionId: instId, departmentId: deptId, defaultCurriculumSemesterId: semId, code: 'CS301', name: 'OS', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 } });
      await tx.subjectOffering.create({ data: { id: offId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: clsId, divisionId: divId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 } });
      await tx.examCycle.create({ data: { id: cycleId, institutionId: instId, academicTermId: termId, code: `FIN_${tag}`, name: 'Finals', examType: 'END_SEMESTER', status: 'OPEN_FOR_SUBMISSION' } });
    });

    prinJwt = await loginMobile(`gprin.${tag}@a.test`, pwd);
    hodJwt = await loginMobile(`ghod.${tag}@a.test`, pwd);
    stuJwt = await loginMobile(`gstu.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('provides Redis-cached scoped analytics and retention legal-hold enforcement', async () => {
    // 1. Institution analytics -> Principal succeeds & 2nd call hits Redis cache; HOD & Student denied
    await request(app.getHttpServer())
      .get('/api/v1/analytics/institution/overview')
      .set('Authorization', `Bearer ${stuJwt}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/analytics/institution/overview')
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(403);

    const inst1 = await request(app.getHttpServer())
      .get(`/api/v1/analytics/institution/overview?academicTermId=${termId}`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    expect(inst1.body.data.totalStudents).toBe(1);
    expect(inst1.body.data.cached).toBe(false);

    const inst2 = await request(app.getHttpServer())
      .get(`/api/v1/analytics/institution/overview?academicTermId=${termId}`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    expect(inst2.body.data.cached).toBe(true);

    // Department analytics accessible by HOD
    await request(app.getHttpServer())
      .get(`/api/v1/analytics/departments/${deptId}/overview?academicTermId=${termId}`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/analytics/results/distribution?examCycleId=${cycleId}`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/analytics/curriculum/progress?academicTermId=${termId}`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(200);

    // 2. Retention policy + AUDIT_LOGS PURGE_DIRECT rejection + LegalHold blocking dry-check
    await request(app.getHttpServer())
      .put('/api/v1/retention/policies/NOTIFICATIONS')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        retentionDays: 90,
        retentionAnchor: 'EVENT_CREATED_AT',
        archivalAction: 'PURGE_DIRECT',
        isActive: true,
      })
      .expect(403);

    await request(app.getHttpServer())
      .put('/api/v1/retention/policies/AUDIT_LOGS')
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({
        retentionDays: 365,
        retentionAnchor: 'EVENT_CREATED_AT',
        archivalAction: 'PURGE_DIRECT',
        isActive: true,
      })
      .expect(422);

    const polRes = await request(app.getHttpServer())
      .put('/api/v1/retention/policies/NOTIFICATIONS')
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({
        retentionDays: 90,
        retentionAnchor: 'EVENT_CREATED_AT',
        archivalAction: 'PURGE_DIRECT',
        isActive: true,
      })
      .expect(200);
    expect(polRes.body.data.retentionDays).toBe(90);

    const holdRes = await request(app.getHttpServer())
      .post('/api/v1/retention/legal-holds')
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({
        title: 'Annual Audit Hold',
        reason: 'Preserve all records during institutional accreditation audit',
        scopeType: 'INSTITUTION',
      })
      .expect(201);
    const holdId = holdRes.body.data.id as string;

    const dryBlocked = await request(app.getHttpServer())
      .post('/api/v1/retention/run-dry-check')
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    expect(dryBlocked.body.data.blockedByInstitutionHold).toBe(true);
    expect(dryBlocked.body.data.summaryByCategory[0].blockedByLegalHold).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/v1/retention/legal-holds/${holdId}/release`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({ releaseReason: 'Accreditation inspection concluded cleanly' })
      .expect(200);

    const dryReleased = await request(app.getHttpServer())
      .post('/api/v1/retention/run-dry-check')
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    expect(dryReleased.body.data.blockedByInstitutionHold).toBe(false);
    expect(dryReleased.body.data.summaryByCategory[0].blockedByLegalHold).toBe(false);
  });
});
