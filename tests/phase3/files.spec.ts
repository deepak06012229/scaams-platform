import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  FilesService,
  OutboxDispatcherService,
  PrismaService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 3 Module 1 — FilesModule (/api/v1/files)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instAId: string;
  let instBId: string;
  let teacherAJwt: string;
  let studentAJwt: string;
  let otherStudentAJwt: string;
  let parentAJwt: string;
  let adminBJwt: string;
  let stuAId: string;
  let offId: string;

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

    const pwd = 'File#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instAId = generateUuidV7();
    instBId = generateUuidV7();
    const deptId = generateUuidV7();
    const yearId = generateUuidV7();
    const termId = generateUuidV7();
    const semId = generateUuidV7();
    const classId = generateUuidV7();
    const divId = generateUuidV7();
    const subjId = generateUuidV7();
    offId = generateUuidV7();

    const uT = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const uPar = generateUuidV7();
    const uAdminB = generateUuidV7();

    const mT = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const mPar = generateUuidV7();
    const mAdminB = generateUuidV7();

    const staffTId = generateUuidV7();
    stuAId = generateUuidV7();
    const stu2Id = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          { id: instAId, code: `FL_A_${tag}`, name: 'Files A', subdomain: `fla-${tag}`.replace(/_/g, '-') },
          { id: instBId, code: `FL_B_${tag}`, name: 'Files B', subdomain: `flb-${tag}`.replace(/_/g, '-') },
        ],
      });
      await tx.user.createMany({
        data: [
          { id: uT, email: `ft.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Teacher', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `fs1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Student', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `fs2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Student', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uPar, email: `fpar.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Parent', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uAdminB, email: `fadmin.${tag}@b.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mT, institutionId: instAId, userId: uT, status: 'ACTIVE' },
          { id: mS1, institutionId: instAId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instAId, userId: uS2, status: 'ACTIVE' },
          { id: mPar, institutionId: instAId, userId: uPar, status: 'ACTIVE' },
          { id: mAdminB, institutionId: instBId, userId: uAdminB, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: mT, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mS2, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mPar, role: 'PARENT', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: mAdminB, role: 'PRINCIPAL', isActive: true },
        ],
      });
      await tx.department.create({ data: { id: deptId, institutionId: instAId, code: 'CSE', name: 'CSE' } });
      await tx.staffProfile.create({ data: { id: staffTId, institutionId: instAId, membershipId: mT, departmentId: deptId, employeeCode: `FT_${tag}`, designation: 'Lecturer' } });
      await tx.studentProfile.createMany({
        data: [
          { id: stuAId, institutionId: instAId, membershipId: mS1, homeDepartmentId: deptId, admissionNumber: `FS1_${tag}`, admissionYear: 2026 },
          { id: stu2Id, institutionId: instAId, membershipId: mS2, homeDepartmentId: deptId, admissionNumber: `FS2_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.parentStudentLink.create({
        data: {
          id: generateUuidV7(),
          institutionId: instAId,
          parentMembershipId: mPar,
          studentProfileId: stuAId,
          relationshipType: 'FATHER',
          verificationStatus: 'VERIFIED',
          verificationSource: 'ADMIN_IMPORT',
          canDownloadSubmissionFiles: false,
          createdByUserId: uT,
          verifiedByUserId: uT,
          verifiedAt: new Date(),
        },
      });
      await tx.academicYear.create({ data: { id: yearId, institutionId: instAId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true } });
      await tx.academicTerm.create({ data: { id: termId, institutionId: instAId, academicYearId: yearId, name: 'Odd', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-15'), status: 'ACTIVE', isCurrent: true } });
      await tx.curriculumSemester.create({ data: { id: semId, institutionId: instAId, semesterNumber: 1, code: 'SEM1', name: 'Sem 1', yearLevel: 1 } });
      await tx.academicClass.create({ data: { id: classId, institutionId: instAId, departmentId: deptId, code: 'FY', name: 'FY', yearLevel: 1 } });
      await tx.division.create({ data: { id: divId, institutionId: instAId, academicYearId: yearId, classId, name: 'A' } });
      await tx.studentEnrollment.create({
        data: { id: generateUuidV7(), institutionId: instAId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stuAId, divisionId: divId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
      });
      await tx.subject.create({ data: { id: subjId, institutionId: instAId, departmentId: deptId, defaultCurriculumSemesterId: semId, code: 'CS101', name: 'Intro', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 } });
      await tx.subjectOffering.create({ data: { id: offId, institutionId: instAId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classId, divisionId: divId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 } });
      await tx.subjectTeacher.create({ data: { id: generateUuidV7(), institutionId: instAId, subjectOfferingId: offId, staffProfileId: staffTId, isPrimary: true, isActive: true } });
    });

    teacherAJwt = await loginMobile(`ft.${tag}@a.test`, pwd);
    studentAJwt = await loginMobile(`fs1.${tag}@a.test`, pwd);
    otherStudentAJwt = await loginMobile(`fs2.${tag}@a.test`, pwd);
    parentAJwt = await loginMobile(`fpar.${tag}@a.test`, pwd);
    adminBJwt = await loginMobile(`fadmin.${tag}@b.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('validates MIME/size limits, completes presigned S3 upload, gates downloads before clean scan, rejects spoofed/EICAR files, and isolates tenants & parent submission downloads', async () => {
    // 1. Blocked extension & oversized validation
    const badExt = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ fileCategory: 'COURSE_RESOURCE', originalFilename: 'payload.exe', declaredMimeType: 'application/pdf', sizeBytes: 1024 })
      .expect(422);
    expect(badExt.body.error.code).toBe('UNSUPPORTED_MIME');

    const tooBig = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ fileCategory: 'COURSE_RESOURCE', originalFilename: 'huge.pdf', declaredMimeType: 'application/pdf', sizeBytes: 30_000_000 })
      .expect(413);
    expect(tooBig.body.error.code).toBe('FILE_TOO_LARGE');

    // Parent cannot upload files (no FILE_UPLOAD permission)
    await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${parentAJwt}`)
      .send({ fileCategory: 'OTHER', originalFilename: 'note.pdf', declaredMimeType: 'application/pdf', sizeBytes: 100 })
      .expect(403);

    // 2. Presign & upload real PDF bytes to MinIO
    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n', 'utf8');
    const clientSha = crypto.createHash('sha256').update(pdfBytes).digest('hex');

    const presignRes = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ fileCategory: 'COURSE_RESOURCE', originalFilename: 'syllabus notes.pdf', declaredMimeType: 'application/pdf', sizeBytes: pdfBytes.length })
      .expect(201);
    const { fileAssetId, uploadUrl, uploadHeaders } = presignRes.body.data;

    // Upload directly via HTTP PUT to MinIO
    const putResp = await fetch(uploadUrl, {
      method: 'PUT',
      headers: uploadHeaders,
      body: pdfBytes,
    });
    expect(putResp.ok).toBe(true);

    // Other user cannot call complete -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/files/${fileAssetId}/complete`)
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({ clientChecksumSha256: clientSha })
      .expect(403);

    // Checksum mismatch -> 422
    await request(app.getHttpServer())
      .post(`/api/v1/files/${fileAssetId}/complete`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ clientChecksumSha256: '0'.repeat(64) })
      .expect(422);

    const compRes = await request(app.getHttpServer())
      .post(`/api/v1/files/${fileAssetId}/complete`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .send({ clientChecksumSha256: clientSha })
      .expect(202);
    expect(compRes.body.data.uploadStatus).toBe('UPLOADED');
    expect(compRes.body.data.scanStatus).toBe('PENDING');

    // Download blocked BEFORE scan -> 422 FILE_SCAN_NOT_CLEAN
    const beforeScan = await request(app.getHttpServer())
      .get(`/api/v1/files/${fileAssetId}/download-url`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .expect(422);
    expect(beforeScan.body.error.code).toBe('FILE_SCAN_NOT_CLEAN');

    // Dispatch outbox & run malware/magic-byte scan worker logic -> CLEAN
    await app.get(OutboxDispatcherService).dispatchPendingBatch();
    const filesSvc = app.get(FilesService);
    const scanned = await filesSvc.scanFileAsset(fileAssetId);
    expect(scanned?.scanStatus).toBe('CLEAN');
    expect(scanned?.detectedMimeType).toBe('application/pdf');

    // Metadata strips internal storageKey & serializes BigInt sizeBytes cleanly
    const metaRes = await request(app.getHttpServer())
      .get(`/api/v1/files/${fileAssetId}`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .expect(200);
    expect(metaRes.body.data.storageKey).toBeUndefined();
    expect(metaRes.body.data.sizeBytes).toBe(pdfBytes.length);

    // Cross-tenant admin B & unlinked student A cannot inspect or download unattached file
    await request(app.getHttpServer())
      .get(`/api/v1/files/${fileAssetId}/download-url`)
      .set('Authorization', `Bearer ${adminBJwt}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/files/${fileAssetId}/download-url`)
      .set('Authorization', `Bearer ${otherStudentAJwt}`)
      .expect(403);

    // Signed download URL works over HTTP
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/files/${fileAssetId}/download-url`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .expect(200);
    const dlFetch = await fetch(dlRes.body.data.downloadUrl);
    expect(dlFetch.ok).toBe(true);
    const downloadedBuf = Buffer.from(await dlFetch.arrayBuffer());
    expect(downloadedBuf.equals(pdfBytes)).toBe(true);

    // 3. Spoofed HTML renamed as PDF -> marked INFECTED & download blocked
    const spoofBytes = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    const spoofPresign = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({ fileCategory: 'SUBMISSION_DOCUMENT', originalFilename: 'fake.pdf', declaredMimeType: 'application/pdf', sizeBytes: spoofBytes.length })
      .expect(201);
    await fetch(spoofPresign.body.data.uploadUrl, {
      method: 'PUT',
      headers: spoofPresign.body.data.uploadHeaders,
      body: spoofBytes,
    });
    await request(app.getHttpServer())
      .post(`/api/v1/files/${spoofPresign.body.data.fileAssetId}/complete`)
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({})
      .expect(202);
    const scannedSpoof = await filesSvc.scanFileAsset(spoofPresign.body.data.fileAssetId);
    expect(scannedSpoof?.scanStatus).toBe('INFECTED');
    await request(app.getHttpServer())
      .get(`/api/v1/files/${spoofPresign.body.data.fileAssetId}/download-url`)
      .set('Authorization', `Bearer ${studentAJwt}`)
      .expect(422);

    // 4. EICAR test virus -> marked INFECTED
    const eicarBytes = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*', 'ascii');
    const eicarPre = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({ fileCategory: 'SUBMISSION_DOCUMENT', originalFilename: 'eicar.txt', declaredMimeType: 'text/plain', sizeBytes: eicarBytes.length })
      .expect(201);
    await fetch(eicarPre.body.data.uploadUrl, {
      method: 'PUT',
      headers: eicarPre.body.data.uploadHeaders,
      body: eicarBytes,
    });
    await request(app.getHttpServer())
      .post(`/api/v1/files/${eicarPre.body.data.fileAssetId}/complete`)
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({})
      .expect(202);
    const scannedEicar = await filesSvc.scanFileAsset(eicarPre.body.data.fileAssetId);
    expect(scannedEicar?.scanStatus).toBe('INFECTED');

    // 5. Parent blocked from downloading child's submission attachment (PARENT_DOWNLOAD_RESTRICTED)
    const subPdf = Buffer.from('%PDF-1.4\nsubmission-content\n%%EOF', 'utf8');
    const subPre = await request(app.getHttpServer())
      .post('/api/v1/files/presign-upload')
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({ fileCategory: 'SUBMISSION_DOCUMENT', originalFilename: 'hw1.pdf', declaredMimeType: 'application/pdf', sizeBytes: subPdf.length })
      .expect(201);
    await fetch(subPre.body.data.uploadUrl, { method: 'PUT', headers: subPre.body.data.uploadHeaders, body: subPdf });
    await request(app.getHttpServer())
      .post(`/api/v1/files/${subPre.body.data.fileAssetId}/complete`)
      .set('Authorization', `Bearer ${studentAJwt}`)
      .send({})
      .expect(202);
    await filesSvc.scanFileAsset(subPre.body.data.fileAssetId);

    const asgnId = generateUuidV7();
    const subId = generateUuidV7();
    await prisma.$transaction(async (tx) => {
      const staff = await tx.staffProfile.findFirstOrThrow({ where: { institutionId: instAId } });
      await tx.assignment.create({
        data: { id: asgnId, institutionId: instAId, subjectOfferingId: offId, createdByStaffId: staff.id, title: 'HW1', assignmentType: 'HOMEWORK', maxMarks: 20, dueAt: new Date(Date.now() + 86400000), submissionMode: 'FILE_UPLOAD', status: 'PUBLISHED' },
      });
      await tx.assignmentSubmission.create({
        data: { id: subId, institutionId: instAId, assignmentId: asgnId, studentProfileId: stuAId, status: 'SUBMITTED', submittedAt: new Date() },
      });
      await tx.fileAsset.update({
        where: { id: subPre.body.data.fileAssetId },
        data: { submissionId: subId },
      });
    });

    const parentBlocked = await request(app.getHttpServer())
      .get(`/api/v1/files/${subPre.body.data.fileAssetId}/download-url`)
      .set('Authorization', `Bearer ${parentAJwt}`)
      .expect(403);
    expect(parentBlocked.body.error.code).toBe('PARENT_DOWNLOAD_RESTRICTED');

    // Assigned teacher CAN download child submission & cannot delete attached file -> 409
    await request(app.getHttpServer())
      .get(`/api/v1/files/${subPre.body.data.fileAssetId}/download-url`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/files/${subPre.body.data.fileAssetId}`)
      .set('Authorization', `Bearer ${studentAJwt}`)
      .expect(409);

    // Unattached file can be deleted cleanly -> 200
    await request(app.getHttpServer())
      .delete(`/api/v1/files/${fileAssetId}`)
      .set('Authorization', `Bearer ${teacherAJwt}`)
      .expect(200);
  });
});
