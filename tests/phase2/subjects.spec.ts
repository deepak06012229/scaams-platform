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

describe('Phase 2 Module 4 — SubjectsModule (/api/v1/subjects & /subject-offerings)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instAId: string;
  let deptCseId: string;
  let deptEceId: string;
  let yearId: string;
  let termId: string;
  let semId: string;
  let classCseId: string;
  let divAId: string;
  let divBId: string;
  let batchA1Id: string;
  let staffT1Id: string;
  let staffT2Id: string;

  let hodCseJwt: string;
  let t1Jwt: string;
  let t2Jwt: string;
  let studentDivAJwt: string;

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

    const pwd = 'Subj#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instAId = generateUuidV7();
    deptCseId = generateUuidV7();
    deptEceId = generateUuidV7();
    yearId = generateUuidV7();
    termId = generateUuidV7();
    semId = generateUuidV7();
    classCseId = generateUuidV7();
    divAId = generateUuidV7();
    divBId = generateUuidV7();
    batchA1Id = generateUuidV7();

    const userHod = generateUuidV7();
    const userT1 = generateUuidV7();
    const userT2 = generateUuidV7();
    const userStu = generateUuidV7();
    const memHod = generateUuidV7();
    const memT1 = generateUuidV7();
    const memT2 = generateUuidV7();
    const memStu = generateUuidV7();
    const staffHodId = generateUuidV7();
    staffT1Id = generateUuidV7();
    staffT2Id = generateUuidV7();
    const stuProfileId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instAId, code: `SUB_${tag}`, name: 'Subjects College', subdomain: `sub-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: userHod, email: `shod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Cse', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT1, email: `st1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T', lastName: '1', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT2, email: `st2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T', lastName: '2', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userStu, email: `sstu.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memHod, institutionId: instAId, userId: userHod, status: 'ACTIVE' },
          { id: memT1, institutionId: instAId, userId: userT1, status: 'ACTIVE' },
          { id: memT2, institutionId: instAId, userId: userT2, status: 'ACTIVE' },
          { id: memStu, institutionId: instAId, userId: userStu, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: memHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memT2, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: memStu, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.staffProfile.createMany({
        data: [
          { id: staffHodId, institutionId: instAId, membershipId: memHod, employeeCode: `SH_${tag}`, designation: 'HOD' },
          { id: staffT1Id, institutionId: instAId, membershipId: memT1, employeeCode: `ST1_${tag}`, designation: 'Prof' },
          { id: staffT2Id, institutionId: instAId, membershipId: memT2, employeeCode: `ST2_${tag}`, designation: 'Prof' },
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
      await tx.academicTerm.create({
        data: { id: termId, institutionId: instAId, academicYearId: yearId, name: 'Odd 2026', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-15'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.curriculumSemester.create({
        data: { id: semId, institutionId: instAId, semesterNumber: 3, code: 'SEM3', name: 'Semester 3', yearLevel: 2 },
      });
      await tx.academicClass.create({
        data: { id: classCseId, institutionId: instAId, departmentId: deptCseId, code: 'SE-CSE', name: 'SE CSE', yearLevel: 2 },
      });
      await tx.division.createMany({
        data: [
          { id: divAId, institutionId: instAId, academicYearId: yearId, classId: classCseId, name: 'A' },
          { id: divBId, institutionId: instAId, academicYearId: yearId, classId: classCseId, name: 'B' },
        ],
      });
      await tx.divisionBatch.create({
        data: { id: batchA1Id, institutionId: instAId, academicYearId: yearId, divisionId: divAId, code: 'A1', name: 'A1 Lab' },
      });
      await tx.studentProfile.create({
        data: { id: stuProfileId, institutionId: instAId, membershipId: memStu, homeDepartmentId: deptCseId, admissionNumber: `ADM_S_${tag}`, admissionYear: 2026 },
      });
      await tx.studentEnrollment.create({
        data: {
          id: generateUuidV7(),
          institutionId: instAId,
          academicYearId: yearId,
          academicTermId: termId,
          curriculumSemesterId: semId,
          studentProfileId: stuProfileId,
          divisionId: divAId,
          divisionBatchId: batchA1Id,
          rollNumber: '01',
          enrollmentStatus: 'ACTIVE',
        },
      });
    });

    hodCseJwt = await loginMobile(`shod.${tag}@a.test`, pwd);
    t1Jwt = await loginMobile(`st1.${tag}@a.test`, pwd);
    t2Jwt = await loginMobile(`st2.${tag}@a.test`, pwd);
    studentDivAJwt = await loginMobile(`sstu.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates subjects & offerings, swaps primary SubjectTeacher cleanly, and enforces offering visibility scopes per role', async () => {
    // HOD CSE blocked from creating subject inside ECE
    await request(app.getHttpServer())
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        departmentId: deptEceId,
        code: 'EC201',
        name: 'Signals',
        subjectType: 'THEORY',
        credits: 4,
        defaultMaxMarks: 100,
        defaultPassingMarks: 40,
      })
      .expect(403);

    const subjRes = await request(app.getHttpServer())
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        departmentId: deptCseId,
        defaultCurriculumSemesterId: semId,
        code: 'cs201',
        name: 'Data Structures',
        shortName: 'DSA',
        subjectType: 'THEORY',
        credits: 4,
        defaultMaxMarks: 100,
        defaultPassingMarks: 40,
      })
      .expect(201);
    const subjId = subjRes.body.data.id;
    expect(subjRes.body.data.code).toBe('CS201');

    // Invalid scope: DIVISION cannot include divisionBatchId
    await request(app.getHttpServer())
      .post('/api/v1/subject-offerings')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: termId,
        curriculumSemesterId: semId,
        academicClassId: classCseId,
        divisionId: divAId,
        divisionBatchId: batchA1Id,
        subjectId: subjId,
        offeringScope: 'DIVISION',
        maxMarks: 100,
        passingMarks: 40,
      })
      .expect(422);

    const offDivARes = await request(app.getHttpServer())
      .post('/api/v1/subject-offerings')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: termId,
        curriculumSemesterId: semId,
        academicClassId: classCseId,
        divisionId: divAId,
        subjectId: subjId,
        offeringScope: 'DIVISION',
        maxMarks: 100,
        passingMarks: 40,
      })
      .expect(201);
    const offDivAId = offDivARes.body.data.id;

    // Second offering for Division B (student in Div A & Teacher 1 unassigned must NOT see it!)
    const offDivBRes = await request(app.getHttpServer())
      .post('/api/v1/subject-offerings')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: termId,
        curriculumSemesterId: semId,
        academicClassId: classCseId,
        divisionId: divBId,
        subjectId: subjId,
        offeringScope: 'DIVISION',
        maxMarks: 100,
        passingMarks: 40,
      })
      .expect(201);
    const offDivBId = offDivBRes.body.data.id;

    // Assign T1 as primary, then swap primary cleanly to T2
    await request(app.getHttpServer())
      .post(`/api/v1/subject-offerings/${offDivAId}/teachers`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ staffProfileId: staffT1Id, isPrimary: true })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/subject-offerings/${offDivAId}/teachers`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ staffProfileId: staffT2Id, isPrimary: true })
      .expect(201);

    const teachersList = await request(app.getHttpServer())
      .get(`/api/v1/subject-offerings/${offDivAId}/teachers`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(200);
    expect(teachersList.body.data).toHaveLength(2);
    expect(teachersList.body.data.filter((t: { isPrimary: boolean }) => t.isPrimary)).toHaveLength(1);
    expect(teachersList.body.data[0].staffProfileId).toBe(staffT2Id);

    // Teacher T1 sees only offDivAId, NOT offDivBId
    const t1List = await request(app.getHttpServer())
      .get('/api/v1/subject-offerings')
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(200);
    expect(t1List.body.data.map((o: { id: string }) => o.id)).toEqual([offDivAId]);

    await request(app.getHttpServer())
      .get(`/api/v1/subject-offerings/${offDivBId}`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(404);

    // Student in Div A sees only offDivAId, NOT offDivBId
    const stuList = await request(app.getHttpServer())
      .get('/api/v1/subject-offerings')
      .set('Authorization', `Bearer ${studentDivAJwt}`)
      .expect(200);
    expect(stuList.body.data.map((o: { id: string }) => o.id)).toEqual([offDivAId]);

    // T2 still assigned; unassign T1 and verify T1 loses visibility immediately
    await request(app.getHttpServer())
      .delete(`/api/v1/subject-offerings/${offDivAId}/teachers/${staffT1Id}`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/subject-offerings/${offDivAId}`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(404);

    const t2Check = await request(app.getHttpServer())
      .get(`/api/v1/subject-offerings/${offDivAId}`)
      .set('Authorization', `Bearer ${t2Jwt}`)
      .expect(200);
    expect(t2Check.body.data.teachers).toHaveLength(1);
  });
});
