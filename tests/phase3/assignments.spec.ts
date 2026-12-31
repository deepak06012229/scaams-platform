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

describe('Phase 3 Module 3 — AssignmentsModule (/api/v1/assignments & /submissions)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let offId: string;
  let stu1Id: string;

  let teacherJwt: string;
  let unassignedTeacherJwt: string;
  let student1Jwt: string;
  let unenrolledStuJwt: string;
  let parentRestrictedJwt: string;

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

    const pwd = 'Asgn#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    const deptId = generateUuidV7();
    const yearId = generateUuidV7();
    const termId = generateUuidV7();
    const semId = generateUuidV7();
    const classId = generateUuidV7();
    const divAId = generateUuidV7();
    const divBId = generateUuidV7();
    const subjId = generateUuidV7();
    offId = generateUuidV7();

    const uT1 = generateUuidV7();
    const uT2 = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const uPar = generateUuidV7();

    const mT1 = generateUuidV7();
    const mT2 = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const mPar = generateUuidV7();

    const stT1 = generateUuidV7();
    const stT2 = generateUuidV7();
    stu1Id = generateUuidV7();
    const stu2Id = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instId, code: `ASG_${tag}`, name: 'Assignments Tech', subdomain: `asg-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: uT1, email: `gt1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T1', lastName: 'Assigned', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uT2, email: `gt2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'T2', lastName: 'Other', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `gs1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `gs2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uPar, email: `gpar.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Par', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mT1, institutionId: instId, userId: uT1, status: 'ACTIVE' },
          { id: mT2, institutionId: instId, userId: uT2, status: 'ACTIVE' },
          { id: mS1, institutionId: instId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instId, userId: uS2, status: 'ACTIVE' },
          { id: mPar, institutionId: instId, userId: uPar, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: mT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mT2, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS2, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mPar, role: 'PARENT', isActive: true },
        ],
      });
      await tx.department.create({ data: { id: deptId, institutionId: instId, code: 'CSE', name: 'CSE' } });
      await tx.staffProfile.createMany({
        data: [
          { id: stT1, institutionId: instId, membershipId: mT1, departmentId: deptId, employeeCode: `GT1_${tag}`, designation: 'Prof' },
          { id: stT2, institutionId: instId, membershipId: mT2, departmentId: deptId, employeeCode: `GT2_${tag}`, designation: 'Prof' },
        ],
      });
      await tx.studentProfile.createMany({
        data: [
          { id: stu1Id, institutionId: instId, membershipId: mS1, homeDepartmentId: deptId, admissionNumber: `G1_${tag}`, admissionYear: 2026 },
          { id: stu2Id, institutionId: instId, membershipId: mS2, homeDepartmentId: deptId, admissionNumber: `G2_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.parentStudentLink.create({
        data: {
          id: generateUuidV7(),
          institutionId: instId,
          parentMembershipId: mPar,
          studentProfileId: stu1Id,
          relationshipType: 'MOTHER',
          verificationStatus: 'VERIFIED',
          verificationSource: 'ADMIN_IMPORT',
          canViewAssignments: true,
          canDownloadSubmissionFiles: false,
          createdByUserId: uT1,
          verifiedByUserId: uT1,
          verifiedAt: new Date(),
        },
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
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu1Id, divisionId: divAId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu2Id, divisionId: divBId, rollNumber: '02', enrollmentStatus: 'ACTIVE' },
        ],
      });
      await tx.subject.create({ data: { id: subjId, institutionId: instId, departmentId: deptId, defaultCurriculumSemesterId: semId, code: 'CS101', name: 'C Programming', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 } });
      await tx.subjectOffering.create({ data: { id: offId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classId, divisionId: divAId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 } });
      await tx.subjectTeacher.create({ data: { id: generateUuidV7(), institutionId: instId, subjectOfferingId: offId, staffProfileId: stT1, isPrimary: true, isActive: true } });
    });

    teacherJwt = await loginMobile(`gt1.${tag}@a.test`, pwd);
    unassignedTeacherJwt = await loginMobile(`gt2.${tag}@a.test`, pwd);
    student1Jwt = await loginMobile(`gs1.${tag}@a.test`, pwd);
    unenrolledStuJwt = await loginMobile(`gs2.${tag}@a.test`, pwd);
    parentRestrictedJwt = await loginMobile(`gpar.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  async function uploadAndScanPdf(jwt: string, category: 'ASSIGNMENT_MATERIAL' | 'SUBMISSION_DOCUMENT', name: string): Promise<string> {
    const pdf = Buffer.from(`%PDF-1.4\n${name}\n%%EOF`, 'utf8');
    const pre = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${jwt}`)
      .send({ fileCategory: category, originalFilename: name, declaredMimeType: 'application/pdf', sizeBytes: pdf.length })
      .expect(201);
    await fetch(pre.body.data.uploadUrl, { method: 'PUT', headers: pre.body.data.uploadHeaders, body: pdf });
    await request(app.getHttpServer())
      .post(`/api/v1/files/${pre.body.data.fileAssetId}/complete`)
      .set('Authorization', `Bearer ${jwt}`)
      .send({})
      .expect(202);
    await app.get(FilesService).scanFileAsset(pre.body.data.fileAssetId);
    return pre.body.data.fileAssetId as string;
  }

  it('enforces draft hiding, publishing, attachment binding, submission versioning, late deadlines, G10 marks bounds, and parent file masking', async () => {
    const promptFileId = await uploadAndScanPdf(teacherJwt, 'ASSIGNMENT_MATERIAL', 'prompt.pdf');

    // Unassigned teacher cannot create -> 403
    await request(app.getHttpServer())
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${unassignedTeacherJwt}`)
      .send({
        subjectOfferingId: offId,
        title: 'Unauthorized',
        assignmentType: 'HOMEWORK',
        maxMarks: 20,
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        allowLateSubmission: false,
        submissionMode: 'HYBRID',
      })
      .expect(403);

    // 1. Assigned teacher creates DRAFT assignment with attached clean PDF
    const asgRes = await request(app.getHttpServer())
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        subjectOfferingId: offId,
        title: 'Lab 1: Binary Trees',
        assignmentType: 'LAB_WORK',
        maxMarks: 25,
        passingMarks: 10,
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        allowLateSubmission: false,
        submissionMode: 'HYBRID',
        attachmentFileIds: [promptFileId],
      })
      .expect(201);
    const asgId = asgRes.body.data.id as string;
    expect(asgRes.body.data.status).toBe('DRAFT');
    expect(asgRes.body.data.attachments).toHaveLength(1);

    // Student cannot view DRAFT assignment -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/assignments/${asgId}`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .expect(403);

    // Publish assignment -> student sees it + outbox notification created
    await request(app.getHttpServer())
      .post(`/api/v1/assignments/${asgId}/publish`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/assignments/${asgId}`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .expect(200);

    // Unenrolled student blocked from viewing or submitting -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${unenrolledStuJwt}`)
      .send({ submissionText: 'Attempt from Div B' })
      .expect(403);

    // 2. Empty HYBRID submission fails -> 422
    await request(app.getHttpServer())
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .send({})
      .expect(422);

    // Student submits v1 (PDF + text)
    const subFile1 = await uploadAndScanPdf(student1Jwt, 'SUBMISSION_DOCUMENT', 'sol_v1.pdf');
    const sub1Res = await request(app.getHttpServer())
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .send({ submissionText: 'Initial draft solution', fileAssetIds: [subFile1] })
      .expect(201);
    const subId = sub1Res.body.data.submission.id as string;
    expect(sub1Res.body.data.latestVersion.versionNumber).toBe(1);
    expect(sub1Res.body.data.latestVersion.attachments).toHaveLength(1);

    // Resubmits v2 (new PDF) -> version 2 created cleanly
    const subFile2 = await uploadAndScanPdf(student1Jwt, 'SUBMISSION_DOCUMENT', 'sol_v2.pdf');
    const sub2Res = await request(app.getHttpServer())
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .send({ submissionText: 'Updated final solution', fileAssetIds: [subFile2] })
      .expect(201);
    expect(sub2Res.body.data.submission.attemptCount).toBe(2);
    expect(sub2Res.body.data.latestVersion.versionNumber).toBe(2);

    // 3. Parent views child submission status/feedback without attachments (canDownloadSubmissionFiles=false)
    const parView = await request(app.getHttpServer())
      .get(`/api/v1/assignments/${asgId}/my-submission?studentProfileId=${stu1Id}`)
      .set('Authorization', `Bearer ${parentRestrictedJwt}`)
      .expect(200);
    expect(parView.body.data.submission.versions).toHaveLength(2);
    expect(parView.body.data.submission.versions[0].attachments).toEqual([]);

    // 4. Grading & G10 validation: marksObtained > maxMarks rejected -> 422 MARKS_EXCEED_MAX
    const overMax = await request(app.getHttpServer())
      .post(`/api/v1/submissions/${subId}/grade`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ action: 'GRADED', marksObtained: 30, feedback: 'Too high' })
      .expect(422);
    expect(overMax.body.error.code).toBe('MARKS_EXCEED_MAX');

    // Return for revision -> student resubmits v3 -> Teacher grades 22/25
    await request(app.getHttpServer())
      .post(`/api/v1/submissions/${subId}/grade`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ action: 'RETURNED_FOR_REVISION', feedback: 'Add time complexity proof' })
      .expect(200);

    const sub3Res = await request(app.getHttpServer())
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .send({ submissionText: 'Added O(N log N) complexity proof' })
      .expect(201);
    expect(sub3Res.body.data.latestVersion.versionNumber).toBe(3);

    await request(app.getHttpServer())
      .post(`/api/v1/submissions/${subId}/grade`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ action: 'GRADED', marksObtained: 22, feedback: 'Excellent!' })
      .expect(200);

    // G10 underflow protection: lowering maxMarks from 25 -> 20 blocked -> 422
    await request(app.getHttpServer())
      .patch(`/api/v1/assignments/${asgId}`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ maxMarks: 20 })
      .expect(422);

    // Raising maxMarks to 30 succeeds -> 200
    await request(app.getHttpServer())
      .patch(`/api/v1/assignments/${asgId}`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ maxMarks: 30 })
      .expect(200);

    // Already graded submission blocked from further unreturned student edit -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .send({ submissionText: 'Attempt edit after final grade' })
      .expect(409);

    // Version history lists all 3 immutable versions
    const versRes = await request(app.getHttpServer())
      .get(`/api/v1/submissions/${subId}/versions`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .expect(200);
    expect(versRes.body.data).toHaveLength(3);

    // 5. Past deadline assignment with allowLateSubmission=false -> 422 DEADLINE_PASSED; with allowLateSubmission=true -> LATE_SUBMITTED
    const pastAsg = await request(app.getHttpServer())
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        subjectOfferingId: offId,
        title: 'Strict Deadline Quiz',
        assignmentType: 'QUIZ',
        maxMarks: 10,
        dueAt: new Date(Date.now() - 3600000).toISOString(),
        allowLateSubmission: false,
        submissionMode: 'TEXT_ENTRY',
      })
      .expect(201);
    await request(app.getHttpServer()).post(`/api/v1/assignments/${pastAsg.body.data.id}/publish`).set('Authorization', `Bearer ${teacherJwt}`).expect(200);

    const lateBlock = await request(app.getHttpServer())
      .post(`/api/v1/assignments/${pastAsg.body.data.id}/submit`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .send({ submissionText: 'Too late' })
      .expect(422);
    expect(lateBlock.body.error.code).toBe('DEADLINE_PASSED');

    await request(app.getHttpServer())
      .patch(`/api/v1/assignments/${pastAsg.body.data.id}`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ allowLateSubmission: true, lateCutoffAt: new Date(Date.now() + 3600000).toISOString() })
      .expect(200);

    const lateOk = await request(app.getHttpServer())
      .post(`/api/v1/assignments/${pastAsg.body.data.id}/submit`)
      .set('Authorization', `Bearer ${student1Jwt}`)
      .send({ submissionText: 'Submitted inside late window' })
      .expect(201);
    expect(lateOk.body.data.submission.isLate).toBe(true);
    expect(lateOk.body.data.submission.status).toBe('LATE_SUBMITTED');
  });
});
