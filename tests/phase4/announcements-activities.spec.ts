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

describe('Phase 4 Modules 1 & 2 — AnnouncementsModule & ActivitiesModule', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let instBId: string;
  let deptCseId: string;
  let deptMechId: string;
  let stTeacherId: string;
  let stu1Id: string;
  let stu2Id: string;

  let prinJwt: string;
  let hodJwt: string;
  let teacherJwt: string;
  let stu1Jwt: string;
  let stu2Jwt: string;
  let mechStuJwt: string;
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

    const pwd = 'Campus#Life2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    instBId = generateUuidV7();
    deptCseId = generateUuidV7();
    deptMechId = generateUuidV7();
    const yearId = generateUuidV7();
    const termId = generateUuidV7();
    const semId = generateUuidV7();
    const clsId = generateUuidV7();
    const divId = generateUuidV7();

    const uPrin = generateUuidV7();
    const uHod = generateUuidV7();
    const uTch = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const uMech = generateUuidV7();
    const uP1 = generateUuidV7();
    const uOther = generateUuidV7();

    const mPrin = generateUuidV7();
    const mHod = generateUuidV7();
    const mTch = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const mMech = generateUuidV7();
    const mP1 = generateUuidV7();
    const mOther = generateUuidV7();

    const stHodId = generateUuidV7();
    stTeacherId = generateUuidV7();
    stu1Id = generateUuidV7();
    stu2Id = generateUuidV7();
    const stuMechId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          { id: instId, code: `CLA_${tag}`, name: 'Campus Life A', subdomain: `cla-${tag}`.replace(/_/g, '-') },
          { id: instBId, code: `CLB_${tag}`, name: 'Campus Life B', subdomain: `clb-${tag}`.replace(/_/g, '-') },
        ],
      });

      await tx.user.createMany({
        data: [
          { id: uPrin, email: `cprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'CL', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uHod, email: `chod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'CL', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uTch, email: `ctch.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Tch', lastName: 'CL', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `cs1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `cs2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uMech, email: `cmech.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'Mech', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uP1, email: `cp1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Par', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uOther, email: `coth.${tag}@b.test`, passwordHash: pwdHash, firstName: 'Other', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });

      await tx.institutionMembership.createMany({
        data: [
          { id: mPrin, institutionId: instId, userId: uPrin, status: 'ACTIVE' },
          { id: mHod, institutionId: instId, userId: uHod, status: 'ACTIVE' },
          { id: mTch, institutionId: instId, userId: uTch, status: 'ACTIVE' },
          { id: mS1, institutionId: instId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instId, userId: uS2, status: 'ACTIVE' },
          { id: mMech, institutionId: instId, userId: uMech, status: 'ACTIVE' },
          { id: mP1, institutionId: instId, userId: uP1, status: 'ACTIVE' },
          { id: mOther, institutionId: instBId, userId: uOther, status: 'ACTIVE' },
        ],
      });

      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: mPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mTch, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mS2, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mMech, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: mP1, role: 'PARENT', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: mOther, role: 'PRINCIPAL', isActive: true },
        ],
      });

      await tx.staffProfile.createMany({
        data: [
          { id: stHodId, institutionId: instId, membershipId: mHod, employeeCode: `CLH_${tag}`, designation: 'HOD' },
          { id: stTeacherId, institutionId: instId, membershipId: mTch, employeeCode: `CLT_${tag}`, designation: 'Lecturer' },
        ],
      });

      await tx.department.createMany({
        data: [
          { id: deptCseId, institutionId: instId, code: 'CSE', name: 'CSE', hodStaffId: stHodId },
          { id: deptMechId, institutionId: instId, code: 'MECH', name: 'MECH' },
        ],
      });
      await tx.staffProfile.update({ where: { id: stHodId }, data: { departmentId: deptCseId } });
      await tx.staffProfile.update({ where: { id: stTeacherId }, data: { departmentId: deptCseId } });

      await tx.studentProfile.createMany({
        data: [
          { id: stu1Id, institutionId: instId, membershipId: mS1, homeDepartmentId: deptCseId, admissionNumber: `CL1_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
          { id: stu2Id, institutionId: instId, membershipId: mS2, homeDepartmentId: deptCseId, admissionNumber: `CL2_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
          { id: stuMechId, institutionId: instId, membershipId: mMech, homeDepartmentId: deptMechId, admissionNumber: `CLM_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
        ],
      });

      await tx.parentStudentLink.create({
        data: {
          id: generateUuidV7(),
          institutionId: instId,
          parentMembershipId: mP1,
          studentProfileId: stu1Id,
          relationshipType: 'MOTHER',
          verificationStatus: 'VERIFIED',
          verificationSource: 'ADMIN_IMPORT',
          createdByUserId: uPrin,
          verifiedByUserId: uPrin,
          verifiedAt: new Date(),
        },
      });

      await tx.academicYear.create({ data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true } });
      await tx.academicTerm.create({ data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-20'), status: 'ACTIVE', isCurrent: true } });
      await tx.curriculumSemester.create({ data: { id: semId, institutionId: instId, semesterNumber: 1, code: 'S1', name: 'Sem 1', yearLevel: 1 } });
      await tx.academicClass.create({ data: { id: clsId, institutionId: instId, departmentId: deptCseId, code: 'FE-CSE', name: 'FE CSE', yearLevel: 1 } });
      await tx.division.create({ data: { id: divId, institutionId: instId, academicYearId: yearId, classId: clsId, name: 'A' } });
      await tx.studentEnrollment.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu1Id, divisionId: divId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu2Id, divisionId: divId, rollNumber: '02', enrollmentStatus: 'ACTIVE' },
        ],
      });
    });

    prinJwt = await loginMobile(`cprin.${tag}@a.test`, pwd);
    hodJwt = await loginMobile(`chod.${tag}@a.test`, pwd);
    teacherJwt = await loginMobile(`ctch.${tag}@a.test`, pwd);
    stu1Jwt = await loginMobile(`cs1.${tag}@a.test`, pwd);
    stu2Jwt = await loginMobile(`cs2.${tag}@a.test`, pwd);
    mechStuJwt = await loginMobile(`cmech.${tag}@a.test`, pwd);
    parent1Jwt = await loginMobile(`cp1.${tag}@a.test`, pwd);
    otherInstJwt = await loginMobile(`coth.${tag}@b.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces scoped announcements audience & notifications and atomic activity waitlist promotion', async () => {
    // 1. Teacher cannot broadcast INSTITUTION announcement -> 403
    await request(app.getHttpServer())
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        title: 'Unauthorized Campus Broadcast',
        body: 'Should be rejected',
        category: 'GENERAL',
        audienceScope: 'INSTITUTION',
      })
      .expect(403);

    // 2. HOD creates & publishes CSE DEPARTMENT announcement
    const cseAnnRes = await request(app.getHttpServer())
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        title: 'CSE Lab Viva Schedule',
        summary: 'Applies to CSE students only',
        body: 'Report to Lab 2 at 09:00 AM.',
        category: 'ACADEMIC',
        priority: 'HIGH',
        audienceScope: 'DEPARTMENT',
        targets: [{ departmentId: deptCseId }],
        isPinned: true,
      })
      .expect(201);
    const cseAnnId = cseAnnRes.body.data.id as string;

    // Draft hidden from CSE student -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/announcements/${cseAnnId}`)
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(403);

    const pubRes = await request(app.getHttpServer())
      .post(`/api/v1/announcements/${cseAnnId}/publish`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .expect(200);
    expect(pubRes.body.data.status).toBe('PUBLISHED');
    expect(pubRes.body.data.notifiedRecipientsCount).toBeGreaterThanOrEqual(3);

    // CSE student & Parent1 see it in personalized feed; MECH student does NOT!
    const cseFeed = await request(app.getHttpServer())
      .get('/api/v1/announcements/feed')
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(200);
    expect(cseFeed.body.data.items.some((a: any) => a.id === cseAnnId)).toBe(true);

    const parentFeed = await request(app.getHttpServer())
      .get('/api/v1/announcements/feed')
      .set('Authorization', `Bearer ${parent1Jwt}`)
      .expect(200);
    expect(parentFeed.body.data.items.some((a: any) => a.id === cseAnnId)).toBe(true);

    const mechFeed = await request(app.getHttpServer())
      .get('/api/v1/announcements/feed')
      .set('Authorization', `Bearer ${mechStuJwt}`)
      .expect(200);
    expect(mechFeed.body.data.items.some((a: any) => a.id === cseAnnId)).toBe(false);

    // Tenant isolation
    await request(app.getHttpServer())
      .get(`/api/v1/announcements/${cseAnnId}`)
      .set('Authorization', `Bearer ${otherInstJwt}`)
      .expect(404);

    // 3. Activities capacity = 1 -> Student1 REGISTERED, Student2 WAITLISTED, Student1 cancels -> Student2 auto-promoted!
    const actRes = await request(app.getHttpServer())
      .post('/api/v1/activities')
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        departmentId: deptCseId,
        coordinatorStaffId: stTeacherId,
        title: 'AI Security Workshop',
        description: 'Hands-on security engineering lab',
        activityCategory: 'WORKSHOP',
        venue: 'Seminar Hall 1',
        startAt: '2026-11-10T10:00:00.000Z',
        endAt: '2026-11-10T13:00:00.000Z',
        maxParticipants: 1,
      })
      .expect(201);
    const actId = actRes.body.data.id as string;

    // Draft hidden from student
    await request(app.getHttpServer())
      .get(`/api/v1/activities/${actId}`)
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/activities/${actId}/status`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ status: 'REGISTRATION_OPEN' })
      .expect(200);

    const r1 = await request(app.getHttpServer())
      .post(`/api/v1/activities/${actId}/register`)
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(201);
    expect(r1.body.data.status).toBe('REGISTERED');

    const r2 = await request(app.getHttpServer())
      .post(`/api/v1/activities/${actId}/register`)
      .set('Authorization', `Bearer ${stu2Jwt}`)
      .expect(201);
    expect(r2.body.data.status).toBe('WAITLISTED');
    const reg2Id = r2.body.data.registration.id as string;

    // Student 1 cancels -> Student 2 automatically promoted!
    const cancelRes = await request(app.getHttpServer())
      .delete(`/api/v1/activities/${actId}/register`)
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(200);
    expect(cancelRes.body.data.promotedRegistrationId).toBe(reg2Id);

    // Verify Stu2 is now REGISTERED and teacher can mark participation & certificate
    const regList = await request(app.getHttpServer())
      .get(`/api/v1/activities/${actId}/registrations?status=REGISTERED`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .expect(200);
    expect(regList.body.data.items.length).toBe(1);
    expect(regList.body.data.items[0].studentProfileId).toBe(stu2Id);

    const markRes = await request(app.getHttpServer())
      .patch(`/api/v1/activities/${actId}/registrations/${reg2Id}/participation`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        attendanceStatus: 'ATTENDED',
        participationRole: 'WINNER',
        achievementNote: '1st Place Prototype',
        certificateNumber: `CERT-${tag}`,
      })
      .expect(200);
    expect(markRes.body.data.attendanceStatus).toBe('ATTENDED');
    expect(markRes.body.data.certificateNumber).toBe(`CERT-${tag}`);

    await request(app.getHttpServer())
      .post(`/api/v1/announcements/${cseAnnId}/archive`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
  });
});
