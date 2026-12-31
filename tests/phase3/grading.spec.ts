import crypto from 'node:crypto';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  GradingService,
  PrismaService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
} from '../../apps/api/src';

describe('Phase 3 Module 6 — GradingModule (/api/v1/grading-schemes)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gradingService: GradingService;
  const tag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  let instAId: string;
  let instBId: string;
  let principalJwt: string;
  let hodJwt: string;
  let otherPrinJwt: string;

  const validBands = [
    { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gradePoints: 0, isPassing: false, label: 'Fail' },
    { grade: 'P', minPercentage: 40, maxPercentage: 49.99, gradePoints: 5, isPassing: true, label: 'Pass' },
    { grade: 'B', minPercentage: 50, maxPercentage: 64.99, gradePoints: 7, isPassing: true, label: 'Good' },
    { grade: 'A', minPercentage: 65, maxPercentage: 79.99, gradePoints: 8.5, isPassing: true, label: 'Very Good' },
    { grade: 'O', minPercentage: 80, maxPercentage: 100, gradePoints: 10, isPassing: true, label: 'Outstanding' },
  ];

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
    gradingService = app.get(GradingService);

    const pwd = 'Grade#Strong2026!';
    const pwdHash = await hashPasswordArgon2id(pwd);
    instAId = generateUuidV7();
    instBId = generateUuidV7();

    const uPrinA = generateUuidV7();
    const uHodA = generateUuidV7();
    const uPrinB = generateUuidV7();
    const mPrinA = generateUuidV7();
    const mHodA = generateUuidV7();
    const mPrinB = generateUuidV7();

    await prisma.$transaction(async (tx) => {
      await tx.institution.createMany({
        data: [
          { id: instAId, code: `GRA_${tag}`, name: 'Grade A', subdomain: `gra-${tag}`.replace(/_/g, '-') },
          { id: instBId, code: `GRB_${tag}`, name: 'Grade B', subdomain: `grb-${tag}`.replace(/_/g, '-') },
        ],
      });
      await tx.user.createMany({
        data: [
          { id: uPrinA, email: `gprinA.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uHodA, email: `ghodA.${tag}@a.test`, passwordHash: pwdHash, firstName: 'Hod', lastName: 'A', status: 'ACTIVE', emailVerifiedAt: new Date() },
          { id: uPrinB, email: `gprinB.${tag}@b.test`, passwordHash: pwdHash, firstName: 'Prin', lastName: 'B', status: 'ACTIVE', emailVerifiedAt: new Date() },
        ],
      });
      await tx.institutionMembership.createMany({
        data: [
          { id: mPrinA, institutionId: instAId, userId: uPrinA, status: 'ACTIVE' },
          { id: mHodA, institutionId: instAId, userId: uHodA, status: 'ACTIVE' },
          { id: mPrinB, institutionId: instBId, userId: uPrinB, status: 'ACTIVE' },
        ],
      });
      await tx.membershipRole.createMany({
        data: [
          { id: generateUuidV7(), institutionId: instAId, membershipId: mPrinA, role: 'PRINCIPAL', isActive: true },
          { id: generateUuidV7(), institutionId: instAId, membershipId: mHodA, role: 'HOD', isActive: true },
          { id: generateUuidV7(), institutionId: instBId, membershipId: mPrinB, role: 'PRINCIPAL', isActive: true },
        ],
      });
    });

    principalJwt = await loginMobile(`gprinA.${tag}@a.test`, pwd);
    hodJwt = await loginMobile(`ghodA.${tag}@a.test`, pwd);
    otherPrinJwt = await loginMobile(`gprinB.${tag}@b.test`, pwd);
  });

  afterAll(async () => {
    await app.close();
  });

  it('validates bands, simulates mandatory component failure, enforces Principal sign-off & immutable new versions, and rejects unvalidated SGPA', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/grading-schemes')
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        code: `HODFAIL_${tag}`,
        name: 'Denied',
        scaleType: 'TEN_POINT_GPA',
        gradeBands: validBands,
        effectiveFrom: '2026-07-01',
      })
      .expect(403);

    const overlapRes = await request(app.getHttpServer())
      .post('/api/v1/grading-schemes')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        code: `OVL_${tag}`,
        name: 'Overlapping Scheme',
        scaleType: 'TEN_POINT_GPA',
        maxGradePoints: 10,
        passingPercentage: 40,
        gradeBands: [
          { grade: 'F', minPercentage: 0, maxPercentage: 45, gradePoints: 0, isPassing: false },
          { grade: 'P', minPercentage: 40, maxPercentage: 100, gradePoints: 5, isPassing: true },
        ],
        effectiveFrom: '2026-07-01',
      })
      .expect(422);
    expect(overlapRes.body.error.details[0].code).toBe('OVERLAPPING_BANDS');

    const gapRes = await request(app.getHttpServer())
      .post('/api/v1/grading-schemes')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        code: `GAP_${tag}`,
        name: 'Gap Scheme',
        scaleType: 'TEN_POINT_GPA',
        maxGradePoints: 10,
        passingPercentage: 40,
        gradeBands: [
          { grade: 'F', minPercentage: 0, maxPercentage: 30, gradePoints: 0, isPassing: false },
          { grade: 'P', minPercentage: 40, maxPercentage: 100, gradePoints: 5, isPassing: true },
        ],
        effectiveFrom: '2026-07-01',
      })
      .expect(422);
    expect(gapRes.body.error.details[0].code).toBe('BAND_COVERAGE_GAP');

    const createRes = await request(app.getHttpServer())
      .post('/api/v1/grading-schemes')
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({
        code: `CBCS_${tag}`,
        name: 'Engineering 10-Point CBCS',
        scaleType: 'TEN_POINT_GPA',
        maxGradePoints: 10,
        passingPercentage: 40,
        gradeBands: validBands,
        aggregationConfig: {
          sgpaFormulaType: 'CREDIT_WEIGHTED_AVG',
          roundingMode: 'HALF_UP',
          roundingPrecision: 2,
          gpaPrecision: 2,
          requireMandatoryComponentsPass: true,
          atktMaxBacklogs: 3,
        },
        effectiveFrom: '2026-07-01',
      })
      .expect(201);
    const schemeV1Id = createRes.body.data.id as string;
    expect(createRes.body.data.version).toBe(1);
    expect(createRes.body.data.isFormulaValidated).toBe(false);

    const unvalRecord = await prisma.gradingScheme.findUniqueOrThrow({ where: { id: schemeV1Id } });
    expect(() =>
      gradingService.computeTermGpa(unvalRecord, [
        { credits: 4, gradePoints: 10, resultStatus: 'PASS' },
      ]),
    ).toThrow();

    const simPass = await request(app.getHttpServer())
      .post(`/api/v1/grading-schemes/${schemeV1Id}/simulate`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({ percentage: 85 })
      .expect(200);
    expect(simPass.body.data.grade).toBe('O');
    expect(simPass.body.data.gradePoints).toBe(10);
    expect(simPass.body.data.resultStatus).toBe('PASS');

    const simCompFail = await request(app.getHttpServer())
      .post(`/api/v1/grading-schemes/${schemeV1Id}/simulate`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({
        componentStatuses: [
          { maxMarks: 40, minPassingMarks: 16, weightPercentage: 40, isMandatoryToPass: true, marksObtained: 38 },
          { maxMarks: 60, minPassingMarks: 24, weightPercentage: 60, isMandatoryToPass: true, marksObtained: 20 },
        ],
      })
      .expect(200);
    expect(simCompFail.body.data.roundedPercentage).toBe(58);
    expect(simCompFail.body.data.resultStatus).toBe('FAIL');
    expect(simCompFail.body.data.grade).toBe('F');
    expect(simCompFail.body.data.gradePoints).toBe(0);

    await request(app.getHttpServer())
      .post(`/api/v1/grading-schemes/${schemeV1Id}/validate-formula`)
      .set('Authorization', `Bearer ${hodJwt}`)
      .send({ notes: 'Should deny HOD' })
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/grading-schemes/${schemeV1Id}`)
      .set('Authorization', `Bearer ${otherPrinJwt}`)
      .expect(404);

    const valRes = await request(app.getHttpServer())
      .post(`/api/v1/grading-schemes/${schemeV1Id}/validate-formula`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ notes: 'Approved by Academic Council' })
      .expect(200);
    expect(valRes.body.data.isFormulaValidated).toBe(true);
    expect(valRes.body.data.formulaValidationNotes).toBe('Approved by Academic Council');

    const valRecord = await prisma.gradingScheme.findUniqueOrThrow({ where: { id: schemeV1Id } });
    const termOutcome = gradingService.computeTermGpa(valRecord, [
      { credits: 4, gradePoints: 10, resultStatus: 'PASS' },
      { credits: 3, gradePoints: 7, resultStatus: 'PASS' },
    ]);
    expect(termOutcome.totalCreditsAttempted).toBe(7);
    expect(termOutcome.totalCreditsEarned).toBe(7);
    expect(termOutcome.sgpa).toBe(8.71);
    expect(termOutcome.termResultStatus).toBe('PASS');

    const v2Res = await request(app.getHttpServer())
      .post(`/api/v1/grading-schemes/${schemeV1Id}/new-version`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .send({ passingPercentage: 45 })
      .expect(201);
    expect(v2Res.body.data.version).toBe(2);
    expect(v2Res.body.data.isFormulaValidated).toBe(false);

    await request(app.getHttpServer())
      .patch(`/api/v1/grading-schemes/${schemeV1Id}/deactivate`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/grading-schemes/${schemeV1Id}/deactivate`)
      .set('Authorization', `Bearer ${principalJwt}`)
      .expect(409);
  });
});
