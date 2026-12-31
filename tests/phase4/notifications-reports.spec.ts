import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  OutboxDispatcherService,
  PrismaService,
  ReportsService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 4 Modules 3 & 4 — NotificationsModule & ReportsModule', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let reportsService: ReportsService;
  let outboxDispatcher: OutboxDispatcherService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let instBId: string;
  let termId: string;
  let stu1Id: string;
  let stu2Id: string;

  let prinJwt: string;
  let stu1Jwt: string;
  let parent1Jwt: string;
  let otherInstJwt: string;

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
    reportsService = app.get(ReportsService);
    outboxDispatcher = app.get(OutboxDispatcherService);

    const pwd = 'Report#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    instBId = generateUuidV7();
    const deptId = generateUuidV7();
    const yearId = generateUuidV7();
    termId = generateUuidV7();
    const semId = generateUuidV7();
    const clsId = generateUuidV7();
    const divId = generateUuidV7();
    const subjId = generateUuidV7();
    const offId = generateUuidV7();
    const sess1Id = generateUuidV7();
    const sess2Id = generateUuidV7();

    const uPrin = generateUuidV7();
    const uTch = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const uP1 = generateUuidV7();
    const uOther = generateUuidV7();

    const mPrin = generateUuidV7();
    const mTch = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const mP1 = generateUuidV7();
    const mOther = generateUuidV7();

    const stTchId = generateUuidV7();
    stu1Id = generateUuidV7();
    stu2Id = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          { id: instId, code: `NRPA_${tag}`, name: 'Reports A', subdomain: `nrpa-${tag}`.replace(/_/g, '-') },
          { id: instBId, code: `NRPB_${tag}`, name: 'Reports B', subdomain: `nrpb-${tag}`.replace(/_/g, '-') },
        ],
      });
      await tx.user.createMany({
        data: [
          { id: uPrin, email: `nrprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'NR', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uTch, email: `nrtch.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Tch', lastName: 'NR', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `nrs1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Low', lastName: 'Att', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `nrs2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Full', lastName: 'Att', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uP1, email: `nrp1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Par', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uOther, email: `nroth.${tag}@b.test`, passwordHash: pwdHash, firstName: 'Oth', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mPrin, institutionId: instId, userId: uPrin, status: 'ACTIVE' },
          { id: mTch, institutionId: instId, userId: uTch, status: 'ACTIVE' },
          { id: mS1, institutionId: instId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instId, userId: uS2, status: 'ACTIVE' },
          { id: mP1, institutionId: instId, userId: uP1, status: 'ACTIVE' },
          { id: mOther, institutionId: instBId, userId: uOther, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: mPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mTch, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS2, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mP1, role: 'PARENT', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: mOther, role: 'PRINCIPAL', isActive: true },
        ],
      });
      await tx.department.create({ data: { id: deptId, institutionId: instId, code: 'CSE', name: 'CSE' } });
      await tx.staffProfile.create({ data: { id: stTchId, institutionId: instId, membershipId: mTch, departmentId: deptId, employeeCode: `NRT_${tag}`, designation: 'Faculty' } });
      await tx.studentProfile.createMany({
        data: [
          { id: stu1Id, institutionId: instId, membershipId: mS1, homeDepartmentId: deptId, admissionNumber: `NR1_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
          { id: stu2Id, institutionId: instId, membershipId: mS2, homeDepartmentId: deptId, admissionNumber: `NR2_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
        ],
      });
      await tx.parentStudentLink.create({
        data: {
          id: generateUuidV7(),
          institutionId: instId,
          parentMembershipId: mP1,
          studentProfileId: stu1Id,
          relationshipType: 'FATHER',
          verificationStatus: 'VERIFIED',
          verificationSource: 'ADMIN_IMPORT',
          createdByUserId: uPrin,
          verifiedByUserId: uPrin,
          verifiedAt: new Date(),
          canViewAttendance: true,
          canViewResults: false,
          canViewAssignments: true,
        },
      });
      await tx.academicYear.create({ data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true } });
      await tx.academicTerm.create({ data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-20'), status: 'ACTIVE', isCurrent: true } });
      await tx.curriculumSemester.create({ data: { id: semId, institutionId: instId, semesterNumber: 1, code: 'S1', name: 'Sem 1', yearLevel: 1 } });
      await tx.academicClass.create({ data: { id: clsId, institutionId: instId, departmentId: deptId, code: 'FE', name: 'FE', yearLevel: 1 } });
      await tx.division.create({ data: { id: divId, institutionId: instId, academicYearId: yearId, classId: clsId, name: 'A' } });
      await tx.studentEnrollment.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu1Id, divisionId: divId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu2Id, divisionId: divId, rollNumber: '02', enrollmentStatus: 'ACTIVE' },
        ],
      });
      await tx.subject.create({ data: { id: subjId, institutionId: instId, departmentId: deptId, defaultCurriculumSemesterId: semId, code: 'CS201', name: 'DSA', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 } });
      await tx.subjectOffering.create({ data: { id: offId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: clsId, divisionId: divId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 } });
      await tx.lectureSession.createMany({
        data: [
          { id: sess1Id, institutionId: instId, subjectOfferingId: offId, conductedByStaffId: stTchId, sessionDate: new Date('2026-10-15'), scheduledStartAt: new Date('2026-10-15T09:00:00Z'), scheduledEndAt: new Date('2026-10-15T10:00:00Z'), status: 'LOCKED' },
          { id: sess2Id, institutionId: instId, subjectOfferingId: offId, conductedByStaffId: stTchId, sessionDate: new Date('2026-10-16'), scheduledStartAt: new Date('2026-10-16T09:00:00Z'), scheduledEndAt: new Date('2026-10-16T10:00:00Z'), status: 'LOCKED' },
        ],
      });
      await tx.attendanceRecord.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, lectureSessionId: sess1Id, studentProfileId: stu1Id, status: 'ABSENT', markingSource: 'MANUAL_TEACHER', markedByUserId: uTch },
          { id: generateUuidV7(), institutionId: instId, lectureSessionId: sess2Id, studentProfileId: stu1Id, status: 'PRESENT', markingSource: 'MANUAL_TEACHER', markedByUserId: uTch },
          { id: generateUuidV7(), institutionId: instId, lectureSessionId: sess1Id, studentProfileId: stu2Id, status: 'PRESENT', markingSource: 'MANUAL_TEACHER', markedByUserId: uTch },
          { id: generateUuidV7(), institutionId: instId, lectureSessionId: sess2Id, studentProfileId: stu2Id, status: 'PRESENT', markingSource: 'MANUAL_TEACHER', markedByUserId: uTch },
        ],
      });
      await tx.notification.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, recipientUserId: uS1, eventType: 'TEST', title: 'Alert 1', body: 'Message 1', priority: 'HIGH' },
          { id: generateUuidV7(), institutionId: instId, recipientUserId: uS1, eventType: 'TEST', title: 'Alert 2', body: 'Message 2', priority: 'NORMAL' },
        ],
      });
    });

    prinJwt = await loginMobile(`nrprin.${tag}@a.test`, pwd);
    stu1Jwt = await loginMobile(`nrs1.${tag}@a.test`, pwd);
    parent1Jwt = await loginMobile(`nrp1.${tag}@a.test`, pwd);
    otherInstJwt = await loginMobile(`nroth.${tag}@b.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('manages cursor notifications, preferences, defaulter reports, permission-checked student dossier, and MinIO PDF export', async () => {
    // 1. Notifications list + unread count + read-all + preferences
    const unreadBefore = await request(app.getHttpServer())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(200);
    expect(unreadBefore.body.data.unreadCount).toBe(2);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/notifications?limit=1')
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(200);
    expect(listRes.body.data.length).toBe(1);
    expect(listRes.body.meta.nextCursor).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(200);

    const unreadAfter = await request(app.getHttpServer())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(200);
    expect(unreadAfter.body.data.unreadCount).toBe(0);

    const prefRes = await request(app.getHttpServer())
      .put('/api/v1/notification-preferences')
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .send({
        preferences: [
          {
            eventCategory: 'ANNOUNCEMENT_PUBLISHED',
            inAppEnabled: true,
            emailEnabled: false,
            pushEnabled: true,
            smsEnabled: false,
            quietHoursStart: '22:30',
            quietHoursEnd: '06:30',
          },
        ],
      })
      .expect(200);
    expect(prefRes.body.data[0].emailEnabled).toBe(false);

    // 2. Defaulters report (<75% -> only Stu1 50%, NOT Stu2 100%)
    const defRes = await request(app.getHttpServer())
      .get(`/api/v1/reports/attendance/defaulters?academicTermId=${termId}&thresholdPct=75`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    expect(defRes.body.data.items.length).toBe(1);
    expect(defRes.body.data.items[0].studentProfileId).toBe(stu1Id);
    expect(defRes.body.data.items[0].percentage).toBe(50);

    // 3. Parent dossier respects permissions (canViewAttendance: true, canViewResults: false)
    const dossierRes = await request(app.getHttpServer())
      .get(`/api/v1/reports/students/${stu1Id}/performance`)
      .set('Authorization', `Bearer ${parent1Jwt}`)
      .expect(200);
    expect(dossierRes.body.data.attendance.percentage).toBe(50);
    expect(dossierRes.body.data.results).toBeNull();

    // Cross-tenant isolation on dossier -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/reports/students/${stu1Id}/performance`)
      .set('Authorization', `Bearer ${otherInstJwt}`)
      .expect(404);

    // 4. Async PDF export -> executeExportJob stores valid PDF in MinIO & links FileAsset -> signed download URL works
    const expRes = await request(app.getHttpServer())
      .post('/api/v1/reports/exports')
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({
        reportType: 'ATTENDANCE_DEFAULTERS',
        format: 'PDF',
        filters: { academicTermId: termId, thresholdPct: 75 },
      })
      .expect(202);
    const jobId = expRes.body.data.asyncJobId as string;

    await outboxDispatcher.dispatchPendingBatch();
    const outboxRow = await prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: jobId },
    });
    await reportsService.executeExportJob(outboxRow.payload as any);

    const jobPoll = await request(app.getHttpServer())
      .get(`/api/v1/reports/exports/${jobId}`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    expect(jobPoll.body.data.status).toBe('COMPLETED');
    expect(jobPoll.body.data.outputFileAssetId).toBeTruthy();

    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/files/${jobPoll.body.data.outputFileAssetId}/download-url`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    expect(dlRes.body.data.downloadUrl).toContain('scaams-private');
  });
});
