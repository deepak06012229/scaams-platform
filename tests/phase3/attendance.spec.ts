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

describe('Phase 3 Module 2 — AttendanceModule (/api/v1/attendance)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptId: string;
  let offId: string;
  let stu1Id: string;
  let stu3Id: string;
  let stu5Id: string;

  let principalJwt: string;
  let hodJwt: string;
  let t1Jwt: string;
  let unassignedT2Jwt: string;
  let s1Jwt: string;
  let s2Jwt: string;
  let s3Jwt: string;
  let s4UnenrolledJwt: string;
  let parentAllowJwt: string;
  let parentDenyJwt: string;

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

    const pwd = 'Att#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptId = generateUuidV7();
    const yearId = generateUuidV7();
    const termId = generateUuidV7();
    const semId = generateUuidV7();
    const classId = generateUuidV7();
    const divAId = generateUuidV7();
    const divBId = generateUuidV7();
    const subjId = generateUuidV7();
    offId = generateUuidV7();

    const uPrin = generateUuidV7();
    const uHod = generateUuidV7();
    const uT1 = generateUuidV7();
    const uT2 = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const uS3 = generateUuidV7();
    const uS4 = generateUuidV7();
    const uS5 = generateUuidV7();
    const uParAllow = generateUuidV7();
    const uParDeny = generateUuidV7();

    const mPrin = generateUuidV7();
    const mHod = generateUuidV7();
    const mT1 = generateUuidV7();
    const mT2 = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const mS3 = generateUuidV7();
    const mS4 = generateUuidV7();
    const mS5 = generateUuidV7();
    const mParAllow = generateUuidV7();
    const mParDeny = generateUuidV7();

    const staffPrinId = generateUuidV7();
    const staffHodId = generateUuidV7();
    const staffT1Id = generateUuidV7();
    const staffT2Id = generateUuidV7();
    stu1Id = generateUuidV7();
    const stu2Id = generateUuidV7();
    stu3Id = generateUuidV7();
    const stu4Id = generateUuidV7();
    stu5Id = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instId, code: `ATT_${tag}`, name: 'Attendance Tech', subdomain: `att-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: uPrin, email: `aprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Indep', lastName: 'Principal', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uHod, email: `ahod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Dept', lastName: 'Hod', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uT1, email: `at1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Teacher', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uT2, email: `at2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Teacher', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `as1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: '1', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `as2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: '2', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS3, email: `as3.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: '3', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS4, email: `as4.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: '4', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS5, email: `as5.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: '5', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uParAllow, email: `apa.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Par', lastName: 'Allow', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uParDeny, email: `apd.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Par', lastName: 'Deny', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mPrin, institutionId: instId, userId: uPrin, status: 'ACTIVE' },
          { id: mHod, institutionId: instId, userId: uHod, status: 'ACTIVE' },
          { id: mT1, institutionId: instId, userId: uT1, status: 'ACTIVE' },
          { id: mT2, institutionId: instId, userId: uT2, status: 'ACTIVE' },
          { id: mS1, institutionId: instId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instId, userId: uS2, status: 'ACTIVE' },
          { id: mS3, institutionId: instId, userId: uS3, status: 'ACTIVE' },
          { id: mS4, institutionId: instId, userId: uS4, status: 'ACTIVE' },
          { id: mS5, institutionId: instId, userId: uS5, status: 'ACTIVE' },
          { id: mParAllow, institutionId: instId, userId: uParAllow, status: 'ACTIVE' },
          { id: mParDeny, institutionId: instId, userId: uParDeny, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: mPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mT2, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS2, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS3, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS4, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS5, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mParAllow, role: 'PARENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mParDeny, role: 'PARENT', isActive: true },
        ],
      });
      await tx.staffProfile.createMany({
        data: [
          { id: staffPrinId, institutionId: instId, membershipId: mPrin, employeeCode: `AP_${tag}`, designation: 'Principal' },
          { id: staffHodId, institutionId: instId, membershipId: mHod, employeeCode: `AH_${tag}`, designation: 'HOD CSE' },
          { id: staffT1Id, institutionId: instId, membershipId: mT1, employeeCode: `AT1_${tag}`, designation: 'Prof' },
          { id: staffT2Id, institutionId: instId, membershipId: mT2, employeeCode: `AT2_${tag}`, designation: 'Prof' },
        ],
      });
      await tx.department.create({
        data: { id: deptId, institutionId: instId, code: 'CSE', name: 'CSE', hodStaffId: staffHodId },
      });
      await tx.staffProfile.updateMany({
        where: { id: { in: [staffHodId, staffT1Id, staffT2Id] } },
        data: { departmentId: deptId },
      });
      await tx.studentProfile.createMany({
        data: [
          { id: stu1Id, institutionId: instId, membershipId: mS1, homeDepartmentId: deptId, admissionNumber: `A1_${tag}`, admissionYear: 2026 },
          { id: stu2Id, institutionId: instId, membershipId: mS2, homeDepartmentId: deptId, admissionNumber: `A2_${tag}`, admissionYear: 2026 },
          { id: stu3Id, institutionId: instId, membershipId: mS3, homeDepartmentId: deptId, admissionNumber: `A3_${tag}`, admissionYear: 2026 },
          { id: stu4Id, institutionId: instId, membershipId: mS4, homeDepartmentId: deptId, admissionNumber: `A4_${tag}`, admissionYear: 2026 },
          { id: stu5Id, institutionId: instId, membershipId: mS5, homeDepartmentId: deptId, admissionNumber: `A5_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.parentStudentLink.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, parentMembershipId: mParAllow, studentProfileId: stu1Id, relationshipType: 'FATHER', verificationStatus: 'VERIFIED', verificationSource: 'ADMIN_IMPORT', canViewAttendance: true, createdByUserId: uPrin, verifiedByUserId: uPrin, verifiedAt: new Date() },
          { id: generateUuidV7(), institutionId: instId, parentMembershipId: mParDeny, studentProfileId: stu1Id, relationshipType: 'MOTHER', verificationStatus: 'VERIFIED', verificationSource: 'ADMIN_IMPORT', canViewAttendance: false, createdByUserId: uPrin, verifiedByUserId: uPrin, verifiedAt: new Date() },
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
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu1Id, divisionId: divAId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu2Id, divisionId: divAId, rollNumber: '02', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu3Id, divisionId: divAId, rollNumber: '03', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu5Id, divisionId: divAId, rollNumber: '05', enrollmentStatus: 'ACTIVE' },
          // stu4 is in divB, NOT enrolled in offId (divA)
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu4Id, divisionId: divBId, rollNumber: '04', enrollmentStatus: 'ACTIVE' },
        ],
      });
      await tx.subject.create({ data: { id: subjId, institutionId: instId, departmentId: deptId, defaultCurriculumSemesterId: semId, code: 'CS101', name: 'DS', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 } });
      await tx.subjectOffering.create({ data: { id: offId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classId, divisionId: divAId, subjectId: subjId, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 } });
      await tx.subjectTeacher.create({ data: { id: generateUuidV7(), institutionId: instId, subjectOfferingId: offId, staffProfileId: staffT1Id, isPrimary: true, isActive: true } });
    });

    principalJwt = await loginMobile(`aprin.${tag}@a.test`, pwd);
    hodJwt = await loginMobile(`ahod.${tag}@a.test`, pwd);
    t1Jwt = await loginMobile(`at1.${tag}@a.test`, pwd);
    unassignedT2Jwt = await loginMobile(`at2.${tag}@a.test`, pwd);
    s1Jwt = await loginMobile(`as1.${tag}@a.test`, pwd);
    s2Jwt = await loginMobile(`as2.${tag}@a.test`, pwd);
    s3Jwt = await loginMobile(`as3.${tag}@a.test`, pwd);
    s4UnenrolledJwt = await loginMobile(`as4.${tag}@a.test`, pwd);
    parentAllowJwt = await loginMobile(`apa.${tag}@a.test`, pwd);
    parentDenyJwt = await loginMobile(`apd.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('executes full signed rotating QR attendance, replay/device protection, risk signals, lock finalization, maker-checker & HOD escalation corrections, and reports', async () => {
    const campusBssid = 'AA:BB:CC:11:22:33';
    // Register allowlisted Wi-Fi AP (keyed HMAC only; raw BSSID never persisted!)
    await request(app.getHttpServer())
      .post('/api/v1/attendance/wifi-aps')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({ departmentId: deptId, buildingName: 'Main', roomCode: 'CR-1', label: 'CR1 AP', bssid: campusBssid })
      .expect(201);

    // 1. Teacher T1 creates lecture session w/ geofence & Wi-Fi risk signals; unassigned T2 blocked -> 403
    await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${unassignedT2Jwt}`)
      .send({
        subjectOfferingId: offId,
        sessionDate: '2026-08-10',
        scheduledStartAt: '2026-08-10T04:30:00.000Z',
        scheduledEndAt: '2026-08-10T05:30:00.000Z',
      })
      .expect(403);

    const createSess = await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({
        subjectOfferingId: offId,
        sessionDate: '2026-08-10',
        scheduledStartAt: '2026-08-10T04:30:00.000Z',
        scheduledEndAt: '2026-08-10T05:30:00.000Z',
        topic: 'Trees & Graphs',
        roomNumber: 'CR-1',
        qrEnabled: true,
        qrRotationSeconds: 30,
        requireGeofence: true,
        geofenceLat: 19.076,
        geofenceLng: 72.8777,
        geofenceRadiusM: 100,
        requireWifiSignal: true,
      })
      .expect(201);
    const sess1Id = createSess.body.data.id as string;

    // 2. Start session -> emits QR seq=1
    const startRes = await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${sess1Id}/start`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({ qrWindowMinutes: 60 })
      .expect(200);
    const qrSeq1 = startRes.body.data.qrToken as string;
    expect(startRes.body.data.sequenceNo).toBe(1);
    expect(qrSeq1).toContain('.');

    // 3. Tampered QR rejected -> 422
    await request(app.getHttpServer())
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${s1Jwt}`)
      .send({ qrPayload: `${qrSeq1.slice(0, -4)}0000`, platform: 'ANDROID', deviceIdentifier: 'dev-s1' })
      .expect(422);

    // 4. Enrolled student S1 scans validly inside geofence + matching Wi-Fi -> 201 riskScore=0
    const s1Scan = await request(app.getHttpServer())
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${s1Jwt}`)
      .send({
        qrPayload: qrSeq1,
        platform: 'ANDROID',
        deviceIdentifier: 'dev-s1-unique',
        scanLat: 19.07605,
        scanLng: 72.87772,
        wifiBssid: campusBssid,
      })
      .expect(201);
    expect(s1Scan.body.data.status).toBe('PRESENT');
    expect(s1Scan.body.data.riskScore).toBe(0);
    expect(s1Scan.body.data.riskWarnings).toEqual([]);

    // Verify raw BSSID was NOT stored anywhere in wifi_bssid_hmac (must be 64-char HMAC!)
    const s1RecDb = await prisma.attendanceRecord.findUnique({ where: { id: s1Scan.body.data.recordId } });
    expect(s1RecDb?.wifiBssidHmac).toHaveLength(64);
    expect(s1RecDb?.wifiBssidHmac).not.toContain('AA:BB');

    // Duplicate scan by S1 -> 409 ALREADY_MARKED
    const dupScan = await request(app.getHttpServer())
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${s1Jwt}`)
      .send({ qrPayload: qrSeq1, platform: 'ANDROID', deviceIdentifier: 'dev-s1-unique' })
      .expect(409);
    expect(dupScan.body.error.code).toBe('ALREADY_MARKED');

    // Shared device conflict: S2 attempts scan using S1's hardware deviceIdentifier -> 409 ATTENDANCE_DEVICE_CONFLICT
    const devConflict = await request(app.getHttpServer())
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${s2Jwt}`)
      .send({
        qrPayload: qrSeq1,
        platform: 'ANDROID',
        deviceIdentifier: 'dev-s1-unique',
      })
      .expect(409);
    expect(devConflict.body.error.code).toBe('ATTENDANCE_DEVICE_CONFLICT');

    // S2 scans on own device far away + unrecognized Wi-Fi -> soft risk flags!
    const s2Scan = await request(app.getHttpServer())
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${s2Jwt}`)
      .send({
        qrPayload: qrSeq1,
        platform: 'WEB',
        deviceIdentifier: 'dev-s2-web',
        scanLat: 19.2, // ~14km away
        scanLng: 72.9,
        wifiBssid: '11:22:33:44:55:66',
      })
      .expect(201);
    expect(s2Scan.body.data.riskScore).toBe(85); // 45 geofence + 40 wifi
    expect(s2Scan.body.data.riskWarnings).toHaveLength(2);

    // Non-enrolled S4 blocked -> 403 NOT_ENROLLED
    const s4Fail = await request(app.getHttpServer())
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${s4UnenrolledJwt}`)
      .send({ qrPayload: qrSeq1, platform: 'ANDROID' })
      .expect(403);
    expect(s4Fail.body.error.code).toBe('NOT_ENROLLED');

    // 5. Rotate QR -> old qrSeq1 becomes rejected replay for S3!
    const rotRes = await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${sess1Id}/qr/rotate`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(200);
    expect(rotRes.body.data.sequenceNo).toBe(2);

    const replayFail = await request(app.getHttpServer())
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${s3Jwt}`)
      .send({ qrPayload: qrSeq1, platform: 'ANDROID' })
      .expect(422);
    expect(replayFail.body.error.code).toBe('QR_EXPIRED');

    // Teacher approves device exception for S3 -> 201 isDeviceException=true
    const devExRes = await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${sess1Id}/device-exceptions`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({ studentProfileId: stu3Id, status: 'LATE', reason: 'Phone battery dead, verified ID' })
      .expect(201);
    expect(devExRes.body.data.isDeviceException).toBe(true);
    expect(devExRes.body.data.status).toBe('LATE');

    // 6. Lock session -> unmarked S5 automatically finalized as ABSENT! Post-lock manual edit -> 409 SESSION_LOCKED
    const lockRes = await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${sess1Id}/lock`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({ finalizeAbsent: true })
      .expect(200);
    expect(lockRes.body.data.status).toBe('LOCKED');
    expect(lockRes.body.data.presentCount).toBe(2);
    expect(lockRes.body.data.lateCount).toBe(1);
    expect(lockRes.body.data.absentCount).toBe(1); // stu5

    await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${sess1Id}/manual`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({ entries: [{ studentProfileId: stu5Id, status: 'PRESENT' }] })
      .expect(409);

    // 7. Post-lock Correction + Maker-Checker + HOD Escalation to Principal!
    const s5Rec = await prisma.attendanceRecord.findFirstOrThrow({
      where: { institutionId: instId, lectureSessionId: sess1Id, studentProfileId: stu5Id },
    });

    const corrT1 = await request(app.getHttpServer())
      .post('/api/v1/attendance/corrections')
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({
        attendanceRecordId: s5Rec.id,
        requestedStatus: 'PRESENT',
        correctionCategory: 'TECHNICAL_SCAN_ISSUE',
        reason: 'Verified physical presence on camera',
      })
      .expect(201);
    const corr1Id = corrT1.body.data.id as string;
    expect(corrT1.body.data.escalatedToPrincipal).toBe(false);

    // HOD reviews & approves T1 correction -> S5 becomes PRESENT
    const hodRev = await request(app.getHttpServer())
      .post(`/api/v1/attendance/corrections/${corr1Id}/review`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({ decision: 'APPROVED', reviewRemarks: 'Confirmed register' })
      .expect(200);
    expect(hodRev.body.data.attendanceRecord.status).toBe('PRESENT');

    // Second locked session where HOD submits correction -> escalates to Principal!
    const sess2 = await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${t1Jwt}`)
      .send({
        subjectOfferingId: offId,
        sessionDate: '2026-08-11',
        scheduledStartAt: '2026-08-11T04:30:00.000Z',
        scheduledEndAt: '2026-08-11T05:30:00.000Z',
      })
      .expect(201);
    const sess2Id = sess2.body.data.id as string;
    await request(app.getHttpServer()).post(`/api/v1/attendance/sessions/${sess2Id}/start`).set('Authorization', `Bearer ${t1Jwt}`).send({}).expect(200);
    await request(app.getHttpServer()).post(`/api/v1/attendance/sessions/${sess2Id}/lock`).set('Authorization', `Bearer ${t1Jwt}`).send({}).expect(200);

    const s5Sess2Rec = await prisma.attendanceRecord.findFirstOrThrow({
      where: { institutionId: instId, lectureSessionId: sess2Id, studentProfileId: stu5Id },
    });

    const hodCorr = await request(app.getHttpServer())
      .post('/api/v1/attendance/corrections')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        attendanceRecordId: s5Sess2Rec.id,
        requestedStatus: 'EXCUSED',
        correctionCategory: 'ON_DUTY_EVENT',
        reason: 'Represented university at robotics finals',
      })
      .expect(201);
    expect(hodCorr.body.data.escalatedToPrincipal).toBe(true);

    // Same HOD cannot self-approve -> 403 SELF_APPROVAL_FORBIDDEN
    const selfRev = await request(app.getHttpServer())
      .post(`/api/v1/attendance/corrections/${hodCorr.body.data.id}/review`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({ decision: 'APPROVED' })
      .expect(403);
    expect(selfRev.body.error.code).toBe('SELF_APPROVAL_FORBIDDEN');

    // Independent Principal approves escalated HOD correction -> 200
    await request(app.getHttpServer())
      .post(`/api/v1/attendance/corrections/${hodCorr.body.data.id}/review`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ decision: 'APPROVED', reviewRemarks: 'Approved on OD certificate' })
      .expect(200);

    // 8. Reports & Parent visibility enforcement
    const regRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/offerings/${offId}/register`)
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(200);
    expect(regRes.body.data.sessions).toHaveLength(2);
    expect(regRes.body.data.students).toHaveLength(4);
    const s1Row = regRes.body.data.students.find((s: { studentProfileId: string }) => s.studentProfileId === stu1Id);
    expect(s1Row.percentage).toBe(50); // attended 1 of 2 locked sessions -> defaulter
    expect(s1Row.isDefaulter).toBe(true);

    await request(app.getHttpServer())
      .get(`/api/v1/attendance/students/${stu1Id}/summary`)
      .set('Authorization', `Bearer ${parentDenyJwt}`)
      .expect(403);

    const parAllowRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/students/${stu1Id}/summary`)
      .set('Authorization', `Bearer ${parentAllowJwt}`)
      .expect(200);
    expect(parAllowRes.body.data.overallPercentage).toBe(50);
    expect(parAllowRes.body.data.isOverallBelowThreshold).toBe(true);
  });
});
