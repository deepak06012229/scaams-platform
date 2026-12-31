import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  BulkImportService,
  OutboxDispatcherService,
  PrismaService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 2 Module 7 — StudentsModule & StaffModule (/api/v1/students, /api/v1/staff)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptCseId: string;
  let deptEceId: string;
  let yearId: string;
  let termId: string;
  let semId: string;
  let divAId: string;
  let divEceId: string;
  let staffHodId: string;
  let staffT1Id: string;
  let stuDivAId: string;
  let stuEceId: string;

  let principalJwt: string;
  let hodCseJwt: string;
  let t1Jwt: string;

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

    const pwd = 'People#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptCseId = generateUuidV7();
    deptEceId = generateUuidV7();
    yearId = generateUuidV7();
    termId = generateUuidV7();
    semId = generateUuidV7();
    const classCseId = generateUuidV7();
    const classEceId = generateUuidV7();
    divAId = generateUuidV7();
    divEceId = generateUuidV7();
    const subjId = generateUuidV7();
    const offAId = generateUuidV7();

    const userPrin = generateUuidV7();
    const userHod = generateUuidV7();
    const userT1 = generateUuidV7();
    const userStuA = generateUuidV7();
    const userStuEce = generateUuidV7();

    const memPrin = generateUuidV7();
    const memHod = generateUuidV7();
    const memT1 = generateUuidV7();
    const memStuA = generateUuidV7();
    const memStuEce = generateUuidV7();

    staffHodId = generateUuidV7();
    staffT1Id = generateUuidV7();
    stuDivAId = generateUuidV7();
    stuEceId = generateUuidV7();
    const planId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: {
          id: instId,
          code: `PPL_${tag}`,
          name: 'People Institute',
          subdomain: `ppl-${tag}`.replace(/_/g, '-'),
        },
      });
      await tx.subscriptionPlan.create({
        data: {
          id: planId,
          code: `STARTER_${tag}`,
          name: 'Starter Test Plan',
          tier: 'STARTER',
          maxStudents: 5,
          maxStaff: 10,
        },
      });
      await tx.institutionSubscription.create({
        data: {
          id: generateUuidV7(),
          institutionId: instId,
          planId,
          status: 'ACTIVE',
        },
      });
      await tx.user.createMany({
        data: [
          { id: userPrin, email: `pprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'Ppl', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userHod, email: `phod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Cse', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT1, email: `pt1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Teacher', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userStuA, email: `ps1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'DivA', lastName: 'Student', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userStuEce, email: `ps2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Ece', lastName: 'Student', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memPrin, institutionId: instId, userId: userPrin, status: 'ACTIVE' },
          { id: memHod, institutionId: instId, userId: userHod, status: 'ACTIVE' },
          { id: memT1, institutionId: instId, userId: userT1, status: 'ACTIVE' },
          { id: memStuA, institutionId: instId, userId: userStuA, status: 'ACTIVE' },
          { id: memStuEce, institutionId: instId, userId: userStuEce, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: memPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memStuA, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memStuEce, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.staffProfile.createMany({
        data: [
          { id: staffHodId, institutionId: instId, membershipId: memHod, employeeCode: `PHOD_${tag}`, designation: 'HOD CSE' },
          { id: staffT1Id, institutionId: instId, membershipId: memT1, employeeCode: `PT1_${tag}`, designation: 'Assistant Professor' },
        ],
      });
      await tx.department.createMany({
        data: [
          { id: deptCseId, institutionId: instId, code: 'CSE', name: 'Computer Science', hodStaffId: staffHodId },
          { id: deptEceId, institutionId: instId, code: 'ECE', name: 'Electronics' },
        ],
      });
      await tx.staffProfile.updateMany({
        where: { id: { in: [staffHodId, staffT1Id] } },
        data: { departmentId: deptCseId },
      });
      await tx.studentProfile.createMany({
        data: [
          { id: stuDivAId, institutionId: instId, membershipId: memStuA, homeDepartmentId: deptCseId, admissionNumber: `PA1_${tag}`, admissionYear: 2026 },
          { id: stuEceId, institutionId: instId, membershipId: memStuEce, homeDepartmentId: deptEceId, admissionNumber: `PE1_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.academicYear.create({
        data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.academicTerm.create({
        data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd 2026', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-20'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.curriculumSemester.create({
        data: { id: semId, institutionId: instId, semesterNumber: 1, code: 'SEM1', name: 'Semester 1', yearLevel: 1 },
      });
      await tx.academicClass.createMany({
        data: [
          { id: classCseId, institutionId: instId, departmentId: deptCseId, code: 'FY-CSE', name: 'FY CSE', yearLevel: 1 },
          { id: classEceId, institutionId: instId, departmentId: deptEceId, code: 'FY-ECE', name: 'FY ECE', yearLevel: 1 },
        ],
      });
      await tx.division.createMany({
        data: [
          { id: divAId, institutionId: instId, academicYearId: yearId, classId: classCseId, name: 'A' },
          { id: divEceId, institutionId: instId, academicYearId: yearId, classId: classEceId, name: 'A' },
        ],
      });
      await tx.studentEnrollment.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stuDivAId, divisionId: divAId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stuEceId, divisionId: divEceId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
        ],
      });
      await tx.subject.create({
        data: { id: subjId, institutionId: instId, departmentId: deptCseId, defaultCurriculumSemesterId: semId, code: 'CS101', name: 'Intro CSE', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 },
      });
      await tx.subjectOffering.create({
        data: { id: offAId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classCseId, divisionId: divAId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 },
      });
      // Teacher T1 only teaches DivA CSE!
      await tx.subjectTeacher.create({
        data: { id: generateUuidV7(), institutionId: instId, subjectOfferingId: offAId, staffProfileId: staffT1Id, isPrimary: true, isActive: true },
      });
    });

    principalJwt = await loginMobile(`pprin.${tag}@a.test`, pwd);
    hodCseJwt = await loginMobile(`phod.${tag}@a.test`, pwd);
    t1Jwt = await loginMobile(`pt1.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces strict student visibility scoping, CRUD, staff active-HOD protection, subscription quota, and end-to-end CSV import', async () => {
    // 1. Teacher sees ONLY DivA student, blocked from ECE student detail (403)
    const tList = await request(app.getHttpServer())
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(200);
    expect(tList.body.data.map((s: { id: string }) => s.id)).toEqual([stuDivAId]);

    await request(app.getHttpServer())
      .get(`/api/v1/students/${stuEceId}`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(403);

    // 2. HOD creates a CSE student with initialEnrollment -> 201, blocked on ECE -> 403
    await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        email: `unauth.${tag}@a.test`,
        firstName: 'Unauth',
        lastName: 'Ece',
        homeDepartmentId: deptEceId,
        admissionNumber: `BAD_${tag}`,
        admissionYear: 2026,
      })
      .expect(403);

    const sCreate = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        email: `newstu.${tag}@a.test`,
        firstName: 'Meera',
        lastName: 'Joshi',
        homeDepartmentId: deptCseId,
        admissionNumber: `PA2_${tag}`,
        admissionYear: 2026,
        initialEnrollment: {
          academicYearId: yearId,
          academicTermId: termId,
          curriculumSemesterId: semId,
          divisionId: divAId,
          rollNumber: '02',
        },
      })
      .expect(201);
    const createdStudentId = sCreate.body.data.id as string;

    // Teacher immediately sees the newly enrolled DivA student too!
    const tList2 = await request(app.getHttpServer())
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(200);
    expect(tList2.body.data).toHaveLength(2);

    // Principal changes status to GRADUATED -> 200; HOD cannot -> 403
    await request(app.getHttpServer())
      .patch(`/api/v1/students/${createdStudentId}/status`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ academicStatus: 'GRADUATED', reason: 'Attempt by HOD' })
      .expect(403);

    const statusRes = await request(app.getHttpServer())
      .patch(`/api/v1/students/${createdStudentId}/status`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ academicStatus: 'GRADUATED', reason: 'Completed final term' })
      .expect(200);
    expect(statusRes.body.data.academicStatus).toBe('GRADUATED');
    expect(statusRes.body.data.graduatedAt).toBeTruthy();

    // 3. Staff CRUD & Active HOD status protection (RESIGNED blocked 409, ON_LEAVE warns 200)
    await request(app.getHttpServer())
      .get(`/api/v1/staff/${staffHodId}`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/staff/${staffHodId}/status`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ employmentStatus: 'RESIGNED', reason: 'Attempting direct resign' })
      .expect(409);

    const leaveRes = await request(app.getHttpServer())
      .patch(`/api/v1/staff/${staffHodId}/status`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ employmentStatus: 'ON_LEAVE', reason: 'Approved medical sabbatical' })
      .expect(200);
    expect(leaveRes.body.data.warnings.length).toBeGreaterThan(0);

    // 4. Student CSV import: validate (2 valid, 1 duplicate row; quota maxStudents=5 currently has 3 students -> fits!)
    const csvContent = [
      'email,first_name,last_name,admission_number,department_code,admission_year',
      `csv1.${tag}@a.test,Rohan,Kulkarni,CSV1_${tag},CSE,2026`,
      `csv2.${tag}@a.test,Sneha,Desai,CSV2_${tag},ECE,2026`,
      `dup.${tag}@a.test,Dup,Row,PA1_${tag},CSE,2026`,
    ].join('\n');

    const valRes = await request(app.getHttpServer())
      .post('/api/v1/students/import/validate')
      .set('Authorization', `Bearer ${principalJwt}`)
      .attach('file', Buffer.from(csvContent, 'utf8'), 'students.csv')
      .field('academicTermId', termId)
      .expect(200);
    expect(valRes.body.data.totalRows).toBe(3);
    expect(valRes.body.data.validRows).toBe(2);
    expect(valRes.body.data.errorRows).toBe(1);
    const jobId = valRes.body.data.jobId as string;

    const comRes = await request(app.getHttpServer())
      .post('/api/v1/students/import/commit')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ validationJobId: jobId, sendWelcomeEmails: false })
      .expect(202);
    expect(comRes.body.data.status).toBe('QUEUED');

    // Double commit fails -> 409
    await request(app.getHttpServer())
      .post('/api/v1/students/import/commit')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ validationJobId: jobId })
      .expect(409);

    // Dispatch Outbox event to BullMQ & execute bulk import job cleanly
    const outbox = app.get(OutboxDispatcherService);
    await outbox.dispatchPendingBatch();
    const bulkSvc = app.get(BulkImportService);
    await bulkSvc.executeStudentImportJob(jobId);

    const pollRes = await request(app.getHttpServer())
      .get(`/api/v1/students/import/${jobId}`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .expect(200);
    expect(pollRes.body.data.status).toBe('PARTIAL_SUCCESS');
    expect(pollRes.body.data.successCount).toBe(2);
    expect(pollRes.body.data.errorCount).toBe(1);
    expect(pollRes.body.data.errorReportFileId).toBeTruthy();
    expect(pollRes.body.data.errorReportDownloadUrl).toContain('http');

    // Now we have 5 students (maxStudents = 5)! Adding a 6th hits CAPACITY_EXCEEDED -> 422!
    const quotaFail = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        email: `overcap.${tag}@a.test`,
        firstName: 'Over',
        lastName: 'Quota',
        homeDepartmentId: deptCseId,
        admissionNumber: `OVER_${tag}`,
        admissionYear: 2026,
      })
      .expect(422);
    expect(quotaFail.body.error.code).toBe('CAPACITY_EXCEEDED');

    // 5. Staff CSV import dry-run + real enqueue
    const staffCsv = [
      'email,first_name,last_name,employee_code,designation,department_code,initial_role',
      `ncstaff.${tag}@a.test,Kiran,Rao,EMP_CSV_${tag},Lecturer,CSE,TEACHER`,
    ].join('\n');

    const sDry = await request(app.getHttpServer())
      .post('/api/v1/staff/import')
      .set('Authorization', `Bearer ${principalJwt}`)
      .attach('file', Buffer.from(staffCsv, 'utf8'), 'staff.csv')
      .field('dryRun', 'true')
      .expect(200);
    expect(sDry.body.data.validRows).toBe(1);

    const sCommit = await request(app.getHttpServer())
      .post('/api/v1/staff/import')
      .set('Authorization', `Bearer ${principalJwt}`)
      .attach('file', Buffer.from(staffCsv, 'utf8'), 'staff.csv')
      .field('dryRun', 'false')
      .expect(202);
    const staffJobId = sCommit.body.data.asyncJobId as string;
    await bulkSvc.executeStaffImportJob(staffJobId);

    const staffJob = await prisma.asyncJobRecord.findUnique({
      where: { id: staffJobId },
    });
    expect(staffJob?.status).toBe('COMPLETED');
    expect(staffJob?.errorCount).toBe(0);

    const importedStaff = await prisma.staffProfile.findFirst({
      where: { institutionId: instId, employeeCode: `EMP_CSV_${tag}`.toUpperCase() },
    });
    expect(importedStaff?.designation).toBe('Lecturer');
  });
});
