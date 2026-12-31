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

describe('Phase 2 Module 5 — CurriculumModule (/api/v1/curriculum)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptCseId: string;
  let deptEceId: string;
  let subjectCseId: string;
  let subjectEceId: string;
  let offeringCseId: string;

  let principalJwt: string;
  let hodCseJwt: string;
  let t1Jwt: string;
  let t2Jwt: string;
  let studentJwt: string;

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

    const pwd = 'Curr#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptCseId = generateUuidV7();
    deptEceId = generateUuidV7();
    const yearId = generateUuidV7();
    const termId = generateUuidV7();
    const baseSemId = generateUuidV7();
    const classCseId = generateUuidV7();
    const divAId = generateUuidV7();
    subjectCseId = generateUuidV7();
    subjectEceId = generateUuidV7();
    offeringCseId = generateUuidV7();

    const userPrin = generateUuidV7();
    const userHod = generateUuidV7();
    const userT1 = generateUuidV7();
    const userT2 = generateUuidV7();
    const userStu = generateUuidV7();
    const memPrin = generateUuidV7();
    const memHod = generateUuidV7();
    const memT1 = generateUuidV7();
    const memT2 = generateUuidV7();
    const memStu = generateUuidV7();
    const staffHodId = generateUuidV7();
    const staffT1Id = generateUuidV7();
    const staffT2Id = generateUuidV7();
    const stuId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: {
          id: instId,
          code: `CUR_${tag}`,
          name: 'Curriculum College',
          subdomain: `cur-${tag}`.replace(/_/g, '-'),
        },
      });
      await tx.user.createMany({
        data: [
          { id: userPrin, email: `cprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userHod, email: `chod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Cse', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT1, email: `ct1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T', lastName: '1', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT2, email: `ct2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T', lastName: '2', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userStu, email: `cstu.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memPrin, institutionId: instId, userId: userPrin, status: 'ACTIVE' },
          { id: memHod, institutionId: instId, userId: userHod, status: 'ACTIVE' },
          { id: memT1, institutionId: instId, userId: userT1, status: 'ACTIVE' },
          { id: memT2, institutionId: instId, userId: userT2, status: 'ACTIVE' },
          { id: memStu, institutionId: instId, userId: userStu, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: memPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memT2, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memStu, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.staffProfile.createMany({
        data: [
          { id: staffHodId, institutionId: instId, membershipId: memHod, employeeCode: `CHOD_${tag}`, designation: 'HOD' },
          { id: staffT1Id, institutionId: instId, membershipId: memT1, employeeCode: `CT1_${tag}`, designation: 'Lecturer' },
          { id: staffT2Id, institutionId: instId, membershipId: memT2, employeeCode: `CT2_${tag}`, designation: 'Lecturer' },
        ],
      });
      await tx.department.createMany({
        data: [
          { id: deptCseId, institutionId: instId, code: 'CSE', name: 'Computer Science', hodStaffId: staffHodId },
          { id: deptEceId, institutionId: instId, code: 'ECE', name: 'Electronics', hodStaffId: null },
        ],
      });
      await tx.staffProfile.updateMany({
        where: { id: { in: [staffHodId, staffT1Id, staffT2Id] } },
        data: { departmentId: deptCseId },
      });
      await tx.studentProfile.create({
        data: { id: stuId, institutionId: instId, membershipId: memStu, homeDepartmentId: deptCseId, admissionNumber: `CSTU_${tag}`, admissionYear: 2026 },
      });
      await tx.academicYear.create({
        data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.academicTerm.create({
        data: { id: termId, institutionId: instId, academicYearId: yearId, termNumber: 1, termType: 'ODD', name: 'Odd Term', startDate: new Date('2026-07-01'), endDate: new Date('2026-12-20'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.curriculumSemester.create({
        data: { id: baseSemId, institutionId: instId, semesterNumber: 1, code: 'SEM1', name: 'Semester 1', yearLevel: 1 },
      });
      await tx.academicClass.create({
        data: { id: classCseId, institutionId: instId, departmentId: deptCseId, code: 'FY-CSE', name: 'First Year CSE', yearLevel: 1 },
      });
      await tx.division.create({
        data: { id: divAId, institutionId: instId, academicYearId: yearId, classId: classCseId, name: 'A', maxCapacity: 60 },
      });
      await tx.studentEnrollment.create({
        data: {
          id: generateUuidV7(),
          institutionId: instId,
          academicYearId: yearId,
          academicTermId: termId,
          curriculumSemesterId: baseSemId,
          studentProfileId: stuId,
          divisionId: divAId,
          rollNumber: '01',
          enrollmentStatus: 'ACTIVE',
        },
      });
      await tx.subject.createMany({
        data: [
          { id: subjectCseId, institutionId: instId, departmentId: deptCseId, defaultCurriculumSemesterId: baseSemId, code: 'CS101', name: 'Programming', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 },
          { id: subjectEceId, institutionId: instId, departmentId: deptEceId, defaultCurriculumSemesterId: baseSemId, code: 'EC101', name: 'Circuits', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 },
        ],
      });
      await tx.subjectOffering.create({
        data: {
          id: offeringCseId,
          institutionId: instId,
          academicYearId: yearId,
          academicTermId: termId,
          curriculumSemesterId: baseSemId,
          academicClassId: classCseId,
          divisionId: divAId,
          subjectId: subjectCseId,
          offeringScope: 'DIVISION',
          maxMarks: 100,
          passingMarks: 40,
        },
      });
      await tx.subjectTeacher.create({
        data: { id: generateUuidV7(), institutionId: instId, subjectOfferingId: offeringCseId, staffProfileId: staffT1Id, isPrimary: true, isActive: true },
      });
    });

    principalJwt = await loginMobile(`cprin.${tag}@a.test`, pwd);
    hodCseJwt = await loginMobile(`chod.${tag}@a.test`, pwd);
    t1Jwt = await loginMobile(`ct1.${tag}@a.test`, pwd);
    t2Jwt = await loginMobile(`ct2.${tag}@a.test`, pwd);
    studentJwt = await loginMobile(`cstu.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('manages curriculum semesters, subject syllabus units/topics, weightage rules, and scoped syllabus progress', async () => {
    // 1. Only Principal can manage CurriculumSemesters
    await request(app.getHttpServer())
      .post('/api/v1/curriculum/semesters')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ semesterNumber: 3, code: 'SEM3', name: 'Semester 3', yearLevel: 2 })
      .expect(403);

    const semRes = await request(app.getHttpServer())
      .post('/api/v1/curriculum/semesters')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ semesterNumber: 3, code: 'sem3', name: 'Semester 3', yearLevel: 2 })
      .expect(201);
    const sem3Id = semRes.body.data.id as string;
    expect(semRes.body.data.code).toBe('SEM3');

    await request(app.getHttpServer())
      .patch(`/api/v1/curriculum/semesters/${sem3Id}`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ name: 'Third Semester', isActive: false })
      .expect(200);

    // 2. HOD creates units/topics for own dept subject, blocked for ECE subject
    await request(app.getHttpServer())
      .post(`/api/v1/curriculum/subjects/${subjectEceId}/units`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ unitNumber: 1, title: 'Kirchhoff Laws', plannedHours: 8, weightagePct: 50 })
      .expect(403);

    const u1Res = await request(app.getHttpServer())
      .post(`/api/v1/curriculum/subjects/${subjectCseId}/units`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ unitNumber: 1, title: 'Loops & Recursion', plannedHours: 10, weightagePct: 60 })
      .expect(201);
    const u1Id = u1Res.body.data.id as string;

    // Weightage > 100% check
    await request(app.getHttpServer())
      .post(`/api/v1/curriculum/subjects/${subjectCseId}/units`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ unitNumber: 2, title: 'Pointers', plannedHours: 10, weightagePct: 50 })
      .expect(422);

    // Duplicate unitNumber -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/curriculum/subjects/${subjectCseId}/units`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ unitNumber: 1, title: 'Duplicate Unit', plannedHours: 4 })
      .expect(409);

    const t1Res = await request(app.getHttpServer())
      .post(`/api/v1/curriculum/units/${u1Id}/topics`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ topicNumber: 1, title: 'For/While Loops', plannedHours: 3 })
      .expect(201);
    const topic1Id = t1Res.body.data.id as string;

    const t2Res = await request(app.getHttpServer())
      .post(`/api/v1/curriculum/units/${u1Id}/topics`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ topicNumber: 2, title: 'Recursive Functions', plannedHours: 4 })
      .expect(201);
    const topic2Id = t2Res.body.data.id as string;

    // Create a topic in ECE subject to verify cross-subject trigger/service guard
    const eceUnitRes = await request(app.getHttpServer())
      .post(`/api/v1/curriculum/subjects/${subjectEceId}/units`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ unitNumber: 1, title: 'Circuit Basics', plannedHours: 6 })
      .expect(201);
    const eceTopicRes = await request(app.getHttpServer())
      .post(`/api/v1/curriculum/units/${eceUnitRes.body.data.id}/topics`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ topicNumber: 1, title: 'Ohms Law', plannedHours: 2 })
      .expect(201);

    // 3. Assigned teacher updates progress; unassigned teacher & student blocked
    await request(app.getHttpServer())
      .patch(`/api/v1/curriculum/offerings/${offeringCseId}/topics/${topic1Id}/progress`)
      .set('Authorization', `Bearer ${t2Jwt}`)
      .send({ status: 'COMPLETED', actualHours: 3 })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/curriculum/offerings/${offeringCseId}/topics/${topic1Id}/progress`)
      .set('Authorization', `Bearer ${studentJwt}`)
      .send({ status: 'COMPLETED', actualHours: 3 })
      .expect(403);

    // Cross-subject topic blocked -> 422
    await request(app.getHttpServer())
      .patch(`/api/v1/curriculum/offerings/${offeringCseId}/topics/${eceTopicRes.body.data.id}/progress`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({ status: 'COMPLETED', actualHours: 2 })
      .expect(422);

    const prog1 = await request(app.getHttpServer())
      .patch(`/api/v1/curriculum/offerings/${offeringCseId}/topics/${topic1Id}/progress`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({ status: 'COMPLETED', actualHours: 3, remarks: 'Done in week 1' })
      .expect(200);
    expect(prog1.body.data.status).toBe('COMPLETED');
    expect(prog1.body.data.completedAt).toBeTruthy();

    // Update topic 2 to IN_PROGRESS
    await request(app.getHttpServer())
      .patch(`/api/v1/curriculum/offerings/${offeringCseId}/topics/${topic2Id}/progress`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({ status: 'IN_PROGRESS', actualHours: 1.5 })
      .expect(200);

    // Enrolled student & assigned teacher can inspect progress (50% = 1/2 completed); unassigned T2 gets 403
    await request(app.getHttpServer())
      .get(`/api/v1/curriculum/offerings/${offeringCseId}/progress`)
      .set('Authorization', `Bearer ${t2Jwt}`)
      .expect(403);

    const tracker = await request(app.getHttpServer())
      .get(`/api/v1/curriculum/offerings/${offeringCseId}/progress`)
      .set('Authorization', `Bearer ${studentJwt}`)
      .expect(200);
    expect(tracker.body.data.completionPercentage).toBe(50);
    expect(tracker.body.data.summary.totalTopics).toBe(2);
    expect(tracker.body.data.summary.completedTopics).toBe(1);
    expect(tracker.body.data.summary.inProgressTopics).toBe(1);
    expect(tracker.body.data.summary.totalActualHours).toBe(4.5);
  });
});
