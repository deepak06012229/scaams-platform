import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ParentsService,
  PrismaService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 2 Module 9 — ParentsModule (/api/v1/parents & /parent-links)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instId: string;
  let deptCseId: string;
  let deptEceId: string;
  let memParentId: string;
  let memStu1Id: string;
  let stu1Id: string;
  let stu2Id: string;
  let stuEceId: string;
  let pendingLinkId: string;

  let principalJwt: string;
  let hodCseJwt: string;
  let parentJwt: string;
  let student1Jwt: string;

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

    const pwd = 'Par#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instId = generateUuidV7();
    deptCseId = generateUuidV7();
    deptEceId = generateUuidV7();
    const yearId = generateUuidV7();
    const termId = generateUuidV7();
    const semId = generateUuidV7();
    const classId = generateUuidV7();
    const divAId = generateUuidV7();

    const userPrin = generateUuidV7();
    const userHod = generateUuidV7();
    const userPar = generateUuidV7();
    const userS1 = generateUuidV7();
    const userS2 = generateUuidV7();
    const userSEce = generateUuidV7();

    const memPrin = generateUuidV7();
    const memHod = generateUuidV7();
    memParentId = generateUuidV7();
    memStu1Id = generateUuidV7();
    const memStu2Id = generateUuidV7();
    const memStuEceId = generateUuidV7();

    const staffHodId = generateUuidV7();
    stu1Id = generateUuidV7();
    stu2Id = generateUuidV7();
    stuEceId = generateUuidV7();
    pendingLinkId = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.create({
        data: { id: instId, code: `PAR_${tag}`, name: 'Parents College', subdomain: `par-${tag}`.replace(/_/g, '-') },
      });
      await tx.user.createMany({
        data: [
          { id: userPrin, email: `paprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'Par', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userHod, email: `pahod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'Par', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userPar, email: `papar.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Meenakshi', lastName: 'Nair', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userS1, email: `pas1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Riya', lastName: 'Nair', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userS2, email: `pas2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Kabir', lastName: 'Nair', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: userSEce, email: `pasece.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Dev', lastName: 'Ece', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: memPrin, institutionId: instId, userId: userPrin, status: 'ACTIVE' },
          { id: memHod, institutionId: instId, userId: userHod, status: 'ACTIVE' },
          { id: memParentId, institutionId: instId, userId: userPar, status: 'ACTIVE' },
          { id: memStu1Id, institutionId: instId, userId: userS1, status: 'ACTIVE' },
          { id: memStu2Id, institutionId: instId, userId: userS2, status: 'ACTIVE' },
          { id: memStuEceId, institutionId: instId, userId: userSEce, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instId, membershipId: memPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memParentId, role: 'PARENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memStu1Id, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memStu2Id, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instId, membershipId: memStuEceId, role: 'STUDENT', isActive: true },
        ],
      });
      await tx.staffProfile.create({
        data: { id: staffHodId, institutionId: instId, membershipId: memHod, employeeCode: `PHD_${tag}`, designation: 'HOD CSE' },
      });
      await tx.department.createMany({
        data: [
          { id: deptCseId, institutionId: instId, code: 'CSE', name: 'CSE', hodStaffId: staffHodId },
          { id: deptEceId, institutionId: instId, code: 'ECE', name: 'ECE' },
        ],
      });
      await tx.studentProfile.createMany({
        data: [
          { id: stu1Id, institutionId: instId, membershipId: memStu1Id, homeDepartmentId: deptCseId, admissionNumber: `PN1_${tag}`, admissionYear: 2026 },
          { id: stu2Id, institutionId: instId, membershipId: memStu2Id, homeDepartmentId: deptCseId, admissionNumber: `PN2_${tag}`, admissionYear: 2026 },
          { id: stuEceId, institutionId: instId, membershipId: memStuEceId, homeDepartmentId: deptEceId, admissionNumber: `PNE_${tag}`, admissionYear: 2026 },
        ],
      });
      await tx.academicYear.create({
        data: { id: yearId, institutionId: instId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.academicTerm.create({
        data: { id: termId, institutionId: instId, academicYearId: yearId, name: 'Odd 2026', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-20'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.curriculumSemester.create({
        data: { id: semId, institutionId: instId, semesterNumber: 1, code: 'SEM1', name: 'Sem 1', yearLevel: 1 },
      });
      await tx.academicClass.create({
        data: { id: classId, institutionId: instId, departmentId: deptCseId, code: 'FY-CSE', name: 'FY CSE', yearLevel: 1 },
      });
      await tx.division.create({
        data: { id: divAId, institutionId: instId, academicYearId: yearId, classId, name: 'A' },
      });
      await tx.studentEnrollment.create({
        data: { id: generateUuidV7(), institutionId: instId, academicYearId: yearId, academicTermId: termId, curriculumSemesterId: semId, studentProfileId: stu1Id, divisionId: divAId, rollNumber: '01', enrollmentStatus: 'ACTIVE' },
      });
      // Seed a PENDING invitation-style parent link for stu2Id
      await tx.parentStudentLink.create({
        data: {
          id: pendingLinkId,
          institutionId: instId,
          parentMembershipId: memParentId,
          studentProfileId: stu2Id,
          relationshipType: 'MOTHER',
          isPrimaryContact: false,
          verificationStatus: 'PENDING',
          verificationSource: 'INVITATION_CODE',
          createdByUserId: userPrin,
        },
      });
    });

    principalJwt = await loginMobile(`paprin.${tag}@a.test`, pwd);
    hodCseJwt = await loginMobile(`pahod.${tag}@a.test`, pwd);
    parentJwt = await loginMobile(`papar.${tag}@a.test`, pwd);
    student1Jwt = await loginMobile(`pas1.${tag}@a.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks self-link with SELF_LINK_FORBIDDEN, supports multi-child verified access & granular flags, verifies pending link, and revokes with immutable snapshot', async () => {
    // 1. Before verification, parent only sees 0 VERIFIED children
    const initChildren = await request(app.getHttpServer())
      .get('/api/v1/parents/children')
      .set('Authorization', `Bearer ${parentJwt}`)
      .expect(200);
    expect(initChildren.body.data).toHaveLength(0);

    // 2. Self-link blocked -> 422 SELF_LINK_FORBIDDEN
    const selfLink = await request(app.getHttpServer())
      .post('/api/v1/parent-links')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        parentMembershipId: memStu1Id,
        studentProfileId: stu1Id,
        relationshipType: 'OTHER',
      })
      .expect(422);
    expect(selfLink.body.error.code).toBe('SELF_LINK_FORBIDDEN');

    // 3. Principal admin-imports verified parent link for stu1Id; HOD blocked on admin import -> 403
    await request(app.getHttpServer())
      .post('/api/v1/parent-links')
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({
        parentMembershipId: memParentId,
        studentProfileId: stu1Id,
        relationshipType: 'MOTHER',
      })
      .expect(403);

    const link1Res = await request(app.getHttpServer())
      .post('/api/v1/parent-links')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        parentMembershipId: memParentId,
        studentProfileId: stu1Id,
        relationshipType: 'MOTHER',
        isPrimaryContact: true,
        canViewAttendance: true,
        canViewResults: false,
      })
      .expect(201);
    const link1Id = link1Res.body.data.id as string;

    // Update granular visibility permissions
    await request(app.getHttpServer())
      .patch(`/api/v1/parent-links/${link1Id}/permissions`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ canViewResults: true, canDownloadSubmissionFiles: true })
      .expect(200);

    // 4. HOD verifies pendingLinkId for CSE student stu2Id -> 200
    await request(app.getHttpServer())
      .post(`/api/v1/parent-links/${pendingLinkId}/verify`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ remarks: 'Verified ID card in dept office' })
      .expect(200);

    // Parent now sees BOTH children (multi-child!)
    const bothChildren = await request(app.getHttpServer())
      .get('/api/v1/parents/children')
      .set('Authorization', `Bearer ${parentJwt}`)
      .expect(200);
    expect(bothChildren.body.data).toHaveLength(2);
    expect(bothChildren.body.data[0].studentProfile.id).toBe(stu1Id);
    expect(bothChildren.body.data[0].enrollment.rollNumber).toBe('01');
    expect(bothChildren.body.data[0].permissions.canDownloadSubmissionFiles).toBe(true);

    // Helper check
    const parentsSvc = app.get(ParentsService);
    await expect(
      parentsSvc.assertParentChildAccess(instId, memParentId, stu1Id, 'canViewResults'),
    ).resolves.toBeTruthy();

    // Student sees only own parent links on GET /parent-links
    const stuLinks = await request(app.getHttpServer())
      .get('/api/v1/parent-links')
      .set('Authorization', `Bearer ${student1Jwt}`)
      .expect(200);
    expect(stuLinks.body.data).toHaveLength(1);
    expect(stuLinks.body.data[0].studentProfileId).toBe(stu1Id);

    // 5. HOD revokes link1Id -> immutable snapshot preserved & child disappears from /parents/children
    const revokeRes = await request(app.getHttpServer())
      .post(`/api/v1/parent-links/${link1Id}/revoke`)
      .set('Authorization', `Bearer ${hodCseJwt}`)
      .send({ reason: 'Guardian authorization withdrawn by legal order' })
      .expect(200);
    expect(revokeRes.body.data.verificationStatus).toBe('REVOKED');
    expect(revokeRes.body.data.revokedBySnapshot).toContain('pahod.');

    const afterRevokeChildren = await request(app.getHttpServer())
      .get('/api/v1/parents/children')
      .set('Authorization', `Bearer ${parentJwt}`)
      .expect(200);
    expect(afterRevokeChildren.body.data).toHaveLength(1);
    expect(afterRevokeChildren.body.data[0].studentProfile.id).toBe(stu2Id);

    // Re-verifying revoked link -> 422
    await request(app.getHttpServer())
      .post(`/api/v1/parent-links/${link1Id}/verify`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({})
      .expect(422);

    // Outbox alert enqueued
    const outboxRow = await prisma.outboxEvent.findFirst({
      where: { institutionId: instId, aggregateId: link1Id },
    });
    expect(outboxRow).toBeTruthy();
  });
});
