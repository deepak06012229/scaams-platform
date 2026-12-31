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

describe('Phase 3 Module 7 — ResultsModule (/api/v1/results)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instAId: string;
  let instBId: string;
  let termId: string;
  let semId: string;
  let examCycleId: string;
  let unvalSchemeId: string;
  let valSchemeId: string;
  let off1Id: string;
  let off2Id: string;
  let compCia1Id: string;
  let compEse1Id: string;
  let stu1Id: string;
  let stu2Id: string;

  let prinJwt: string;
  let cseHodJwt: string;
  let mathHodJwt: string;
  let teacherJwt: string;
  let stu1Jwt: string;
  let stu2Jwt: string;
  let parent1Jwt: string;
  let parent2NoResultsJwt: string;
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

    const pwd = 'Result#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instAId = generateUuidV7();
    instBId = generateUuidV7();
    const deptCseId = generateUuidV7();
    const deptMathId = generateUuidV7();
    const yearId = generateUuidV7();
    termId = generateUuidV7();
    semId = generateUuidV7();
    const classId = generateUuidV7();
    const divId = generateUuidV7();
    const subj1Id = generateUuidV7();
    const subj2Id = generateUuidV7();
    off1Id = generateUuidV7();
    off2Id = generateUuidV7();
    compCia1Id = generateUuidV7();
    compEse1Id = generateUuidV7();
    examCycleId = generateUuidV7();
    unvalSchemeId = generateUuidV7();
    valSchemeId = generateUuidV7();

    const uPrin = generateUuidV7();
    const uCseHod = generateUuidV7();
    const uMathHod = generateUuidV7();
    const uTeacher = generateUuidV7();
    const uS1 = generateUuidV7();
    const uS2 = generateUuidV7();
    const uP1 = generateUuidV7();
    const uP2 = generateUuidV7();
    const uOther = generateUuidV7();

    const mPrin = generateUuidV7();
    const mCseHod = generateUuidV7();
    const mMathHod = generateUuidV7();
    const mTeacher = generateUuidV7();
    const mS1 = generateUuidV7();
    const mS2 = generateUuidV7();
    const mP1 = generateUuidV7();
    const mP2 = generateUuidV7();
    const mOther = generateUuidV7();

    const stPrin = generateUuidV7();
    const stCseHod = generateUuidV7();
    const stMathHod = generateUuidV7();
    const stTeacher = generateUuidV7();
    stu1Id = generateUuidV7();
    stu2Id = generateUuidV7();

    const bands = [
      { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gradePoints: 0, isPassing: false },
      { grade: 'B', minPercentage: 40, maxPercentage: 69.99, gradePoints: 7, isPassing: true },
      { grade: 'O', minPercentage: 70, maxPercentage: 100, gradePoints: 10, isPassing: true },
    ];

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          { id: instAId, code: `RESA_${tag}`, name: 'Results Inst A', subdomain: `resa-${tag}`.replace(/_/g, '-') },
          { id: instBId, code: `RESB_${tag}`, name: 'Results Inst B', subdomain: `resb-${tag}`.replace(/_/g, '-') },
        ],
      });

      await tx.user.createMany({
        data: [
          { id: uPrin, email: `rprin.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'Res', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uCseHod, email: `rchod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Cse', lastName: 'Hod', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uMathHod, email: `rmhod.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Math', lastName: 'Hod', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uTeacher, email: `rtch.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Tch', lastName: 'Res', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS1, email: `rs1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uS2, email: `rs2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Stu', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uP1, email: `rp1.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Par', lastName: 'One', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uP2, email: `rp2.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Par', lastName: 'Two', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uOther, email: `rother.${tag}@b.test`, passwordHash: pwdHash, firstName: 'Other', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });

      await tx.institutionMembership.createMany({
        data: [
          { id: mPrin, institutionId: instAId, userId: uPrin, status: 'ACTIVE' },
          { id: mCseHod, institutionId: instAId, userId: uCseHod, status: 'ACTIVE' },
          { id: mMathHod, institutionId: instAId, userId: uMathHod, status: 'ACTIVE' },
          { id: mTeacher, institutionId: instAId, userId: uTeacher, status: 'ACTIVE' },
          { id: mS1, institutionId: instAId, userId: uS1, status: 'ACTIVE' },
          { id: mS2, institutionId: instAId, userId: uS2, status: 'ACTIVE' },
          { id: mP1, institutionId: instAId, userId: uP1, status: 'ACTIVE' },
          { id: mP2, institutionId: instAId, userId: uP2, status: 'ACTIVE' },
          { id: mOther, institutionId: instBId, userId: uOther, status: 'ACTIVE' },
        ],
      });

      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: mPrin, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mCseHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mCseHod, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mMathHod, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mTeacher, role: 'TEACHER', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mS1, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mS2, role: 'STUDENT', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mP1, role: 'PARENT', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mP2, role: 'PARENT', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: mOther, role: 'PRINCIPAL', isActive: true },
        ],
      });

      await tx.staffProfile.createMany({
        data: [
          { id: stPrin, institutionId: instAId, membershipId: mPrin, employeeCode: `RP_${tag}`, designation: 'Principal' },
          { id: stCseHod, institutionId: instAId, membershipId: mCseHod, employeeCode: `RCH_${tag}`, designation: 'CSE HOD' },
          { id: stMathHod, institutionId: instAId, membershipId: mMathHod, employeeCode: `RMH_${tag}`, designation: 'Math HOD' },
          { id: stTeacher, institutionId: instAId, membershipId: mTeacher, employeeCode: `RT_${tag}`, designation: 'Professor' },
        ],
      });

      await tx.department.createMany({
        data: [
          { id: deptCseId, institutionId: instAId, code: 'CSE', name: 'Computer Science', hodStaffId: stCseHod },
          { id: deptMathId, institutionId: instAId, code: 'MATH', name: 'Applied Mathematics', hodStaffId: stMathHod },
        ],
      });
      await tx.staffProfile.update({ where: { id: stCseHod }, data: { departmentId: deptCseId } });
      await tx.staffProfile.update({ where: { id: stMathHod }, data: { departmentId: deptMathId } });
      await tx.staffProfile.update({ where: { id: stTeacher }, data: { departmentId: deptCseId } });

      await tx.studentProfile.createMany({
        data: [
          { id: stu1Id, institutionId: instAId, membershipId: mS1, homeDepartmentId: deptCseId, admissionNumber: `RS1_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
          { id: stu2Id, institutionId: instAId, membershipId: mS2, homeDepartmentId: deptCseId, admissionNumber: `RS2_${tag}`, admissionYear: 2026, academicStatus: 'ACTIVE' },
        ],
      });

      await tx.parentStudentLink.createMany({
        data: [
          {
            id: generateUuidV7(),
            institutionId: instAId,
            parentMembershipId: mP1,
            studentProfileId: stu1Id,
            relationshipType: 'MOTHER',
            verificationStatus: 'VERIFIED',
            verificationSource: 'ADMIN_IMPORT',
            createdByUserId: uPrin,
            verifiedByUserId: uPrin,
            verifiedAt: new Date(),
            canViewResults: true,
          },
          {
            id: generateUuidV7(),
            institutionId: instAId,
            parentMembershipId: mP2,
            studentProfileId: stu2Id,
            relationshipType: 'FATHER',
            verificationStatus: 'VERIFIED',
            verificationSource: 'ADMIN_IMPORT',
            createdByUserId: uPrin,
            verifiedByUserId: uPrin,
            verifiedAt: new Date(),
            canViewResults: false,
          },
        ],
      });

      await tx.academicYear.create({
        data: { id: yearId, institutionId: instAId, name: '2026-27', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.academicTerm.create({
        data: { id: termId, institutionId: instAId, academicYearId: yearId, name: 'Sem 1', termType: 'ODD', termNumber: 1, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-20'), status: 'ACTIVE', isCurrent: true },
      });
      await tx.curriculumSemester.create({
        data: { id: semId, institutionId: instAId, code: 'S1', name: 'Semester 1', semesterNumber: 1, yearLevel: 1 },
      });
      await tx.academicClass.create({
        data: { id: classId, institutionId: instAId, departmentId: deptCseId, code: 'FE-CSE', name: 'First Year CSE', yearLevel: 1 },
      });
      await tx.division.create({
        data: { id: divId, institutionId: instAId, academicYearId: yearId, classId, name: 'A', maxCapacity: 60 },
      });
      await tx.subject.createMany({
        data: [
          { id: subj1Id, institutionId: instAId, departmentId: deptMathId, code: 'MTH101', name: 'Engineering Math', subjectType: 'THEORY', credits: 4 },
          { id: subj2Id, institutionId: instAId, departmentId: deptCseId, code: 'CS101', name: 'C Programming', subjectType: 'THEORY', credits: 3 },
        ],
      });

      await tx.gradingScheme.createMany({
        data: [
          {
            id: unvalSchemeId,
            institutionId: instAId,
            code: `UNVAL_${tag}`,
            name: 'Unvalidated Scheme',
            version: 1,
            scaleType: 'TEN_POINT_GPA',
            maxGradePoints: 10,
            passingPercentage: 40,
            gradeBands: bands,
            aggregationConfig: { sgpaFormulaType: 'CREDIT_WEIGHTED_AVG' },
            isFormulaValidated: false,
            effectiveFrom: new Date('2026-07-01'),
            isActive: true,
          },
          {
            id: valSchemeId,
            institutionId: instAId,
            code: `VAL_${tag}`,
            name: 'Validated CBCS Scheme',
            version: 1,
            scaleType: 'TEN_POINT_GPA',
            maxGradePoints: 10,
            passingPercentage: 40,
            gradeBands: bands,
            aggregationConfig: { sgpaFormulaType: 'CREDIT_WEIGHTED_AVG', gpaPrecision: 2 },
            isFormulaValidated: true,
            formulaValidatedByUserId: uPrin,
            formulaValidatedAt: new Date(),
            formulaValidationNotes: 'Verified',
            effectiveFrom: new Date('2026-07-01'),
            isActive: true,
          },
        ],
      });

      await tx.subjectOffering.createMany({
        data: [
          {
            id: off1Id,
            institutionId: instAId,
            academicYearId: yearId,
            academicTermId: termId,
            curriculumSemesterId: semId,
            subjectId: subj1Id,
            academicClassId: classId,
            divisionId: divId,
            offeringScope: 'DIVISION',
            maxMarks: 100,
            passingMarks: 40,
            gradingSchemeId: valSchemeId,
          },
          {
            id: off2Id,
            institutionId: instAId,
            academicYearId: yearId,
            academicTermId: termId,
            curriculumSemesterId: semId,
            subjectId: subj2Id,
            academicClassId: classId,
            divisionId: divId,
            offeringScope: 'DIVISION',
            maxMarks: 100,
            passingMarks: 40,
            gradingSchemeId: valSchemeId,
          },
        ],
      });

      await tx.subjectTeacher.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, subjectOfferingId: off1Id, staffProfileId: stTeacher, isPrimary: true, isActive: true },
          { id: generateUuidV7(), institutionId: instAId, subjectOfferingId: off2Id, staffProfileId: stCseHod, isPrimary: true, isActive: true },
        ],
      });

      await tx.studentEnrollment.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, academicYearId: yearId, studentProfileId: stu1Id, academicTermId: termId, curriculumSemesterId: semId, divisionId: divId, rollNumber: 'R1', enrollmentStatus: 'ACTIVE' },
          { id: generateUuidV7(), institutionId: instAId, academicYearId: yearId, studentProfileId: stu2Id, academicTermId: termId, curriculumSemesterId: semId, divisionId: divId, rollNumber: 'R2', enrollmentStatus: 'ACTIVE' },
        ],
      });

      await tx.subjectAssessmentComponent.createMany({
        data: [
          { id: compCia1Id, institutionId: instAId, subjectOfferingId: off1Id, componentType: 'INTERNAL', code: 'CIA', name: 'Internal', maxMarks: 40, minPassingMarks: 16, weightPercentage: 40, isMandatoryToPass: true, displayOrder: 1 },
          { id: compEse1Id, institutionId: instAId, subjectOfferingId: off1Id, componentType: 'EXTERNAL', code: 'ESE', name: 'End Sem', maxMarks: 60, minPassingMarks: 24, weightPercentage: 60, isMandatoryToPass: true, displayOrder: 2 },
        ],
      });

      await tx.examCycle.create({
        data: { id: examCycleId, institutionId: instAId, academicTermId: termId, defaultGradingSchemeId: valSchemeId, code: `FIN_${tag}`, name: 'Final Exam', examType: 'CONSOLIDATED', status: 'OPEN_FOR_SUBMISSION' },
      });
    });

    prinJwt = await loginMobile(`rprin.${tag}@a.test`, pwd);
    cseHodJwt = await loginMobile(`rchod.${tag}@a.test`, pwd);
    mathHodJwt = await loginMobile(`rmhod.${tag}@a.test`, pwd);
    teacherJwt = await loginMobile(`rtch.${tag}@a.test`, pwd);
    stu1Jwt = await loginMobile(`rs1.${tag}@a.test`, pwd);
    stu2Jwt = await loginMobile(`rs2.${tag}@a.test`, pwd);
    parent1Jwt = await loginMobile(`rp1.${tag}@a.test`, pwd);
    parent2NoResultsJwt = await loginMobile(`rp2.${tag}@a.test`, pwd);
    otherInstJwt = await loginMobile(`rother.${tag}@b.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('executes full L1/L2 & HOD-escalated approval, withholding privacy, post-lock corrections, and validated SGPA/CGPA publication', async () => {
    // 1. Batch 1: Math offering in CSE class -> approvingDept=CSE, subjectDept=MATH -> Teacher submits -> L1 CSE HOD -> L2 MATH HOD
    const b1Res = await request(app.getHttpServer())
      .post('/api/v1/results/batches')
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ examCycleId, subjectOfferingId: off1Id })
      .expect(201);
    const batch1Id = b1Res.body.data.id as string;
    expect(b1Res.body.data.requiresSubjectDeptReview).toBe(true);

    // Reject duplicate batch
    await request(app.getHttpServer())
      .post('/api/v1/results/batches')
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ examCycleId, subjectOfferingId: off1Id })
      .expect(409);

    // Reject component marks > max
    await request(app.getHttpServer())
      .put(`/api/v1/results/batches/${batch1Id}/marks`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        entries: [
          {
            studentProfileId: stu1Id,
            componentMarks: [{ assessmentComponentId: compCia1Id, marksObtained: 45 }],
          },
        ],
      })
      .expect(422);

    // Enter valid component marks for stu1 (80 = O, gp 10) and absent for stu2 (AB, gp 0)
    const marksRes = await request(app.getHttpServer())
      .put(`/api/v1/results/batches/${batch1Id}/marks`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        entries: [
          {
            studentProfileId: stu1Id,
            componentMarks: [
              { assessmentComponentId: compCia1Id, marksObtained: 32 },
              { assessmentComponentId: compEse1Id, marksObtained: 48 },
            ],
          },
          {
            studentProfileId: stu2Id,
            isAbsent: true,
          },
        ],
      })
      .expect(200);
    const s1Result = marksRes.body.data.studentResults.find((r: any) => r.studentProfileId === stu1Id);
    const s2Result = marksRes.body.data.studentResults.find((r: any) => r.studentProfileId === stu2Id);
    expect(s1Result.totalMarksObtained).toBe(80);
    expect(s1Result.grade).toBe('O');
    expect(s1Result.gradePoints).toBe(10);
    expect(s2Result.isAbsent).toBe(true);
    expect(s2Result.totalMarksObtained).toBeNull();

    await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch1Id}/submit`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ remarks: 'Marks finalized' })
      .expect(200);

    // Wrong dept HOD (MATH) cannot do L1 (which belongs to CSE approving dept)
    await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch1Id}/review-l1`)
      .set('Authorization', `Bearer ${mathHodJwt}`)
      .send({ decision: 'APPROVE' })
      .expect(403);

    // CSE HOD L1 approve -> PENDING_SECONDARY_REVIEW
    const l1Res = await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch1Id}/review-l1`)
      .set('Authorization', `Bearer ${cseHodJwt}`)
      .send({ decision: 'APPROVE', remarks: 'Dept verified' })
      .expect(200);
    expect(l1Res.body.data.status).toBe('PENDING_SECONDARY_REVIEW');

    // MATH HOD L2 approve -> APPROVED
    const l2Res = await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch1Id}/review-l2`)
      .set('Authorization', `Bearer ${mathHodJwt}`)
      .send({ decision: 'APPROVE', remarks: 'Subject verified' })
      .expect(200);
    expect(l2Res.body.data.status).toBe('APPROVED');

    // 2. Batch 2: CSE HOD teaches CS101 -> submit auto-escalates to Principal!
    const b2Res = await request(app.getHttpServer())
      .post('/api/v1/results/batches')
      .set('Authorization', `Bearer ${cseHodJwt}`)
      .send({ examCycleId, subjectOfferingId: off2Id, requiresSubjectDeptReview: false })
      .expect(201);
    const batch2Id = b2Res.body.data.id as string;

    await request(app.getHttpServer())
      .put(`/api/v1/results/batches/${batch2Id}/marks`)
      .set('Authorization', `Bearer ${cseHodJwt}`)
      .send({
        entries: [
          { studentProfileId: stu1Id, directTotalMarksObtained: 55 },
          { studentProfileId: stu2Id, directTotalMarksObtained: 65 },
        ],
      })
      .expect(200);

    const b2Submit = await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch2Id}/submit`)
      .set('Authorization', `Bearer ${cseHodJwt}`)
      .send({})
      .expect(200);
    expect(b2Submit.body.data.escalatedToPrincipal).toBe(true);

    // CSE HOD self-approval blocked
    await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch2Id}/review-l1`)
      .set('Authorization', `Bearer ${cseHodJwt}`)
      .send({ decision: 'APPROVE' })
      .expect(403);

    // Principal independent review passes
    await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch2Id}/review-l1`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({ decision: 'APPROVE', remarks: 'Principal independent approval' })
      .expect(200);

    // 3. Publish both & lock Batch 1
    await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch1Id}/publish`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch2Id}/publish`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/results/batches/${batch1Id}/lock`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);

    // Direct marks edit on LOCKED batch denied
    await request(app.getHttpServer())
      .put(`/api/v1/results/batches/${batch1Id}/marks`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ entries: [{ studentProfileId: stu1Id, isAbsent: false }] })
      .expect(409);

    // 4. Withhold Student 2 result in Batch 1 -> masked from student 2
    await request(app.getHttpServer())
      .patch(`/api/v1/results/student-results/${s2Result.id}/withhold`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({ isWithheld: true, reason: 'Fee clearance pending' })
      .expect(200);

    const s2View = await request(app.getHttpServer())
      .get(`/api/v1/results/students/${stu2Id}`)
      .set('Authorization', `Bearer ${stu2Jwt}`)
      .expect(200);
    const withheldRow = s2View.body.data.items.find((r: any) => r.id === s2Result.id);
    expect(withheldRow.isWithheld).toBe(true);
    expect(withheldRow.resultStatus).toBe('WITHHELD');
    expect(withheldRow.totalMarksObtained).toBeNull();
    expect(withheldRow.withheldReason).toBeNull();

    // Parent 1 (canViewResults: true) sees Stu1 marks; Parent 2 (canViewResults: false) denied
    const p1View = await request(app.getHttpServer())
      .get(`/api/v1/results/students/${stu1Id}`)
      .set('Authorization', `Bearer ${parent1Jwt}`)
      .expect(200);
    expect(p1View.body.data.items.length).toBe(2);

    await request(app.getHttpServer())
      .get(`/api/v1/results/students/${stu2Id}`)
      .set('Authorization', `Bearer ${parent2NoResultsJwt}`)
      .expect(403);

    // Tenant isolation
    await request(app.getHttpServer())
      .get(`/api/v1/results/batches/${batch1Id}`)
      .set('Authorization', `Bearer ${otherInstJwt}`)
      .expect(404);

    // 5. Post-lock correction request -> Maker-Checker -> Atomic version++ & history entry
    const s1CiaMarkId = s1Result.componentMarks.find((m: any) => m.assessmentComponentId === compCia1Id).id;
    const corrRes = await request(app.getHttpServer())
      .post('/api/v1/results/corrections')
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({
        resultBatchId: batch1Id,
        studentResultId: s1Result.id,
        studentComponentMarkId: s1CiaMarkId,
        correctionType: 'REVALUATION',
        proposedValues: { marksObtained: 36 },
        reason: 'Revaluation totaling error fixed (+4)',
      })
      .expect(201);
    const corrId = corrRes.body.data.id as string;

    // Self review denied
    await request(app.getHttpServer())
      .post(`/api/v1/results/corrections/${corrId}/review`)
      .set('Authorization', `Bearer ${teacherJwt}`)
      .send({ decision: 'APPROVE' })
      .expect(403);

    const corrAppRes = await request(app.getHttpServer())
      .post(`/api/v1/results/corrections/${corrId}/review`)
      .set('Authorization', `Bearer ${cseHodJwt}`)
      .send({ decision: 'APPROVE', remarks: 'Verified answer script' })
      .expect(200);
    expect(corrAppRes.body.data.status).toBe('APPLIED');
    expect(corrAppRes.body.data.resultingBatchVersion).toBe(2);

    const histRes = await request(app.getHttpServer())
      .get(`/api/v1/results/batches/${batch1Id}/history`)
      .set('Authorization', `Bearer ${prinJwt}`)
      .expect(200);
    const actions = histRes.body.data.items.map((h: any) => h.action);
    expect(actions).toContain('REPUBLISHED');

    // 6. Term Summary validation gate & SGPA/CGPA computation + publish
    const unvalCompRes = await request(app.getHttpServer())
      .post('/api/v1/results/term-summaries/compute')
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({ academicTermId: termId, gradingSchemeId: unvalSchemeId })
      .expect(422);
    expect(unvalCompRes.body.error.code).toBe('GRADING_FORMULA_NOT_VALIDATED');

    const compRes = await request(app.getHttpServer())
      .post('/api/v1/results/term-summaries/compute')
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({ academicTermId: termId, gradingSchemeId: valSchemeId })
      .expect(200);
    expect(compRes.body.data.computedCount).toBe(2);
    const stu1Summary = compRes.body.data.items.find((s: any) => s.studentProfileId === stu1Id);
    // Math (4 cr * 10 = 40) + C Prog (3 cr * 7 = 21) = 61 / 7 = 8.71
    expect(stu1Summary.totalCreditsAttempted).toBe(7);
    expect(stu1Summary.totalCreditsEarned).toBe(7);
    expect(stu1Summary.sgpa).toBe(8.71);
    expect(stu1Summary.cgpa).toBe(8.71);
    expect(stu1Summary.overallStatus).toBe('PASS');

    // Before publishing term summaries, student gets 0 summaries
    const prePubStu = await request(app.getHttpServer())
      .get(`/api/v1/results/term-summaries?academicTermId=${termId}`)
      .set('Authorization', `Bearer ${stu1Jwt}`)
      .expect(200);
    expect(prePubStu.body.data.items.length).toBe(0);

    await request(app.getHttpServer())
      .post('/api/v1/results/term-summaries/publish')
      .set('Authorization', `Bearer ${prinJwt}`)
      .send({ academicTermId: termId })
      .expect(200);

    const postPubParent = await request(app.getHttpServer())
      .get(`/api/v1/results/term-summaries?academicTermId=${termId}&studentProfileId=${stu1Id}`)
      .set('Authorization', `Bearer ${parent1Jwt}`)
      .expect(200);
    expect(postPubParent.body.data.items.length).toBe(1);
    expect(postPubParent.body.data.items[0].sgpa).toBe(8.71);
  });
});
