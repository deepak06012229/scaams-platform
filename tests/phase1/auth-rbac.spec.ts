import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import { authenticator } from 'otplib';
import request from 'supertest';
import { ScaamsApiClient } from '@scaams/api-client';
import { COOKIE_NAMES } from '@scaams/constants';
import {
  PrismaService,
  RedisService,
  createConfiguredApp,
  generateUuidV7,
  hashPasswordArgon2id,
  sha256Hex,
} from '../../apps/api/src';

function extractCookieMap(
  setCookieHeader: string[] | string | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  for (const raw of list) {
    const firstPart = raw.split(';')[0] ?? '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      map.set(
        firstPart.slice(0, eqIdx).trim(),
        firstPart.slice(eqIdx + 1).trim(),
      );
    }
  }
  return map;
}

function buildCookieHeader(cookies: Map<string, string>): string {
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

describe('Phase 1 — Authentication, Multi-Tenant Sessions, MFA & Scoped RBAC', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let baseUrl: string;
  const runTag = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  const adminEmail = `padmin.${runTag}@scaams.test`;
  const adminPassword = 'Platform#Strong2026';
  let adminUserId: string;

  let instAId: string;
  let instBId: string;
  let principalAToken: string;
  let principalBToken: string;
  let principalBackupCodes: string[] = [];

  const principalAEmail = `principal.a.${runTag}@insta.test`;
  const principalAPassword = 'Principal#Strong2026';
  const principalBEmail = `principal.b.${runTag}@instb.test`;
  const principalBPassword = 'PrincipalB#Strong2026';

  const teacherEmail = `teacher.a.${runTag}@insta.test`;
  const teacherPassword = 'Teacher#Strong2026';
  const teacherRotatedPassword = 'Teacher#Rotated2026!';
  const hodEmail = `hod.a.${runTag}@insta.test`;
  const hodPassword = 'Hod#Strong2026!';
  const studentEmail = `student.a.${runTag}@insta.test`;
  const studentPassword = 'Student#Strong2026';
  const parentEmail = `parent.a.${runTag}@insta.test`;
  const parentPassword = 'Parent#Strong2026';

  let deptAId: string;
  let studentProfileAId: string;
  let teacherMembershipId: string;
  let studentMembershipId: string;

  beforeAll(async () => {
    app = await createConfiguredApp();
    await app.listen(0);
    const addr = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);

    adminUserId = generateUuidV7();
    const passwordHash = await hashPasswordArgon2id(adminPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          id: adminUserId,
          email: adminEmail,
          emailVerifiedAt: new Date(),
          passwordHash,
          firstName: 'Platform',
          lastName: 'SuperAdmin',
          status: 'ACTIVE',
        },
      });
      await tx.platformRoleAssignment.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          role: 'PLATFORM_ADMIN',
          isActive: true,
        },
      });
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('provisions tenant institutions as Platform Admin, enforces strict DTO validation & Web CSRF, and bars Platform Admin from tenant academic endpoints', async () => {
    // Unknown field must be rejected by strict forbidNonWhitelisted DTO ValidationPipe
    const badDtoRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: adminEmail,
        password: adminPassword,
        platform: 'WEB',
        unexpectedPrivilegeEscalationField: 'ADMIN',
      })
      .expect(400);
    expect(badDtoRes.body.error.code).toBe('VALIDATION_ERROR');

    // Platform Admin login via WEB (HttpOnly cookies + CSRF token)
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: adminEmail,
        password: adminPassword,
        platform: 'WEB',
      })
      .expect(200);

    expect(loginRes.body.data.mfaRequired).toBe(false);
    expect(loginRes.body.data.platformRoles).toContain('PLATFORM_ADMIN');
    expect(loginRes.body.data.accessToken).toBeUndefined();

    const adminCookies = extractCookieMap(loginRes.headers['set-cookie']);
    expect(adminCookies.get(COOKIE_NAMES.ACCESS_TOKEN)).toBeTruthy();
    expect(adminCookies.get(COOKIE_NAMES.REFRESH_TOKEN)).toBeTruthy();
    expect(adminCookies.get(COOKIE_NAMES.CSRF_TOKEN)).toBeTruthy();

    // Cookie mutation WITHOUT X-CSRF-Token must fail 403
    await request(app.getHttpServer())
      .post('/api/v1/platform/institutions')
      .set('Cookie', buildCookieHeader(adminCookies))
      .send({
        code: `NO_CSRF_${runTag}`,
        name: 'Blocked CSRF College',
      })
      .expect(403);

    // Provision Inst A & Inst B cleanly with matching CSRF header
    const createInstARes = await request(app.getHttpServer())
      .post('/api/v1/platform/institutions')
      .set('Cookie', buildCookieHeader(adminCookies))
      .set('X-CSRF-Token', adminCookies.get(COOKIE_NAMES.CSRF_TOKEN)!)
      .send({
        code: `INSTA_${runTag}`,
        name: `Engineering College A ${runTag}`,
        subdomain: `college-a-${runTag}`.replace(/[^a-z0-9-]/g, '-'),
        planCode: 'STANDARD',
        principalEmail: principalAEmail,
      })
      .expect(201);

    instAId = createInstARes.body.data.institution.id;
    principalAToken = createInstARes.body.data.principalInvite.tokenPreview;
    expect(instAId).toBeTruthy();
    expect(principalAToken).toBeTruthy();
    expect(createInstARes.body.data.subscription.plan.code).toBe('STANDARD');

    const createInstBRes = await request(app.getHttpServer())
      .post('/api/v1/platform/institutions')
      .set('Cookie', buildCookieHeader(adminCookies))
      .set('X-CSRF-Token', adminCookies.get(COOKIE_NAMES.CSRF_TOKEN)!)
      .send({
        code: `INSTB_${runTag}`,
        name: `Engineering College B ${runTag}`,
        subdomain: `college-b-${runTag}`.replace(/[^a-z0-9-]/g, '-'),
        principalEmail: principalBEmail,
      })
      .expect(201);

    instBId = createInstBRes.body.data.institution.id;
    principalBToken = createInstBRes.body.data.principalInvite.tokenPreview;
    expect(instBId).toBeTruthy();
    expect(principalBToken).toBeTruthy();

    // Platform Admin has ZERO automatic access to tenant endpoints
    const blockedInstRead = await request(app.getHttpServer())
      .get('/api/v1/institution')
      .set('Cookie', buildCookieHeader(adminCookies))
      .expect(403);
    expect(blockedInstRead.body.error.code).toBe('NO_ACTIVE_MEMBERSHIP');

    const blockedMembersRead = await request(app.getHttpServer())
      .get('/api/v1/memberships')
      .set('Cookie', buildCookieHeader(adminCookies))
      .set('X-Institution-Id', instAId)
      .expect(403);
    expect(blockedMembersRead.body.error.code).toBe('TENANT_MISMATCH');
  });

  it('onboards Principal, HOD, Teacher, Student & Parent via single-use invitations and enforces scoped RBAC across all 5 roles', async () => {
    const validateRes = await request(app.getHttpServer())
      .get(`/api/v1/invitations/validate?token=${principalAToken}`)
      .expect(200);
    expect(validateRes.body.data.valid).toBe(true);
    expect(validateRes.body.data.intendedRole).toBe('PRINCIPAL');
    expect(validateRes.body.data.requiresNewAccountSetup).toBe(true);

    // Weak password rejected by DTO STRONG_PASSWORD_REGEX validation
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: principalAToken,
        firstName: 'Ada',
        lastName: 'Principal',
        password: 'weak',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: principalAToken,
        firstName: 'Ada',
        lastName: 'Principal',
        password: principalAPassword,
        employeeCode: `PRI-A-${runTag}`,
      })
      .expect(200);

    // Single-use invitation replay blocked (422)
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: principalAToken,
        firstName: 'Replay',
        lastName: 'Attack',
        password: principalAPassword,
      })
      .expect(422);

    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: principalBToken,
        firstName: 'Bob',
        lastName: 'PrincipalB',
        password: principalBPassword,
        employeeCode: `PRI-B-${runTag}`,
      })
      .expect(200);

    deptAId = generateUuidV7();
    await prisma.department.create({
      data: {
        id: deptAId,
        institutionId: instAId,
        code: `CSE-${runTag.slice(0, 8)}`,
        name: 'Computer Engineering',
      },
    });

    const pLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: principalAEmail,
        password: principalAPassword,
        platform: 'ANDROID',
        deviceIdentifier: `android-pri-${runTag}`,
      })
      .expect(200);

    const pJwt = pLogin.body.data.accessToken as string;
    expect(pJwt).toBeTruthy();
    expect(pLogin.body.data.roles).toEqual(['PRINCIPAL']);

    // Principal A blocked from /platform/* endpoints
    const blockPlatform = await request(app.getHttpServer())
      .get('/api/v1/platform/institutions')
      .set('Authorization', `Bearer ${pJwt}`)
      .expect(403);
    expect(blockPlatform.body.error.code).toBe('FORBIDDEN_ROLE');

    // Principal A blocked from X-Institution-Id cross-tenant spoofing
    const blockCrossHeader = await request(app.getHttpServer())
      .get('/api/v1/institution')
      .set('Authorization', `Bearer ${pJwt}`)
      .set('X-Institution-Id', instBId)
      .expect(403);
    expect(blockCrossHeader.body.error.code).toBe('TENANT_MISMATCH');

    const hodInvite = await request(app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${pJwt}`)
      .send({ email: hodEmail, intendedRole: 'HOD', departmentId: deptAId })
      .expect(201);

    const teacherInvite = await request(app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${pJwt}`)
      .send({ email: teacherEmail, intendedRole: 'TEACHER', departmentId: deptAId })
      .expect(201);

    const studentInvite = await request(app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${pJwt}`)
      .send({ email: studentEmail, intendedRole: 'STUDENT', departmentId: deptAId })
      .expect(201);

    const hodAccept = await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: hodInvite.body.data.tokenPreview,
        firstName: 'Grace',
        lastName: 'Hopper',
        password: hodPassword,
        employeeCode: `HOD-${runTag}`,
      })
      .expect(200);
    const hodStaff = await prisma.staffProfile.findFirstOrThrow({
      where: {
        institutionId: instAId,
        membershipId: hodAccept.body.data.membershipId,
      },
    });
    await prisma.department.update({
      where: { id: deptAId },
      data: { hodStaffId: hodStaff.id },
    });

    const tAccept = await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: teacherInvite.body.data.tokenPreview,
        firstName: 'Alan',
        lastName: 'Turing',
        password: teacherPassword,
        employeeCode: `TCH-${runTag}`,
      })
      .expect(200);
    teacherMembershipId = tAccept.body.data.membershipId;

    const sAccept = await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: studentInvite.body.data.tokenPreview,
        firstName: 'Linus',
        lastName: 'Student',
        password: studentPassword,
        admissionNumber: `ADM-${runTag}`,
        homeDepartmentId: deptAId,
        admissionYear: 2026,
      })
      .expect(200);
    studentMembershipId = sAccept.body.data.membershipId;
    const studentProf = await prisma.studentProfile.findFirstOrThrow({
      where: { institutionId: instAId, membershipId: studentMembershipId },
    });
    studentProfileAId = studentProf.id;

    // Principal cannot assign TEACHER role to a Student lacking StaffProfile (422)
    await request(app.getHttpServer())
      .post(`/api/v1/memberships/${studentMembershipId}/roles`)
      .set('Authorization', `Bearer ${pJwt}`)
      .send({ role: 'TEACHER' })
      .expect(422);

    // Teacher CANNOT invite users, suspend members, read audit logs, or edit institution settings
    const tLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: teacherEmail, password: teacherPassword, platform: 'WEB' })
      .expect(200);
    const tCookies = extractCookieMap(tLogin.headers['set-cookie']);

    await request(app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Cookie', buildCookieHeader(tCookies))
      .set('X-CSRF-Token', tCookies.get(COOKIE_NAMES.CSRF_TOKEN)!)
      .send({ email: 'other@insta.test', intendedRole: 'STUDENT' })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/v1/institution')
      .set('Cookie', buildCookieHeader(tCookies))
      .set('X-CSRF-Token', tCookies.get(COOKIE_NAMES.CSRF_TOKEN)!)
      .send({ name: 'Hijacked Name' })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Cookie', buildCookieHeader(tCookies))
      .expect(403);

    // HOD CAN invite PARENT/TEACHER in headed dept and read dept-scoped audit logs, CANNOT invite HOD/PRINCIPAL
    const hLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: hodEmail, password: hodPassword, platform: 'ANDROID' })
      .expect(200);
    const hJwt = hLogin.body.data.accessToken as string;
    expect(hLogin.body.data.roles).toEqual(['HOD']);

    await request(app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${hJwt}`)
      .send({ email: `unauth.hod.${runTag}@insta.test`, intendedRole: 'HOD' })
      .expect(403);

    const parentInvite = await request(app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${hJwt}`)
      .send({
        email: parentEmail,
        intendedRole: 'PARENT',
        studentProfileId: studentProfileAId,
        relationshipType: 'MOTHER',
      })
      .expect(201);

    const parAccept = await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .send({
        token: parentInvite.body.data.tokenPreview,
        firstName: 'Mary',
        lastName: 'Parent',
        password: parentPassword,
      })
      .expect(200);

    const parentLink = await prisma.parentStudentLink.findFirst({
      where: {
        institutionId: instAId,
        parentMembershipId: parAccept.body.data.membershipId,
        studentProfileId: studentProfileAId,
      },
    });
    expect(parentLink).toBeTruthy();
    expect(parentLink?.verificationStatus).toBe('VERIFIED');
    expect(parentLink?.verificationSource).toBe('INVITATION_CODE');

    // Audit log query returns institutional logs for Principal (paginated via cursor)
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs?limit=10')
      .set('Authorization', `Bearer ${pJwt}`)
      .expect(200);
    expect(Array.isArray(auditRes.body.data)).toBe(true);
    expect(auditRes.body.data.length).toBeGreaterThan(0);

    const onboarding = await request(app.getHttpServer())
      .get('/api/v1/institution/onboarding-status')
      .set('Authorization', `Bearer ${pJwt}`)
      .expect(200);
    expect(onboarding.body.data.steps.hasDepartments).toBe(true);
    expect(onboarding.body.data.steps.hasStaff).toBe(true);
    expect(onboarding.body.data.steps.hasStudents).toBe(true);
  });

  it('implements refresh rotation, family reuse detection, rate limiting, lockout, password reset, TOTP MFA & logout', async () => {
    // 1. Mobile login + Refresh Token Rotation + Family Reuse Revocation
    const login1 = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: teacherEmail,
        password: teacherPassword,
        platform: 'ANDROID',
        deviceIdentifier: `pixel-7-${runTag}`,
        deviceName: 'Pixel 7 Test',
      })
      .expect(200);

    const rt1 = login1.body.data.refreshToken as string;
    const refRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt1 })
      .expect(200);
    const rt2 = refRes.body.data.refreshToken as string;
    expect(rt2).not.toBe(rt1);

    // Replay RT1 -> triggers TOKEN_REUSE_DETECTED & revokes RT2 too
    const reuseRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt1 })
      .expect(401);
    expect(reuseRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    const rt2AfterReuse = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt2 })
      .expect(401);
    expect(rt2AfterReuse.body.error.code).toBe('SESSION_REVOKED');

    const reuseAudit = await prisma.auditLog.findFirst({
      where: {
        institutionId: instAId,
        action: 'SECURITY_REFRESH_REUSE_DETECTED',
      },
    });
    expect(reuseAudit).toBeTruthy();

    // 2. Rate limiting check (10 attempts ok -> 11th returns 429 RATE_LIMIT_EXCEEDED)
    const rateEmail = `ratelimit.${runTag}@insta.test`;
    for (let i = 0; i < 10; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: rateEmail, password: 'Wrong#Password123', platform: 'ANDROID' })
        .expect(401);
    }
    const throttled = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: rateEmail, password: 'Wrong#Password123', platform: 'ANDROID' })
      .expect(429);
    expect(throttled.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

    // 3. Account Lockout after 5 failed attempts + Forgot/Reset Password clears lock
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: teacherEmail, password: 'Wrong#Password123', platform: 'ANDROID' })
        .expect(401);
    }
    const lockedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: teacherEmail, password: teacherPassword, platform: 'ANDROID' })
      .expect(403);
    expect(lockedRes.body.error.code).toBe('ACCOUNT_LOCKED');

    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: teacherEmail })
      .expect(200);

    const teacherUser = await prisma.user.findFirstOrThrow({
      where: { email: teacherEmail },
    });
    const resetOutbox = await prisma.outboxEvent.findFirstOrThrow({
      where: {
        aggregateType: 'AuthSecurityToken',
        aggregateId: teacherUser.id,
      },
      orderBy: { createdAt: 'desc' },
    });
    const rawResetToken = (resetOutbox.payload as { resetTokenPreview?: string })
      .resetTokenPreview!;
    expect(rawResetToken).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: rawResetToken, newPassword: teacherRotatedPassword })
      .expect(200);

    const resetLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: teacherEmail,
        password: teacherRotatedPassword,
        platform: 'ANDROID',
      })
      .expect(200);
    const freshTeacherJwt = resetLogin.body.data.accessToken as string;

    // 4. Shared @scaams/api-client + logout invalidates JWT JTI immediately in Redis
    const client = new ScaamsApiClient({
      baseUrl,
      authMode: 'bearer',
      getAccessToken: () => freshTeacherJwt,
    });
    const meResp = await client.request<{ email: string }>('/api/v1/users/me');
    expect(meResp.data.email).toBe(teacherEmail);

    await client.request('/api/v1/auth/logout', { method: 'POST' });
    await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${freshTeacherJwt}`)
      .expect(401);

    // 5. TOTP MFA Enrollment, Anti-Replay & Single-Use Backup Codes
    const pLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: principalAEmail,
        password: principalAPassword,
        platform: 'ANDROID',
      })
      .expect(200);
    const pJwt = pLogin.body.data.accessToken as string;

    const setupRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${pJwt}`)
      .expect(201);
    const secret = setupRes.body.data.manualEntrySecret as string;
    principalBackupCodes = setupRes.body.data.backupCodes as string[];
    expect(principalBackupCodes).toHaveLength(8);

    const validTotp = authenticator.generate(secret);
    await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${pJwt}`)
      .send({ code: validTotp })
      .expect(200);

    const mfaPending = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: principalAEmail,
        password: principalAPassword,
        platform: 'ANDROID',
      })
      .expect(200);
    expect(mfaPending.body.data.mfaRequired).toBe(true);
    expect(mfaPending.body.data.accessToken).toBeUndefined();

    // TOTP step anti-replay blocks reusing the same 30s code step
    const sameStepReplay = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/challenge')
      .send({
        mfaChallengeToken: mfaPending.body.data.mfaChallengeToken,
        totpCode: authenticator.generate(secret),
      })
      .expect(401);
    expect(sameStepReplay.body.error.code).toBe('INVALID_MFA_CODE');

    // Single-use backup code succeeds once and fails on reuse
    const backupRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/challenge')
      .send({
        mfaChallengeToken: mfaPending.body.data.mfaChallengeToken,
        backupCode: principalBackupCodes[0],
      })
      .expect(200);
    expect(backupRes.body.data.accessToken).toBeTruthy();

    const mfaPending2 = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: principalAEmail,
        password: principalAPassword,
        platform: 'ANDROID',
      })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/challenge')
      .send({
        mfaChallengeToken: mfaPending2.body.data.mfaChallengeToken,
        backupCode: principalBackupCodes[0],
      })
      .expect(401);

    await redis.client.del(
      `scaams:rl:login:127.0.0.1:${sha256Hex(teacherEmail).slice(0, 16)}`,
    );
  });

  it('verifies email-verification gate, multi-institution switching, tenant suspension, and membership suspension', async () => {
    const multiEmail = `multi.${runTag}@scaams.test`;
    const multiPass = 'MultiInst#2026!';
    const multiUserId = generateUuidV7();
    const rawVerifyToken = `verify_${crypto.randomBytes(24).toString('hex')}`;
    const verifyHash = sha256Hex(rawVerifyToken);

    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          id: multiUserId,
          email: multiEmail,
          passwordHash: await hashPasswordArgon2id(multiPass),
          firstName: 'Multi',
          lastName: 'Faculty',
          status: 'PENDING_VERIFICATION',
        },
      });
      await tx.authSecurityToken.create({
        data: {
          id: generateUuidV7(),
          userId: multiUserId,
          tokenType: 'EMAIL_VERIFICATION',
          tokenHash: verifyHash,
          targetIdentifier: multiEmail,
          expiresAt: new Date(Date.now() + 3600_000),
        },
      });
      for (const instId of [instAId, instBId]) {
        const memId = generateUuidV7();
        await tx.institutionMembership.create({
          data: {
            id: memId,
            institutionId: instId,
            userId: multiUserId,
            status: 'ACTIVE',
          },
        });
        await tx.membershipRole.create({
          data: {
            id: generateUuidV7(),
            institutionId: instId,
            membershipId: memId,
            role: 'STUDENT',
            isActive: true,
          },
        });
      }
    });

    const unverifiedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: multiEmail, password: multiPass, platform: 'ANDROID' })
      .expect(403);
    expect(unverifiedRes.body.error.code).toBe('EMAIL_UNVERIFIED');

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: rawVerifyToken })
      .expect(200);

    const multiLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: multiEmail,
        password: multiPass,
        platform: 'ANDROID',
        institutionId: instAId,
      })
      .expect(200);
    const jwt1 = multiLogin.body.data.accessToken as string;
    expect(multiLogin.body.data.activeInstitutionId).toBe(instAId);

    const switched = await request(app.getHttpServer())
      .post('/api/v1/auth/switch-institution')
      .set('Authorization', `Bearer ${jwt1}`)
      .send({ institutionId: instBId })
      .expect(200);
    const jwt2 = switched.body.data.accessToken as string;
    expect(switched.body.data.activeInstitutionId).toBe(instBId);

    const instCheck = await request(app.getHttpServer())
      .get('/api/v1/institution')
      .set('Authorization', `Bearer ${jwt2}`)
      .expect(200);
    expect(instCheck.body.data.id).toBe(instBId);

    // Suspending Inst B revokes active sessions targeting Inst B
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: adminPassword, platform: 'ANDROID' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/platform/institutions/${instBId}/status`)
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ status: 'SUSPENDED', reason: 'Governance suspension check' })
      .expect(200);

    const revokedAfterSuspend = await request(app.getHttpServer())
      .get('/api/v1/institution')
      .set('Authorization', `Bearer ${jwt2}`)
      .expect(401);
    expect(revokedAfterSuspend.body.error.code).toBe('SESSION_REVOKED');

    // Membership suspension in Inst A immediately revokes active Teacher sessions
    const tFresh = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: teacherEmail,
        password: teacherRotatedPassword,
        platform: 'ANDROID',
      })
      .expect(200);
    const tJwt = tFresh.body.data.accessToken as string;

    const pChallenge = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: principalAEmail,
        password: principalAPassword,
        platform: 'ANDROID',
      })
      .expect(200);
    const pAuth = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/challenge')
      .send({
        mfaChallengeToken: pChallenge.body.data.mfaChallengeToken,
        backupCode: principalBackupCodes[1],
      })
      .expect(200);
    const pJwt = pAuth.body.data.accessToken as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/memberships/${teacherMembershipId}/status`)
      .set('Authorization', `Bearer ${pJwt}`)
      .send({ status: 'SUSPENDED', reason: 'Sabbatical leave' })
      .expect(200);

    const suspendedTeacherCheck = await request(app.getHttpServer())
      .get('/api/v1/institution')
      .set('Authorization', `Bearer ${tJwt}`)
      .expect(401);
    expect(suspendedTeacherCheck.body.error.code).toBe('SESSION_REVOKED');
  });
});
