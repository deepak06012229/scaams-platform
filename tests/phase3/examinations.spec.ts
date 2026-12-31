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

describe('Phase 3 Module 5 — ExaminationsModule (/api/v1/exam-cycles & /assessment-components)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let termId: string;
  let offId: string;
  let activeStuId: string;
  let detainedStuId: string;

  let principalJwt: string;
  let hodJwt: string;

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

    const pwd = 'Exam#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    const deptId = generateUuidV7();
    const yearId = generateUuidV7();
    termId = generateUuidV7();
    const semId = generateUuidV7();
    const classId = generateUuidV7();
    const divId = generateUuidV7();
    const subjId = generateUuidV7();
    offId = generateUuidV7();

    const uPrin = generateUuidV7();
    const uHod = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const mPrin = generateUuidV7();
    const mHod = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const stHod = generateUuidV7();
    activeStuId = generateUuidV7();
    detainedStuId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instId, code: `EXM_${tag}`, name: 'Exams Tech', subdomain: `exm-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: uPrin, email: `eprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'Exm', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uHod, email: `ehod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Exm', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `es1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Active', lastName: 'Stu', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `es2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Detained', lastName: 'Stu', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mPrin, institutionId: instId, userId: uPrin, status: 'ACTIVE' },
          { id: mHod, institutionId: instId, userId: uHod, status: 'ACTIVE' },
          { id: mS1, institutionId: instId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instId, userId: uS2, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: mPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS2, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.staffProfile.create({ data: { id: stHod, institutionId: instId, membershipId: mHod, employeeCode: `EXH_${tag}`, designation: 'HOD' } });
      await tx.department.create({ data: { id: deptId, institutionId: instId, code: 'CSE', name: 'CSE', hodStaffId: stHod } });
      await tx.staffProfile.update({ where: { id: stHod }, data: { departmentId: deptId } });
      await tx.studentProfile.createMany({
        data: [
          { id: activeStuId, institutionId: instId, membershipId: mS1, homeDepartmentId: deptId, admissionNumber: `EX1_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
          { id: detainedStuId, institutionId: instId, membershipId: mS2, homeDepartmentId: deptId, admissionNumber: `EX2_${tag}`, admissionYear: 2026, academicStatus: 'DETAINED' },
        ],
      });
      await tx.academicYear.create({ data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true } });
      await tx.academicTerm.create({ data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-15'), status: 'ACTIVE', isCurrent: true } });
      await tx.curriculumSemester.create({ data: { id: semId, institutionId: instId, semesterNumber: 1, code: 'SEM1', name: 'Sem 1', yearLevel: 1 } });
      await tx.academicClass.create({ data: { id: classId, institutionId: instId, departmentId: deptId, code: 'FY', name: 'FY', yearLevel: 1 } });
      await tx.division.create({ data: { id: divId, institutionId: instId, academicYearId: yearId, classId, name: 'A' } });
      await tx.studentEnrollment.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: activeStuId, divisionId: divId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: detainedStuId, divisionId: divId, rollNumber: '02', enrollmentStatus: 'ACTIVE' },
        ],
      });
      await tx.subject.create({ data: { id: subjId, institutionId: instId, departmentId: deptId, defaultCurriculumSemesterId: semId, code: 'CS101', name: 'CN', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 } });
      await tx.subjectOffering.create({ data: { id: offId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classId, divisionId: divId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 } });
    });

    principalJwt = await loginMobile(`eprin.${tag}@a.test`, pwd);
    hodJwt = await loginMobile(`ehod.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('manages exam cycle lifecycle transitions, student exam eligibility roster, and weightPercentage <= 100% assessment components', async () => {
    // 1. Only Principal can create exam cycle
    await request(app.getHttpServer())
      .post('/api/v1/exam-cycles')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({ academicTermId: termId, code: 'END_ODD', name: 'End Sem', examType: 'END_SEMESTER' })
      .expect(403);

    const cycRes = await request(app.getHttpServer())
      .post('/api/v1/exam-cycles')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        academicTermId: termId,
        code: 'end_odd_26',
        name: 'End Semester Odd 2026',
        examType: 'END_SEMESTER',
        submissionOpensAt: '2026-11-20T00:00:00.000Z',
        submissionClosesAt: '2026-12-10T23:59:59.000Z',
      })
      .expect(201);
    const cycId = cycRes.body.data.id as string;
    expect(cycRes.body.data.status).toBe('DRAFT');

    // Invalid direct transition DRAFT -> PUBLISHED rejected -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/exam-cycles/${cycId}/status`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ status: 'PUBLISHED' })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/exam-cycles/${cycId}/status`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ status: 'OPEN_FOR_SUBMISSION' })
      .expect(200);

    // 2. Eligibility check flags ACTIVE vs DETAINED student cleanly
    const eligRes = await request(app.getHttpServer())
      .get(`/api/v1/exam-cycles/${cycId}/eligibility?subjectOfferingId=${offId}`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(200);
    const activeCand = eligRes.body.data.candidates.find((c: { studentProfileId: string }) => c.studentProfileId === activeStuId);
    const detainedCand = eligRes.body.data.candidates.find((c: { studentProfileId: string }) => c.studentProfileId === detainedStuId);
    expect(activeCand.eligible).toBe(true);
    expect(detainedCand.eligible).toBe(false);

    // 3. Assessment components enforce weightPercentage <= 100%
    const c1 = await request(app.getHttpServer())
      .post('/api/v1/assessment-components')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        subjectOfferingId: offId,
        componentType: 'INTERNAL',
        code: 'IA',
        name: 'Internal Assessment',
        maxMarks: 40,
        minPassingMarks: 16,
        weightPercentage: 40,
        isMandatoryToPass: true,
        displayOrder: 1,
      })
      .expect(201);

    const overWeight = await request(app.getHttpServer())
      .post('/api/v1/assessment-components')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        subjectOfferingId: offId,
        componentType: 'EXTERNAL',
        code: 'ESE',
        name: 'End Sem',
        maxMarks: 60,
        minPassingMarks: 24,
        weightPercentage: 70, // 40 + 70 = 110 > 100!
        isMandatoryToPass: true,
        displayOrder: 2,
      })
      .expect(422);
    expect(overWeight.body.error.code).toBe('WEIGHT_SUM_EXCEEDS_100');

    await request(app.getHttpServer())
      .post('/api/v1/assessment-components')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        subjectOfferingId: offId,
        componentType: 'EXTERNAL',
        code: 'ESE',
        name: 'End Sem',
        maxMarks: 60,
        minPassingMarks: 24,
        weightPercentage: 60,
        isMandatoryToPass: true,
        displayOrder: 2,
      })
      .expect(201);

    // Delete unused component works -> 200
    await request(app.getHttpServer())
      .delete(`/api/v1/assessment-components/${c1.body.data.id}`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(200);
  });
});
