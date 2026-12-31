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

describe('Phase 2 Module 6 — TimetableModule (/api/v1/timetable & /calendar-events)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptCseId: string;
  let yearId: string;
  let termId: string;
  let divAId: string;
  let offeringDsDivId: string;
  let offeringAlgoDivId: string;
  let offeringBatch1Id: string;
  let offeringBatch2Id: string;
  let staffT1Id: string;
  let staffT2Id: string;
  let staffSubId: string;
  let stuId: string;
  let otherStuId: string;

  let principalJwt: string;
  let hodCseJwt: string;
  let t1Jwt: string;
  let studentJwt: string;
  let verifiedParentJwt: string;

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

    const pwd = 'Time#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptCseId = generateUuidV7();
    yearId = generateUuidV7();
    termId = generateUuidV7();
    const semId = generateUuidV7();
    const classCseId = generateUuidV7();
    divAId = generateUuidV7();
    const batch1Id = generateUuidV7();
    const batch2Id = generateUuidV7();
    const subj1Id = generateUuidV7();
    const subj2Id = generateUuidV7();
    const subjLabId = generateUuidV7();
    offeringDsDivId = generateUuidV7();
    offeringAlgoDivId = generateUuidV7();
    offeringBatch1Id = generateUuidV7();
    offeringBatch2Id = generateUuidV7();

    const userPrin = generateUuidV7();
    const userHod = generateUuidV7();
    const userT1 = generateUuidV7();
    const userT2 = generateUuidV7();
    const userSub = generateUuidV7();
    const userStu = generateUuidV7();
    const userOtherStu = generateUuidV7();
    const userParent = generateUuidV7();

    const memPrin = generateUuidV7();
    const memHod = generateUuidV7();
    const memT1 = generateUuidV7();
    const memT2 = generateUuidV7();
    const memSub = generateUuidV7();
    const memStu = generateUuidV7();
    const memOtherStu = generateUuidV7();
    const memParent = generateUuidV7();

    const staffHodId = generateUuidV7();
    staffT1Id = generateUuidV7();
    staffT2Id = generateUuidV7();
    staffSubId = generateUuidV7();
    stuId = generateUuidV7();
    otherStuId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: {
          id: instId,
          code: `TT_${tag}`,
          name: 'Timetable Institute',
          subdomain: `tt-${tag}`.replace(/_/g, '-'),
          timezone: 'Asia/Kolkata',
        },
      });
      await tx.user.createMany({
        data: [
          { id: userPrin, email: `tprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'TT', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userHod, email: `thod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'TT', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT1, email: `tt1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Teacher', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userT2, email: `tt2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Teacher', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userSub, email: `tsub.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Sub', lastName: 'Staff', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userStu, email: `tstu.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Student', lastName: 'A1', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userOtherStu, email: `tostu.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Other', lastName: 'Stu', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userParent, email: `tpar.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Parent', lastName: 'A1', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memPrin, institutionId: instId, userId: userPrin, status: 'ACTIVE' },
          { id: memHod, institutionId: instId, userId: userHod, status: 'ACTIVE' },
          { id: memT1, institutionId: instId, userId: userT1, status: 'ACTIVE' },
          { id: memT2, institutionId: instId, userId: userT2, status: 'ACTIVE' },
          { id: memSub, institutionId: instId, userId: userSub, status: 'ACTIVE' },
          { id: memStu, institutionId: instId, userId: userStu, status: 'ACTIVE' },
          { id: memOtherStu, institutionId: instId, userId: userOtherStu, status: 'ACTIVE' },
          { id: memParent, institutionId: instId, userId: userParent, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: memPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memT1, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memT2, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memSub, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memStu, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memOtherStu, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memParent, role: 'PARENT', isActive: true },
        ],
      });
      await tx.staffProfile.createMany({
        data: [
          { id: staffHodId, institutionId: instId, membershipId: memHod, employeeCode: `THOD_${tag}`, designation: 'HOD' },
          { id: staffT1Id, institutionId: instId, membershipId: memT1, employeeCode: `TT1_${tag}`, designation: 'Prof' },
          { id: staffT2Id, institutionId: instId, membershipId: memT2, employeeCode: `TT2_${tag}`, designation: 'Prof' },
          { id: staffSubId, institutionId: instId, membershipId: memSub, employeeCode: `TSUB_${tag}`, designation: 'Visiting Prof' },
        ],
      });
      await tx.department.create({
        data: { id: deptCseId, institutionId: instId, code: 'CSE', name: 'Computer Science', hodStaffId: staffHodId },
      });
      await tx.staffProfile.updateMany({
        where: { id: { in: [staffHodId, staffT1Id, staffT2Id, staffSubId] } },
        data: { departmentId: deptCseId },
      });
      await tx.studentProfile.createMany({
        data: [
          { id: stuId, institutionId: instId, membershipId: memStu, homeDepartmentId: deptCseId, admissionNumber: `TS1_${tag}`, admissionYear: 2026 },
          { id: otherStuId, institutionId: instId, membershipId: memOtherStu, homeDepartmentId: deptCseId, admissionNumber: `TS2_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.parentStudentLink.create({
        data: {
          id: generateUuidV7(),
          institutionId: instId,
          parentMembershipId: memParent,
          studentProfileId: stuId,
          relationshipType: 'MOTHER',
          isPrimaryContact: true,
          verificationStatus: 'VERIFIED',
          verificationSource: 'ADMIN_IMPORT',
          createdByUserId: userPrin,
          verifiedByUserId: userPrin,
          verifiedAt: new Date(),
        },
      });
      await tx.academicYear.create({
        data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.academicTerm.create({
        data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd 2026', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-15'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.curriculumSemester.create({
        data: { id: semId, institutionId: instId, semesterNumber: 3, code: 'SEM3', name: 'Semester 3', yearLevel: 2 },
      });
      await tx.academicClass.create({
        data: { id: classCseId, institutionId: instId, departmentId: deptCseId, code: 'SE-CSE', name: 'SE CSE', yearLevel: 2 },
      });
      await tx.division.create({
        data: { id: divAId, institutionId: instId, academicYearId: yearId, classId: classCseId, name: 'A' },
      });
      await tx.divisionBatch.createMany({
        data: [
          { id: batch1Id, institutionId: instId, academicYearId: yearId, divisionId: divAId, code: 'B1', name: 'Batch 1' },
          { id: batch2Id, institutionId: instId, academicYearId: yearId, divisionId: divAId, code: 'B2', name: 'Batch 2' },
        ],
      });
      await tx.studentEnrollment.create({
        data: {
          id: generateUuidV7(),
          institutionId: instId,
          academicYearId: yearId,
          academicTermId: termId,
          curriculumSemesterId: semId,
          studentProfileId: stuId,
          divisionId: divAId,
          divisionBatchId: batch1Id,
          rollNumber: '01',
          enrollmentStatus: 'ACTIVE',
        },
      });
      await tx.subject.createMany({
        data: [
          { id: subj1Id, institutionId: instId, departmentId: deptCseId, defaultCurriculumSemesterId: semId, code: 'CS301', name: 'Data Structures', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 },
          { id: subj2Id, institutionId: instId, departmentId: deptCseId, defaultCurriculumSemesterId: semId, code: 'CS302', name: 'Algorithms', subjectType: 'THEORY', credits: 4, defaultMaxMarks: 100, defaultPassingMarks: 40 },
          { id: subjLabId, institutionId: instId, departmentId: deptCseId, defaultCurriculumSemesterId: semId, code: 'CS303L', name: 'DS Lab', subjectType: 'PRACTICAL', credits: 2, defaultMaxMarks: 50, defaultPassingMarks: 20 },
        ],
      });
      await tx.subjectOffering.createMany({
        data: [
          { id: offeringDsDivId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classCseId, divisionId: divAId, subjectId: subj1Id, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 },
          { id: offeringAlgoDivId, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classCseId, divisionId: divAId, subjectId: subj2Id, offeringScope: 'DIVISION', maxMarks: 100, passingMarks: 40 },
          { id: offeringBatch1Id, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classCseId, divisionId: divAId, divisionBatchId: batch1Id, subjectId: subjLabId, offeringScope: 'DIVISION_BATCH', maxMarks: 50, passingMarks: 20 },
          { id: offeringBatch2Id, institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, academicClassId: classCseId, divisionId: divAId, divisionBatchId: batch2Id, subjectId: subjLabId, offeringScope: 'DIVISION_BATCH', maxMarks: 50, passingMarks: 20 },
        ],
      });
    });

    principalJwt = await loginMobile(`tprin.${tag}@a.test`, pwd);
    hodCseJwt = await loginMobile(`thod.${tag}@a.test`, pwd);
    t1Jwt = await loginMobile(`tt1.${tag}@a.test`, pwd);
    studentJwt = await loginMobile(`tstu.${tag}@a.test`, pwd);
    verifiedParentJwt = await loginMobile(`tpar.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces timetable conflict checks, allows parallel batch labs, honors holidays/exceptions in generate-sessions, and scopes my-schedule', async () => {
    // 1. HOD schedules Monday 09:00-10:00 in CR-101 for T1 & DS Division A
    const dsSlotRes = await request(app.getHttpServer())
      .post('/api/v1/timetable/slots')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        subjectOfferingId: offeringDsDivId,
        staffProfileId: staffT1Id,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        roomCode: 'CR-101',
        sessionType: 'REGULAR',
        effectiveFrom: '2026-07-06',
        effectiveTo: '2026-08-31',
      })
      .expect(201);
    const dsSlotId = dsSlotRes.body.data.id as string;

    // 2. Teacher conflict (same T1 at 09:30-10:30 even in different room / batch) -> 409 TEACHER_CONFLICT
    const tConflict = await request(app.getHttpServer())
      .post('/api/v1/timetable/slots')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        subjectOfferingId: offeringBatch1Id,
        staffProfileId: staffT1Id,
        dayOfWeek: 1,
        startTime: '09:30',
        endTime: '10:30',
        roomCode: 'LAB-1',
        sessionType: 'PRACTICAL',
        effectiveFrom: '2026-07-06',
        effectiveTo: '2026-08-31',
      })
      .expect(409);
    expect(tConflict.body.error.code).toBe('TIMETABLE_CONFLICT');
    expect(tConflict.body.error.details[0].code).toBe('TEACHER_CONFLICT');

    // 3. Room conflict (T2 in same CR-101 at 09:00-10:00) -> 409 ROOM_CONFLICT
    const rConflict = await request(app.getHttpServer())
      .post('/api/v1/timetable/slots')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        subjectOfferingId: offeringBatch2Id,
        staffProfileId: staffT2Id,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        roomCode: 'cr-101',
        sessionType: 'PRACTICAL',
        effectiveFrom: '2026-07-06',
        effectiveTo: '2026-08-31',
      })
      .expect(409);
    expect(rConflict.body.error.details[0].code).toBe('ROOM_CONFLICT');

    // 4. Division conflict (T2 teaching Division A Algo at 09:00-10:00 in CR-102) -> 409 DIVISION_CONFLICT
    const dConflict = await request(app.getHttpServer())
      .post('/api/v1/timetable/slots')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        subjectOfferingId: offeringAlgoDivId,
        staffProfileId: staffT2Id,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        roomCode: 'CR-102',
        sessionType: 'REGULAR',
        effectiveFrom: '2026-07-06',
        effectiveTo: '2026-08-31',
      })
      .expect(409);
    expect(dConflict.body.error.details[0].code).toBe('DIVISION_CONFLICT');

    // 5. Parallel practical batches B1 (T1, LAB-1) & B2 (T2, LAB-2) on Tuesday 10:00-12:00 SUCCEED
    const b1Res = await request(app.getHttpServer())
      .post('/api/v1/timetable/slots')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        subjectOfferingId: offeringBatch1Id,
        staffProfileId: staffT1Id,
        dayOfWeek: 2,
        startTime: '10:00',
        endTime: '12:00',
        roomCode: 'LAB-1',
        sessionType: 'PRACTICAL',
        effectiveFrom: '2026-07-06',
        effectiveTo: '2026-08-31',
      })
      .expect(201);
    const b1SlotId = b1Res.body.data.id as string;

    await request(app.getHttpServer())
      .post('/api/v1/timetable/slots')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        subjectOfferingId: offeringBatch2Id,
        staffProfileId: staffT2Id,
        dayOfWeek: 2,
        startTime: '10:00',
        endTime: '12:00',
        roomCode: 'LAB-2',
        sessionType: 'PRACTICAL',
        effectiveFrom: '2026-07-06',
        effectiveTo: '2026-08-31',
      })
      .expect(201);

    // 6. Calendar holiday on Monday 2026-07-13 (HOD cannot create inst-wide -> 403; Principal creates -> 201)
    await request(app.getHttpServer())
      .post('/api/v1/calendar-events')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: termId,
        title: 'Founders Day',
        eventDate: '2026-07-13',
        eventType: 'HOLIDAY',
        blocksRegularLectures: true,
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/calendar-events')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        academicYearId: yearId,
        academicTermId: termId,
        title: 'Founders Day',
        eventDate: '2026-07-13',
        eventType: 'HOLIDAY',
        blocksRegularLectures: true,
      })
      .expect(201);

    // 7. Substitute T1 on Tuesday 2026-07-14 with staffSubId & CANCEL Tuesday 2026-07-07? Wait substitute 2026-07-07 & check!
    await request(app.getHttpServer())
      .post('/api/v1/timetable/exceptions')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        timetableSlotId: b1SlotId,
        exceptionDate: '2026-07-07',
        exceptionType: 'SUBSTITUTED',
        substituteStaffId: staffSubId,
        newRoomCode: 'LAB-9',
        reason: 'Instructor attending workshop',
      })
      .expect(201);

    // Cancel Monday 2026-07-20
    await request(app.getHttpServer())
      .post('/api/v1/timetable/exceptions')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        timetableSlotId: dsSlotId,
        exceptionDate: '2026-07-20',
        exceptionType: 'CANCELLED',
        reason: 'Department symposium',
      })
      .expect(201);

    // 8. Generate sessions for 2026-07-06 .. 2026-07-20 (3 Mondays: 07-06 OK, 07-13 HOLIDAY, 07-20 CANCELLED; 2 Tuesdays: 07-07 SUBSTITUTED, 07-14 OK for B1 & B2)
    // Total created: DS(07-06) + B1(07-07 sub, 07-14) + B2(07-07, 07-14) = 5 sessions; 1 holiday; 1 cancelled!
    const genRes = await request(app.getHttpServer())
      .post('/api/v1/timetable/generate-sessions')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        fromDate: '2026-07-06',
        toDate: '2026-07-20',
      })
      .expect(200);

    expect(genRes.body.data.createdCount).toBe(5);
    expect(genRes.body.data.skippedHolidayCount).toBe(1);
    expect(genRes.body.data.skippedCancelledCount).toBe(1);

    // Idempotent second run creates 0 new sessions!
    const genRes2 = await request(app.getHttpServer())
      .post('/api/v1/timetable/generate-sessions')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        academicTermId: termId,
        fromDate: '2026-07-06',
        toDate: '2026-07-20',
      })
      .expect(200);
    expect(genRes2.body.data.createdCount).toBe(0);
    expect(genRes2.body.data.skippedExistingCount).toBe(5);

    // Verify 2026-07-07 B1 session used substitute staff & LAB-9 & 10:00 IST -> 04:30Z
    const subSession = await prisma.lectureSession.findFirst({
      where: {
        institutionId: instId,
        timetableSlotId: b1SlotId,
        sessionDate: new Date('2026-07-07T00:00:00.000Z'),
      },
    });
    expect(subSession?.conductedByStaffId).toBe(staffSubId);
    expect(subSession?.roomNumber).toBe('LAB-9');
    expect(subSession?.scheduledStartAt.toISOString()).toBe('2026-07-07T04:30:00.000Z');

    // 9. Student my-schedule sees B1 + DS (NOT B2!); Teacher T1 sees only own slots; Parent cannot query unlinked otherStuId -> 403
    const stuSched = await request(app.getHttpServer())
      .get('/api/v1/timetable/my-schedule?weekStartDate=2026-07-06')
      .set('Authorization', `Bearer ${studentJwt}`)
      .expect(200);
    const monEntries = stuSched.body.data.days[0].entries;
    const tueEntries = stuSched.body.data.days[1].entries;
    expect(monEntries).toHaveLength(1);
    expect(tueEntries).toHaveLength(1);
    expect(tueEntries[0].effectiveStatus).toBe('SUBSTITUTED');
    expect(tueEntries[0].effectiveRoomCode).toBe('LAB-9');

    await request(app.getHttpServer())
      .get(`/api/v1/timetable/my-schedule?weekStartDate=2026-07-06&studentProfileId=${otherStuId}`)
      .set('Authorization', `Bearer ${verifiedParentJwt}`)
      .expect(403);

    const parSched = await request(app.getHttpServer())
      .get(`/api/v1/timetable/my-schedule?weekStartDate=2026-07-06&studentProfileId=${stuId}`)
      .set('Authorization', `Bearer ${verifiedParentJwt}`)
      .expect(200);
    expect(parSched.body.data.days[0].entries).toHaveLength(1);

    const t1Sched = await request(app.getHttpServer())
      .get('/api/v1/timetable/my-schedule?weekStartDate=2026-07-06')
      .set('Authorization', `Bearer ${t1Jwt}`)
      .expect(200);
    expect(t1Sched.body.data.days[0].entries).toHaveLength(1);
    expect(t1Sched.body.data.days[1].entries).toHaveLength(1);
  });
});
