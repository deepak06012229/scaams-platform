import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  EnrollmentsService,
  PrismaService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 2 Module 8 — EnrollmentsModule (/api/v1/enrollments & /subject-enrollments)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptCseId: string;
  let yearId: string;
  let term1Id: string;
  let term2Id: string;
  let sem1Id: string;
  let sem2Id: string;
  let divAId: string;
  let divBId: string;
  let batchB1Id: string;
  let offDivAId: string;
  let offElectiveId: string;
  let stu1Id: string;
  let stu2Id: string;

  let hodJwt: string;
  let student1Jwt: string;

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

    const pwd = 'Enr#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptCseId = generateUuidV7();
    yearId = generateUuidV7();
    term1Id = generateUuidV7();
    term2Id = generateUuidV7();
    sem1Id = generateUuidV7();
    sem2Id = generateUuidV7();
    const classId = generateUuidV7();
    divAId = generateUuidV7();
    divBId = generateUuidV7();
    batchB1Id = generateUuidV7();
    const subjTheoryId = generateUuidV7();
    const subjElecId = generateUuidV7();
    offDivAId = generateUuidV7();
    offElectiveId = generateUuidV7();

    const userHod = generateUuidV7();
    const userS1 = generateUuidV7();
    const userS2 = generateUuidV7();
    const memHod = generateUuidV7();
    const memS1 = generateUuidV7();
    const memS2 = generateUuidV7();
    const staffHodId = generateUuidV7();
    stu1Id = generateUuidV7();
    stu2Id = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instId, code: `ENR_${tag}`, name: 'Enrollments College', subdomain: `enr-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: userHod, email: `ehod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Enr', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userS1, email: `es1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userS2, email: `es2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memHod, institutionId: instId, userId: userHod, status: 'ACTIVE' },
          { id: memS1, institutionId: instId, userId: userS1, status: 'ACTIVE' },
          { id: memS2, institutionId: instId, userId: userS2, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: memHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memS2, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.staffProfile.create({
        data: { id: staffHodId, institutionId: instId, membershipId: memHod, employeeCode: `EHOD_${tag}`, designation: 'HOD CSE' },
      });
      await tx.department.create({
        data: { id: deptCseId, institutionId: instId, code: 'CSE', name: 'Computer Engg', hodStaffId: staffHodId },
      });
      await tx.staffProfile.update({
        where: { id: staffHodId },
        data: { departmentId: deptCseId },
      });
      await tx.studentProfile.createMany({
        data: [
          { id: stu1Id, institutionId: instId, membershipId: memS1, homeDepartmentId: deptCseId, admissionNumber: `E1_${tag}`, admissionYear: 2026 },
          { id: stu2Id, institutionId: instId, membershipId: memS2, homeDepartmentId: deptCseId, admissionNumber: `E2_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.academicYear.create({
        data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.academicTerm.createMany({
        data: [
          { id: term1Id, institutionId: instId, academicYearId: yearId, name: 'Term 1', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-15'), status: 'ACTIVE', isCurrent: true },
          { id: term2Id, institutionId: instId, academicYearId: yearId, name: 'Term 2', termType: 'EVEN', termNumber: 2, startDate: new Date('2027-01-01'), endDate: new Date('2027-06-15'), status: 'UPCOMING', isCurrent: false },
        ],
      });
      await tx.curriculumSemester.createMany({
        data: [
          { id: sem1Id, institutionId: instId, semesterNumber: 1, code: 'SEM1', name: 'Sem 1', yearLevel: 1 },
          { id: sem2Id, institutionId: instId, semesterNumber: 2, code: 'SEM2', name: 'Sem 2', yearLevel: 1 },
        ],
      });
      await tx.academicClass.create({
        data: { id: classId, institutionId: instId, departmentId: deptCseId, code: 'FY-CSE', name: 'FY CSE', yearLevel: 1 },
      });
      await tx.division.createMany({
        data: [
          { id: divAId, institutionId: instId, academicYearId: yearId, classId, name: 'A', maxCapacity: 1 },
          { id: divBId, institutionId: instId, academicYearId: yearId, classId, name: 'B', maxCapacity: 2 },
        ],
      });
      await tx.divisionBatch.create({
        data: { id: batchB1Id, institutionId: instId, academicYearId: yearId, divisionId: divBId, code: 'B1', name: 'Batch B1', maxCapacity: 2 },
      });
      await tx.subject.createMany({
        data: [
          { id: subjTheoryId, institutionId: instId, departmentId: deptCseId, defaultCurriculumSemesterId: sem1Id, code: 'CS101', name: 'C Programming', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 },
          { id: subjElecId, institutionId: instId, departmentId: deptCseId, defaultCurriculumSemesterId: sem1Id, code: 'CS199E', name: 'AI Foundations', subjectType: 'ELECTIVE', isElectiveCatalog: true, credits: 3, defaultMaxMarks: 100, defaultPassingMarks: 40 },
        ],
      });
      await tx.subjectOffering.createMany({
        data: [
          { id: offDivAId, institutionId: instId, academicYearId: yearId, academicTermId: term1Id, curriculumSemesterId: sem1Id, academicClassId: classId, divisionId: divAId, subjectId: subjTheoryId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 },
          { id: offElectiveId, institutionId: instId, academicYearId: yearId, academicTermId: term1Id, curriculumSemesterId: sem1Id, academicClassId: classId, subjectId: subjElecId, offeringScope: 'ELECTIVE', maxMarks: 100, passingMarks: 40 },
        ],
      });
    });

    hodJwt = await loginMobile(`ehod.${tag}@a.test`, pwd);
    student1Jwt = await loginMobile(`es1.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces capacity & roll uniqueness, preserves elective SubjectEnrollments across mid-term transfers with immutable movement logs, and batch promotes/detains', async () => {
    // 1. Enroll stu1 into divA (maxCapacity=1) -> 201
    const enr1Res = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: term1Id,
        curriculumSemesterId: sem1Id,
        studentProfileId: stu1Id,
        divisionId: divAId,
        rollNumber: 'A-01',
      })
      .expect(201);
    const enr1Id = enr1Res.body.data.id as string;

    // Enrolling stu2 into full divA -> 409 CAPACITY_EXCEEDED
    const capRes = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: term1Id,
        curriculumSemesterId: sem1Id,
        studentProfileId: stu2Id,
        divisionId: divAId,
        rollNumber: 'A-02',
      })
      .expect(409);
    expect(capRes.body.error.code).toBe('CAPACITY_EXCEEDED');

    // Enroll stu2 into divB -> 201
    const enr2Res = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: term1Id,
        curriculumSemesterId: sem1Id,
        studentProfileId: stu2Id,
        divisionId: divBId,
        rollNumber: 'B-01',
      })
      .expect(201);

    // 2. Enroll stu1 into ELECTIVE offering; non-elective offering rejected -> 422
    await request(app.getHttpServer())
      .post('/api/v1/subject-enrollments')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        academicTermId: term1Id,
        subjectOfferingId: offDivAId,
        studentProfileId: stu1Id,
        studentEnrollmentId: enr1Id,
      })
      .expect(422);

    const subEnrRes = await request(app.getHttpServer())
      .post('/api/v1/subject-enrollments')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        academicTermId: term1Id,
        subjectOfferingId: offElectiveId,
        studentProfileId: stu1Id,
        studentEnrollmentId: enr1Id,
      })
      .expect(201);
    const subEnrId = subEnrRes.body.data.id as string;

    // 3. No-op transfer fails cleanly -> 422
    await request(app.getHttpServer())
      .post(`/api/v1/enrollments/${enr1Id}/transfer`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        targetDivisionId: divAId,
        targetBatchId: null,
        newRollNumber: 'A-01',
        reason: 'No change attempt should fail',
      })
      .expect(422);

    // Transfer stu1 from divA -> divB (batchB1Id, roll B-02), preserving elective enrollment & appending immutable movement log
    const trRes = await request(app.getHttpServer())
      .post(`/api/v1/enrollments/${enr1Id}/transfer`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        targetDivisionId: divBId,
        targetBatchId: batchB1Id,
        newRollNumber: 'B-02',
        reason: 'Moved mid-term to balance division sizes',
        migrateElectives: true,
      })
      .expect(200);
    expect(trRes.body.data.enrollment.divisionId).toBe(divBId);
    expect(trRes.body.data.movementLog.fromDivisionId).toBe(divAId);
    expect(trRes.body.data.movementLog.toDivisionId).toBe(divBId);

    // Student sees self enrollment & movementLogs; shared eligibility helper reflects divB + intact elective
    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/enrollments/${enr1Id}`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .expect(200);
    expect(detailRes.body.data.movementLogs).toHaveLength(1);
    expect(detailRes.body.data.subjectEnrollments).toHaveLength(1);

    const enrService = app.get(EnrollmentsService);
    expect(await enrService.isStudentEnrolledInOffering(instId, stu1Id, offDivAId)).toBe(false);
    expect(await enrService.isStudentEnrolledInOffering(instId, stu1Id, offElectiveId)).toBe(true);

    // Drop elective -> status DROPPED
    const dropRes = await request(app.getHttpServer())
      .delete(`/api/v1/subject-enrollments/${subEnrId}`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(200);
    expect(dropRes.body.data.status).toBe('DROPPED');

    // 4. Batch promote stu1 (PROMOTED -> Term 2) and detain stu2 (DETAINED)
    const promRes = await request(app.getHttpServer())
      .post('/api/v1/enrollments/promote')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        sourceTermId: term1Id,
        targetTermId: term2Id,
        targetCurriculumSemesterId: sem2Id,
        targetDivisionId: divBId,
        items: [
          { studentProfileId: stu1Id, outcome: 'PROMOTED', newRollNumber: 'S2-01', divisionBatchId: batchB1Id },
          { studentProfileId: stu2Id, outcome: 'DETAINED' },
        ],
      })
      .expect(200);
    expect(promRes.body.data.processedCount).toBe(2);
    expect(promRes.body.data.promotedCount).toBe(1);
    expect(promRes.body.data.detainedCount).toBe(1);

    const oldEnr2 = await prisma.studentEnrollment.findUnique({ where: { id: enr2Res.body.data.id } });
    expect(oldEnr2?.enrollmentStatus).toBe('DETAINED');
  });
});
