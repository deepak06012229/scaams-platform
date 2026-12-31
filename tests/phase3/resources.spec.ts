import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  FilesService,
  PrismaService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 3 Module 4 — ResourcesModule (/api/v1/resources)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptId: string;
  let classId: string;
  let subjId: string;
  let offAId: string;
  let offBId: string;

  let teacherAJwt: string;
  let unassignedJwt: string;
  let stuAJwt: string;
  let stuBJwt: string;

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

    const pwd = 'Res#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptId = generateUuidV7();
    const yearId = generateUuidV7();
    const termId = generateUuidV7();
    const semId = generateUuidV7();
    classId = generateUuidV7();
    const divAId = generateUuidV7();
    const divBId = generateUuidV7();
    subjId = generateUuidV7();
    offAId = generateUuidV7();
    offBId = generateUuidV7();

    const uT1 = generateUuidV7();
    const uT2 = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const mT1 = generateUuidV7();
    const mT2 = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const st1 = generateUuidV7();
    const st2 = generateUuidV7();
    const s1 = generateUuidV7();
    const s2 = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instId, code: `RES_${tag}`, name: 'Resources College', subdomain: `res-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: uT1, email: `rt1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T', lastName: '1', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uT2, email: `rt2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T', lastName: '2', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `rs1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'S', lastName: '1', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `rs2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'S', lastName: '2', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mT1, institutionId: instId, userId: uT1, status: 'ACTIVE' },
          { id: mT2, institutionId: instId, userId: uT2, status: 'ACTIVE' },
          { id: mS1, institutionId: instId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instId, userId: uS2, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: mT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mT2, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS2, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.department.create({ data: { id: deptId, institutionId: instId, code: 'CSE', name: 'CSE' } });
      await tx.staffProfile.createMany({
        data: [
          { id: st1, institutionId: instId, membershipId: mT1, departmentId: deptId, employeeCode: `RT1_${tag}`, designation: 'Prof' },
          { id: st2, institutionId: instId, membershipId: mT2, departmentId: deptId, employeeCode: `RT2_${tag}`, designation: 'Prof' },
        ],
      });
      await tx.studentProfile.createMany({
        data: [
          { id: s1, institutionId: instId, membershipId: mS1, homeDepartmentId: deptId, admissionNumber: `R1_${tag}`, admissionYear: 2026 },
          { id: s2, institutionId: instId, membershipId: mS2, homeDepartmentId: deptId, admissionNumber: `R2_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.academicYear.create({ data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true } });
      await tx.academicTerm.create({ data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-15'), status: 'ACTIVE', isCurrent: true } });
      await tx.curriculumSemester.create({ data: { id: semId, institutionId: instId, semesterNumber: 1, code: 'SEM1', name: 'Sem 1', yearLevel: 1 } });
      await tx.academicClass.create({ data: { id: classId, institutionId: instId, departmentId: deptId, code: 'FY', name: 'FY', yearLevel: 1 } });
      await tx.division.createMany({
        data: [
          { id: divAId, institutionId: instId, academicYearId: yearId, classId, name: 'A' },
          { id: divBId, institutionId: instId, academicYearId: yearId, classId, name: 'B' },
        ],
      });
      await tx.studentEnrollment.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: s1, divisionId: divAId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: s2, divisionId: divBId, rollNumber: '02', enrollmentStatus: 'ACTIVE' },
        ],
      });
      await tx.subject.create({ data: { id: subjId, institutionId: instId, departmentId: deptId, defaultCurriculumSemesterId: semId, code: 'CS101', name: 'OS', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 } });
      await tx.subjectOffering.createMany({
        data: [
          { id: offAId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classId, divisionId: divAId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 },
          { id: offBId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classId, divisionId: divBId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 },
        ],
      });
      await tx.subjectTeacher.create({ data: { id: generateUuidV7(), institutionId: instId, subjectOfferingId: offAId, staffProfileId: st1, isPrimary: true, isActive: true } });
    });

    teacherAJwt = await loginMobile(`rt1.${tag}@a.test`, pwd);
    unassignedJwt = await loginMobile(`rt2.${tag}@a.test`, pwd);
    stuAJwt = await loginMobile(`rs1.${tag}@a.test`, pwd);
    stuBJwt = await loginMobile(`rs2.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('uploads categorized private lecture notes, generates signed student download URLs, hides unpublished/archived resources, and enforces offering scope', async () => {
    const notes = Buffer.from('%PDF-1.4\nOS Process Scheduling Notes\n%%EOF', 'utf8');
    const pre = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ fileCategory: 'COURSE_RESOURCE', originalFilename: 'os_unit2.pdf', declaredMimeType: 'application/pdf', sizeBytes: notes.length })
      .expect(201);
    await fetch(pre.body.data.uploadUrl, { method: 'PUT', headers: pre.body.data.uploadHeaders, body: notes });
    await request(app.getHttpServer())
      .post(`/api/v1/files/${pre.body.data.fileAssetId}/complete`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({})
      .expect(202);
    await app.get(FilesService).scanFileAsset(pre.body.data.fileAssetId);
    const fileId = pre.body.data.fileAssetId as string;

    // Unassigned teacher blocked -> 403
    await request(app.getHttpServer())
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${unassignedJwt}`)
      .send({ subjectOfferingId: offAId, title: 'Hack', resourceType: 'LECTURE_NOTES' })
      .expect(403);

    // Teacher creates unpublished draft resource first
    const draftRes = await request(app.getHttpServer())
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({
        subjectOfferingId: offAId,
        title: 'Unit 2 Scheduling Notes',
        resourceType: 'LECTURE_NOTES',
        isPublished: false,
        attachmentFileIds: [fileId],
      })
      .expect(201);
    const resId = draftRes.body.data.id as string;

    // Enrolled student A cannot view or download unpublished resource -> 403
    await request(app.getHttpServer()).get(`/api/v1/resources/${resId}`).set('Authorization', `Bearer ${stuAJwt}`).expect(403);
    await request(app.getHttpServer()).get(`/api/v1/files/${fileId}/download-url`).set('Authorization', `Bearer ${stuAJwt}`).expect(403);

    // Publish resource -> Student A lists by department/subject/class & downloads clean PDF via signed URL; Student B (Div B) still blocked -> 403!
    await request(app.getHttpServer())
      .patch(`/api/v1/resources/${resId}`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ isPublished: true })
      .expect(200);

    const listA = await request(app.getHttpServer())
      .get(`/api/v1/resources?departmentId=${deptId}&subjectId=${subjId}&academicClassId=${classId}`)
      .set('Authorization', `Bearer ${stuAJwt}`)
      .expect(200);
    expect(listA.body.data).toHaveLength(1);
    expect(listA.body.data[0].attachments).toHaveLength(1);

    const dlStuA = await request(app.getHttpServer())
      .get(`/api/v1/files/${fileId}/download-url`)
      .set('Authorization', `Bearer ${stuAJwt}`)
      .expect(200);
    const dlBody = Buffer.from(await (await fetch(dlStuA.body.data.downloadUrl)).arrayBuffer());
    expect(dlBody.equals(notes)).toBe(true);

    await request(app.getHttpServer()).get(`/api/v1/resources/${resId}`).set('Authorization', `Bearer ${stuBJwt}`).expect(403);
    await request(app.getHttpServer()).get(`/api/v1/files/${fileId}/download-url`).set('Authorization', `Bearer ${stuBJwt}`).expect(403);

    // Archive hides from students -> 403
    await request(app.getHttpServer()).post(`/api/v1/resources/${resId}/archive`).set('Authorization', `Bearer ${teacherAJwt}`).expect(200);
    await request(app.getHttpServer()).get(`/api/v1/resources/${resId}`).set('Authorization', `Bearer ${stuAJwt}`).expect(403);
  });
});
