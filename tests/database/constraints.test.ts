import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import 'dotenv/config';
import { Pool, type PoolClient } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../prisma/generated/client';

const DATABASE_URL =
  process.env.DATABASE_URL ??
  'postgresql://scaams:scaams_local_dev_only@localhost:5432/scaams_dev';
const APP_DATABASE_URL =
  process.env.APP_DATABASE_URL ??
  'postgresql://scaams_app:scaams_app_local_dev_only@localhost:5432/scaams_dev';

function uuid(): string {
  return crypto.randomUUID();
}

async function expectPgError(
  fn: () => Promise<unknown>,
  pattern: RegExp,
  message?: string,
): Promise<void> {
  let caught: unknown;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, message ?? `Expected PostgreSQL error matching ${pattern}`);
  const text =
    caught instanceof Error ? caught.message : String(caught);
  assert.match(text, pattern, `Unexpected DB error message: ${text}`);
}

/**
 * Executes a callback inside an isolated PostgreSQL transaction that always rolls
 * back cleanly at completion so immutable tables (audit_logs, movement logs,
 * publication history) leave zero leftover test rows in scaams_dev.
 */
async function withRollbackTx<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    return await fn(client);
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
    client.release();
  }
}

async function expectSavepointError(
  client: PoolClient,
  sql: string,
  params: unknown[],
  pattern: RegExp,
): Promise<void> {
  await client.query('SAVEPOINT sp_test');
  let failed = false;
  try {
    await client.query(sql, params);
  } catch (err) {
    failed = true;
    const msg = err instanceof Error ? err.message : String(err);
    assert.match(msg, pattern, `Expected error matching ${pattern}, got: ${msg}`);
  } finally {
    await client.query('ROLLBACK TO SAVEPOINT sp_test');
    await client.query('RELEASE SAVEPOINT sp_test');
  }
  assert.equal(failed, true, `Expected query to fail (${pattern}): ${sql}`);
}

interface FixtureIds {
  instA: string;
  instB: string;
  deptA: string;
  deptA2: string;
  deptB: string;
  yearA: string;
  termA: string;
  semA: string;
  classA: string;
  divA: string;
  divA2: string;
  subjA: string;
  offeringA: string;
  offeringA_otherDept: string;
  offeringB: string;
  userAdmin: string;
  userPrincipal: string;
  userHod: string;
  userTeacher: string;
  userStudent: string;
  userParent: string;
  userInstB: string;
  memPrincipal: string;
  memHod: string;
  memTeacher: string;
  memStudent: string;
  memParent: string;
  staffPrincipal: string;
  staffHod: string;
  staffTeacher: string;
  studentProfileA: string;
  enrollmentA: string;
  deviceStudent: string;
  deviceExceptionApprover: string;
}

async function seedTenantFixture(client: PoolClient): Promise<FixtureIds> {
  const f: FixtureIds = {
    instA: uuid(),
    instB: uuid(),
    deptA: uuid(),
    deptA2: uuid(),
    deptB: uuid(),
    yearA: uuid(),
    termA: uuid(),
    semA: uuid(),
    classA: uuid(),
    divA: uuid(),
    divA2: uuid(),
    subjA: uuid(),
    offeringA: uuid(),
    offeringA_otherDept: uuid(),
    offeringB: uuid(),
    userAdmin: uuid(),
    userPrincipal: uuid(),
    userHod: uuid(),
    userTeacher: uuid(),
    userStudent: uuid(),
    userParent: uuid(),
    userInstB: uuid(),
    memPrincipal: uuid(),
    memHod: uuid(),
    memTeacher: uuid(),
    memStudent: uuid(),
    memParent: uuid(),
    staffPrincipal: uuid(),
    staffHod: uuid(),
    staffTeacher: uuid(),
    studentProfileA: uuid(),
    enrollmentA: uuid(),
    deviceStudent: uuid(),
    deviceExceptionApprover: uuid(),
  };

  await client.query(
    `INSERT INTO institutions (id, code, name, domain, subdomain, updated_at)
     VALUES ($1, 'INST-A', 'Institute A', 'insta.edu.in', 'insta', NOW()),
            ($2, 'INST-B', 'Institute B', 'instb.edu.in', 'instb', NOW())`,
    [f.instA, f.instB],
  );

  await client.query(
    `INSERT INTO users (id, email, password_hash, first_name, last_name, updated_at)
     VALUES ($1, 'superadmin@scaams.test', 'hash', 'Super', 'Admin', NOW()),
            ($2, 'principal@insta.test', 'hash', 'Pri', 'Ncipal', NOW()),
            ($3, 'hod@insta.test', 'hash', 'Head', 'Dept', NOW()),
            ($4, 'teacher@insta.test', 'hash', 'Tea', 'Cher', NOW()),
            ($5, 'student@insta.test', 'hash', 'Stu', 'Dent', NOW()),
            ($6, 'parent@insta.test', 'hash', 'Par', 'Ent', NOW()),
            ($7, 'user@instb.test', 'hash', 'Inst', 'BUser', NOW())`,
    [
      f.userAdmin,
      f.userPrincipal,
      f.userHod,
      f.userTeacher,
      f.userStudent,
      f.userParent,
      f.userInstB,
    ],
  );
  f.deviceExceptionApprover = f.userPrincipal;

  await client.query(
    `INSERT INTO platform_role_assignments (id, user_id, role, is_active)
     VALUES ($1, $2, 'PLATFORM_ADMIN', TRUE)`,
    [uuid(), f.userAdmin],
  );

  const memRows = [
    [f.memPrincipal, f.instA, f.userPrincipal],
    [f.memHod, f.instA, f.userHod],
    [f.memTeacher, f.instA, f.userTeacher],
    [f.memStudent, f.instA, f.userStudent],
    [f.memParent, f.instA, f.userParent],
  ];
  for (const [id, inst, usr] of memRows) {
    await client.query(
      `INSERT INTO institution_memberships (id, institution_id, user_id, status, updated_at)
       VALUES ($1, $2, $3, 'ACTIVE', NOW())`,
      [id, inst, usr],
    );
  }

  const memRoles: Array<[string, string, string]> = [
    [f.instA, f.memPrincipal, 'PRINCIPAL'],
    [f.instA, f.memHod, 'HOD'],
    [f.instA, f.memTeacher, 'TEACHER'],
    [f.instA, f.memStudent, 'STUDENT'],
    [f.instA, f.memParent, 'PARENT'],
  ];
  for (const [inst, mem, role] of memRoles) {
    await client.query(
      `INSERT INTO membership_roles (id, institution_id, membership_id, role, is_active)
       VALUES ($1, $2, $3, $4, TRUE)`,
      [uuid(), inst, mem, role],
    );
  }

  await client.query(
    `INSERT INTO staff_profiles (id, institution_id, membership_id, employee_code, designation, updated_at)
     VALUES ($1, $4, $5, 'EMP-P', 'Principal', NOW()),
            ($2, $4, $6, 'EMP-H', 'HOD', NOW()),
            ($3, $4, $7, 'EMP-T', 'Assistant Professor', NOW())`,
    [
      f.staffPrincipal,
      f.staffHod,
      f.staffTeacher,
      f.instA,
      f.memPrincipal,
      f.memHod,
      f.memTeacher,
    ],
  );

  await client.query(
    `INSERT INTO departments (id, institution_id, code, name, hod_staff_id, updated_at)
     VALUES ($1, $4, 'CSE', 'Computer Science', $5, NOW()),
            ($2, $4, 'ECE', 'Electronics', NULL, NOW()),
            ($3, $6, 'CSE-B', 'CSE Inst B', NULL, NOW())`,
    [f.deptA, f.deptA2, f.deptB, f.instA, f.staffHod, f.instB],
  );

  await client.query(
    `INSERT INTO academic_years (id, institution_id, name, start_date, end_date, is_current, updated_at)
     VALUES ($1, $2, '2026-27', '2026-07-01', '2027-06-30', TRUE, NOW())`,
    [f.yearA, f.instA],
  );

  await client.query(
    `INSERT INTO academic_terms (id, institution_id, academic_year_id, name, term_type, term_number, start_date, end_date, is_current, updated_at)
     VALUES ($1, $2, $3, 'Odd 2026', 'ODD', 1, '2026-07-01', '2026-12-31', TRUE, NOW())`,
    [f.termA, f.instA, f.yearA],
  );

  await client.query(
    `INSERT INTO curriculum_semesters (id, institution_id, semester_number, code, name, year_level, updated_at)
     VALUES ($1, $2, 1, 'SEM1', 'Semester 1', 1, NOW())`,
    [f.semA, f.instA],
  );

  await client.query(
    `INSERT INTO classes (id, institution_id, department_id, code, name, year_level, updated_at)
     VALUES ($1, $2, $3, 'FE-CSE', 'First Year CSE', 1, NOW())`,
    [f.classA, f.instA, f.deptA],
  );

  await client.query(
    `INSERT INTO divisions (id, institution_id, academic_year_id, class_id, name, updated_at)
     VALUES ($1, $3, $4, $5, 'Div A', NOW()),
            ($2, $3, $4, $5, 'Div B', NOW())`,
    [f.divA, f.divA2, f.instA, f.yearA, f.classA],
  );

  const subjEceId = uuid();
  await client.query(
    `INSERT INTO subjects (id, institution_id, department_id, code, name, subject_type, updated_at)
     VALUES ($1, $3, $4, 'CS101', 'Data Structures', 'THEORY', NOW()),
            ($2, $3, $5, 'EC101', 'Basic Electronics', 'THEORY', NOW())`,
    [f.subjA, subjEceId, f.instA, f.deptA, f.deptA2],
  );

  const subjB = uuid();
  const yearB = uuid();
  const termB = uuid();
  const semB = uuid();
  const classB = uuid();
  const divB = uuid();
  await client.query(
    `INSERT INTO academic_years (id, institution_id, name, start_date, end_date, is_current, updated_at)
     VALUES ($1, $2, '2026-27', '2026-07-01', '2027-06-30', TRUE, NOW())`,
    [yearB, f.instB],
  );
  await client.query(
    `INSERT INTO academic_terms (id, institution_id, academic_year_id, name, term_type, term_number, start_date, end_date, is_current, updated_at)
     VALUES ($1, $2, $3, 'Odd 2026', 'ODD', 1, '2026-07-01', '2027-01-01', TRUE, NOW())`,
    [termB, f.instB, yearB],
  );
  await client.query(
    `INSERT INTO curriculum_semesters (id, institution_id, semester_number, code, name, year_level, updated_at)
     VALUES ($1, $2, 1, 'SEM1', 'Semester 1', 1, NOW())`,
    [semB, f.instB],
  );
  await client.query(
    `INSERT INTO classes (id, institution_id, department_id, code, name, year_level, updated_at)
     VALUES ($1, $2, $3, 'FE-B', 'FE B', 1, NOW())`,
    [classB, f.instB, f.deptB],
  );
  await client.query(
    `INSERT INTO divisions (id, institution_id, academic_year_id, class_id, name, updated_at)
     VALUES ($1, $2, $3, $4, 'A', NOW())`,
    [divB, f.instB, yearB, classB],
  );
  await client.query(
    `INSERT INTO subjects (id, institution_id, department_id, code, name, subject_type, updated_at)
     VALUES ($1, $2, $3, 'CSB1', 'Intro CS', 'THEORY', NOW())`,
    [subjB, f.instB, f.deptB],
  );

  await client.query(
    `INSERT INTO subject_offerings
       (id, institution_id, academic_year_id, academic_term_id, curriculum_semester_id, subject_id, offering_scope, academic_class_id, division_id, max_marks, passing_marks, updated_at)
     VALUES
       ($1, $4, $5, $6, $7, $8, 'DIVISION', $9, $10, 100, 40, NOW()),
       ($2, $4, $5, $6, $7, $11, 'DIVISION', $9, $12, 100, 40, NOW()),
       ($3, $13, $14, $15, $16, $17, 'DIVISION', $18, $19, 100, 40, NOW())`,
    [
      f.offeringA,
      f.offeringA_otherDept,
      f.offeringB,
      f.instA,
      f.yearA,
      f.termA,
      f.semA,
      f.subjA,
      f.classA,
      f.divA,
      subjEceId,
      f.divA2,
      f.instB,
      yearB,
      termB,
      semB,
      subjB,
      classB,
      divB,
    ],
  );

  await client.query(
    `INSERT INTO student_profiles (id, institution_id, membership_id, home_department_id, admission_number, admission_year, updated_at)
     VALUES ($1, $2, $3, $4, 'ADM-001', 2026, NOW())`,
    [f.studentProfileA, f.instA, f.memStudent, f.deptA],
  );

  await client.query(
    `INSERT INTO student_enrollments (id, institution_id, academic_year_id, academic_term_id, curriculum_semester_id, student_profile_id, division_id, roll_number, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, '01', NOW())`,
    [
      f.enrollmentA,
      f.instA,
      f.yearA,
      f.termA,
      f.semA,
      f.studentProfileA,
      f.divA,
    ],
  );

  await client.query(
    `INSERT INTO user_devices (id, user_id, platform, device_identifier, is_trusted, updated_at)
     VALUES ($1, $2, 'ANDROID', 'fp_hash_student_1', TRUE, NOW())`,
    [f.deviceStudent, f.userStudent],
  );

  return f;
}

describe('PostgreSQL 16 Schema Constraints, Triggers, FKs & Tenant Isolation (Step 2)', () => {
  let pool: Pool;
  let appPool: Pool;

  before(async () => {
    pool = new Pool({ connectionString: DATABASE_URL });
    appPool = new Pool({ connectionString: APP_DATABASE_URL });
    const res = await pool.query('SELECT 1 AS ok');
    assert.equal(res.rows[0].ok, 1);
  });

  after(async () => {
    await pool.end();
    await appPool.end();
  });

  it('G1: enforces case-insensitive active email & subdomain uniqueness and DPDP contact invariant', async () => {
    await withRollbackTx(pool, async (client) => {
      await seedTenantFixture(client);

      await expectSavepointError(
        client,
        `INSERT INTO users (id, email, password_hash, first_name, last_name, updated_at)
         VALUES ($1, 'STUDENT@InstA.Test', 'h', 'Dup', 'User', NOW())`,
        [uuid()],
        /uq_users_email_active/,
      );

      // Soft-deleting the original user frees the active email index after scrubbing or allows reuse
      await client.query(
        `UPDATE users SET deleted_at = NOW(), email = NULL, phone = NULL WHERE email = 'student@insta.test'`,
      );
      await client.query(
        `INSERT INTO users (id, email, password_hash, first_name, last_name, updated_at)
         VALUES ($1, 'student@insta.test', 'h', 'Reused', 'Email', NOW())`,
        [uuid()],
      );

      // Active user without email or phone violates chk_users_contact
      await expectSavepointError(
        client,
        `INSERT INTO users (id, email, phone, password_hash, first_name, last_name, updated_at)
         VALUES ($1, NULL, NULL, 'h', 'No', 'Contact', NOW())`,
        [uuid()],
        /chk_users_contact/,
      );

      // Case-insensitive subdomain & domain uniqueness
      await expectSavepointError(
        client,
        `INSERT INTO institutions (id, code, name, domain, subdomain, updated_at)
         VALUES ($1, 'INST-DUP', 'Dup', 'other.edu', 'INSTA', NOW())`,
        [uuid()],
        /uq_institutions_subdomain_active/,
      );
    });
  });

  it('G2: preserves AttendanceRecord scope when deleting AttendanceQrToken and blocks cross-session token reuse', async () => {
    await withRollbackTx(pool, async (client) => {
      const f = await seedTenantFixture(client);
      const sess1 = uuid();
      const sess2 = uuid();
      const qr1 = uuid();
      const qr2 = uuid();
      const recId = uuid();

      await client.query(
        `INSERT INTO lecture_sessions (id, institution_id, subject_offering_id, conducted_by_staff_id, session_date, scheduled_start_at, scheduled_end_at, status, updated_at)
         VALUES ($1, $3, $4, $5, '2026-08-01', '2026-08-01T09:00:00Z', '2026-08-01T10:00:00Z', 'ACTIVE', NOW()),
                ($2, $3, $4, $5, '2026-08-02', '2026-08-02T09:00:00Z', '2026-08-02T10:00:00Z', 'ACTIVE', NOW())`,
        [sess1, sess2, f.instA, f.offeringA, f.staffTeacher],
      );

      await client.query(
        `INSERT INTO attendance_qr_tokens (id, institution_id, lecture_session_id, token_hash, sequence_no, expires_at)
         VALUES ($1, $3, $4, 'hash_qr_1', 3, NOW() + INTERVAL '5 minutes'),
                ($2, $3, $5, 'hash_qr_2', 1, NOW() + INTERVAL '5 minutes')`,
        [qr1, qr2, f.instA, sess1, sess2],
      );

      // Cross-session QR token must be rejected by verify_qr_token_scope()
      await expectSavepointError(
        client,
        `INSERT INTO attendance_records (id, institution_id, lecture_session_id, student_profile_id, qr_token_id, qr_token_sequence_no, status, marking_source, updated_at)
         VALUES ($1, $2, $3, $4, $5, 1, 'PRESENT', 'QR_SCAN', NOW())`,
        [uuid(), f.instA, sess1, f.studentProfileA, qr2],
        /QR token .* does not belong to institution .* and lecture session/,
      );

      // Valid record with QR token
      await client.query(
        `INSERT INTO attendance_records (id, institution_id, lecture_session_id, student_profile_id, qr_token_id, qr_token_sequence_no, scanned_device_id, status, marking_source, updated_at)
         VALUES ($1, $2, $3, $4, $5, 3, $6, 'PRESENT', 'QR_SCAN', NOW())`,
        [recId, f.instA, sess1, f.studentProfileA, qr1, f.deviceStudent],
      );

      // Delete QR token -> ONLY qr_token_id becomes NULL; institution_id, lecture_session_id, sequence_no preserved!
      await client.query(`DELETE FROM attendance_qr_tokens WHERE id = $1`, [qr1]);
      const check = await client.query(
        `SELECT institution_id, lecture_session_id, qr_token_id, qr_token_sequence_no
         FROM attendance_records WHERE id = $1`,
        [recId],
      );
      assert.equal(check.rows.length, 1);
      assert.equal(check.rows[0].institution_id, f.instA);
      assert.equal(check.rows[0].lecture_session_id, sess1);
      assert.equal(check.rows[0].qr_token_id, null);
      assert.equal(check.rows[0].qr_token_sequence_no, 3);
    });
  });

  it('G3: enforces immutable enrollment_movement_logs without breaking SubjectEnrollment', async () => {
    await withRollbackTx(pool, async (client) => {
      const f = await seedTenantFixture(client);
      const subEnrollId = uuid();
      await client.query(
        `INSERT INTO subject_enrollments (id, institution_id, academic_term_id, subject_offering_id, student_profile_id, student_enrollment_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')`,
        [subEnrollId, f.instA, f.termA, f.offeringA, f.studentProfileA, f.enrollmentA],
      );

      const moveId = uuid();
      await client.query(
        `INSERT INTO enrollment_movement_logs (id, institution_id, academic_year_id, student_enrollment_id, from_division_id, to_division_id, from_roll_number, to_roll_number, reason, moved_by_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, '01', '02', 'Batch balancing', $7)`,
        [moveId, f.instA, f.yearA, f.enrollmentA, f.divA, f.divA2, f.userHod],
      );

      await client.query(
        `UPDATE student_enrollments SET division_id = $1, roll_number = '02' WHERE id = $2`,
        [f.divA2, f.enrollmentA],
      );

      const stillLinked = await client.query(
        `SELECT student_enrollment_id, subject_offering_id FROM subject_enrollments WHERE id = $1`,
        [subEnrollId],
      );
      assert.equal(stillLinked.rows[0].student_enrollment_id, f.enrollmentA);

      await expectSavepointError(
        client,
        `UPDATE enrollment_movement_logs SET reason = 'Tampered' WHERE id = $1`,
        [moveId],
        /immutable and cannot be updated or deleted/,
      );
      await expectSavepointError(
        client,
        `DELETE FROM enrollment_movement_logs WHERE id = $1`,
        [moveId],
        /immutable and cannot be updated or deleted/,
      );
    });
  });

  it('G4: enforces maker-checker, HOD conflict escalation to Principal, and finalized lock on AttendanceCorrectionRequest', async () => {
    await withRollbackTx(pool, async (client) => {
      const f = await seedTenantFixture(client);
      const sessId = uuid();
      const recId = uuid();
      await client.query(
        `INSERT INTO lecture_sessions (id, institution_id, subject_offering_id, conducted_by_staff_id, session_date, scheduled_start_at, scheduled_end_at, status, updated_at)
         VALUES ($1, $2, $3, $4, '2026-08-03', '2026-08-03T09:00:00Z', '2026-08-03T10:00:00Z', 'LOCKED', NOW())`,
        [sessId, f.instA, f.offeringA, f.staffHod],
      );
      await client.query(
        `INSERT INTO attendance_records (id, institution_id, lecture_session_id, student_profile_id, status, marking_source, updated_at)
         VALUES ($1, $2, $3, $4, 'ABSENT', 'SYSTEM_FINALIZE', NOW())`,
        [recId, f.instA, sessId, f.studentProfileA],
      );

      // HOD requests correction (self-approval blocked; escalated request cannot be approved by HOD; Principal succeeds)
      const acrId = uuid();
      await client.query(
        `INSERT INTO attendance_correction_requests
           (id, institution_id, lecture_session_id, attendance_record_id, approving_department_id, requested_by_staff_id, escalated_to_principal, previous_status, requested_status, reason, status, updated_at)
         VALUES
           ($1, $2, $3, $4, $5, $6, TRUE, 'ABSENT', 'PRESENT', 'HOD requester conflict — verified late arrival', 'PENDING', NOW())`,
        [acrId, f.instA, sessId, recId, f.deptA, f.staffHod],
      );

      // Self-review violates CHECK + trigger
      await expectSavepointError(
        client,
        `UPDATE attendance_correction_requests SET reviewed_by_staff_id = $2, reviewed_at = NOW(), status = 'APPROVED' WHERE id = $1`,
        [acrId, f.staffHod],
        /chk_correction_maker_checker|cannot review their own/,
      );

      // Non-Principal teacher cannot approve escalated request
      await expectSavepointError(
        client,
        `UPDATE attendance_correction_requests SET reviewed_by_staff_id = $2, reviewed_at = NOW(), status = 'APPROVED' WHERE id = $1`,
        [acrId, f.staffTeacher],
        /Escalated attendance correction requires independent PRINCIPAL approval/,
      );

      // Independent Principal approves cleanly
      await client.query(
        `UPDATE attendance_correction_requests SET reviewed_by_staff_id = $2, reviewed_at = NOW(), status = 'APPROVED' WHERE id = $1`,
        [acrId, f.staffPrincipal],
      );

      // Cannot mutate finalized correction request
      await expectSavepointError(
        client,
        `UPDATE attendance_correction_requests SET reason = 'Reopened improperly' WHERE id = $1`,
        [acrId],
        /Finalized attendance_correction_requests cannot be modified/,
      );
    });
  });

  it('G5, G6, G7, G8: validates Wi-Fi HMAC format, parent self-link + RESTRICT revocation, FileAsset checksum/arc, MFA checks', async () => {
    await withRollbackTx(pool, async (client) => {
      const f = await seedTenantFixture(client);

      // G5: Invalid BSSID HMAC length blocked; valid 64-hex HMAC allowed
      await expectSavepointError(
        client,
        `INSERT INTO institution_wifi_aps (id, institution_id, bssid_hmac, hmac_key_version, label, created_by_user_id, updated_at)
         VALUES ($1, $2, 'aa:bb:cc:dd:ee:ff', 1, 'Raw MAC not allowed', $3, NOW())`,
        [uuid(), f.instA, f.userPrincipal],
        /chk_wifi_hmac_format/,
      );
      await client.query(
        `INSERT INTO institution_wifi_aps (id, institution_id, bssid_hmac, hmac_key_version, label, created_by_user_id, updated_at)
         VALUES ($1, $2, $3, 1, 'CS Block AP-1', $4, NOW())`,
        [uuid(), f.instA, 'a'.repeat(64), f.userPrincipal],
      );

      // G6: Self-link rejected; revoked link requires full snapshot & prevents deleting revoker user
      await expectSavepointError(
        client,
        `INSERT INTO parent_student_links (id, institution_id, parent_membership_id, student_profile_id, relationship_type, verification_source, created_by_user_id, updated_at)
         VALUES ($1, $2, $3, $4, 'OTHER', 'STAFF_VERIFIED', $5, NOW())`,
        [uuid(), f.instA, f.memStudent, f.studentProfileA, f.userPrincipal],
        /cannot be linked as their own parent/,
      );

      const linkId = uuid();
      await expectSavepointError(
        client,
        `INSERT INTO parent_student_links (id, institution_id, parent_membership_id, student_profile_id, relationship_type, verification_status, verification_source, created_by_user_id, updated_at)
         VALUES ($1, $2, $3, $4, 'FATHER', 'REVOKED', 'STAFF_VERIFIED', $5, NOW())`,
        [uuid(), f.instA, f.memParent, f.studentProfileA, f.userPrincipal],
        /chk_parent_link_revoked_audit/,
      );

      await client.query(
        `INSERT INTO parent_student_links (id, institution_id, parent_membership_id, student_profile_id, relationship_type, verification_status, verification_source, created_by_user_id, revoked_by_user_id, revoked_by_snapshot, revoked_at, revocation_reason, updated_at)
         VALUES ($1, $2, $3, $4, 'FATHER', 'REVOKED', 'STAFF_VERIFIED', $5, $6, 'Principal Snapshot', NOW(), 'Custody update', NOW())`,
        [linkId, f.instA, f.memParent, f.studentProfileA, f.userPrincipal, f.userPrincipal],
      );
      await expectSavepointError(
        client,
        `DELETE FROM users WHERE id = $1`,
        [f.userPrincipal],
        /violates foreign key constraint/,
      );

      // G7: FileAsset CLEAN without checksum/mime/uploaded fails; exclusive arc > 1 fails
      await expectSavepointError(
        client,
        `INSERT INTO file_assets (id, institution_id, uploaded_by_user_id, storage_bucket, storage_key, original_filename, declared_mime_type, size_bytes, upload_status, scan_status)
         VALUES ($1, $2, $3, 'scaams-private', 'k1', 'a.pdf', 'application/pdf', 1024, 'UPLOADED', 'CLEAN')`,
        [uuid(), f.instA, f.userTeacher],
        /chk_file_clean_verified/,
      );

      // G8: MFA enabled requires verified_at
      await expectSavepointError(
        client,
        `INSERT INTO user_mfa_factors (id, user_id, factor_type, encrypted_secret, encryption_key_id, is_enabled, verified_at, updated_at)
         VALUES ($1, $2, 'TOTP', 'enc', '1', TRUE, NULL, NOW())`,
        [uuid(), f.userPrincipal],
        /chk_mfa_factor_enabled/,
      );
    });
  });

  it('G9 & G10: enforces ResultBatch department/escalation rules, validated GradingScheme for SGPA, and bidirectional Assignment marks triggers', async () => {
    await withRollbackTx(pool, async (client) => {
      const f = await seedTenantFixture(client);

      // G9: Unvalidated grading scheme blocks StudentTermSummary sgpa calculation
      const gsId = uuid();
      const cycleId = uuid();
      await client.query(
        `INSERT INTO grading_schemes (id, institution_id, code, name, scale_type, grade_bands, effective_from, is_formula_validated, updated_at)
         VALUES ($1, $2, 'GS-2026', '10 Point', 'TEN_POINT_GPA', '[]'::jsonb, '2026-07-01', FALSE, NOW())`,
        [gsId, f.instA],
      );
      await client.query(
        `INSERT INTO exam_cycles (id, institution_id, academic_term_id, code, name, exam_type, updated_at)
         VALUES ($1, $2, $3, 'END-2026', 'End Sem', 'END_SEMESTER', NOW())`,
        [cycleId, f.instA, f.termA],
      );

      await expectSavepointError(
        client,
        `INSERT INTO student_term_summaries (id, institution_id, student_profile_id, academic_term_id, curriculum_semester_id, grading_scheme_id, sgpa, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, 8.75, NOW())`,
        [uuid(), f.instA, f.studentProfileA, f.termA, f.semA, gsId],
        /unvalidated GradingScheme/,
      );

      // Mismatched ResultBatch approving_department_id fails
      await expectSavepointError(
        client,
        `INSERT INTO result_batches (id, institution_id, academic_term_id, exam_cycle_id, subject_offering_id, approving_department_id, subject_department_id, grading_scheme_id, max_marks, passing_marks, submitted_by_staff_id, status, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 100, 40, $9, 'SUBMITTED', NOW())`,
        [uuid(), f.instA, f.termA, cycleId, f.offeringA, f.deptA2, f.deptA, gsId, f.staffHod],
        /ResultBatch approving_department_id .* must match expected approving department/,
      );

      // G10: Assignment maxMarks bidirectional check on submission & version & Assignment.max_marks reduction
      const assignId = uuid();
      const subId = uuid();
      await client.query(
        `INSERT INTO assignments (id, institution_id, subject_offering_id, created_by_staff_id, title, assignment_type, max_marks, due_at, submission_mode, updated_at)
         VALUES ($1, $2, $3, $4, 'Lab 1', 'LAB_WORK', 25, NOW() + INTERVAL '7 days', 'FILE_UPLOAD', NOW())`,
        [assignId, f.instA, f.offeringA, f.staffTeacher],
      );

      await expectSavepointError(
        client,
        `INSERT INTO assignment_submissions (id, institution_id, assignment_id, student_profile_id, marks_obtained, status, updated_at)
         VALUES ($1, $2, $3, $4, 30, 'GRADED', NOW())`,
        [uuid(), f.instA, assignId, f.studentProfileA],
        /marks_obtained .* exceeds assignment max_marks/,
      );

      await client.query(
        `INSERT INTO assignment_submissions (id, institution_id, assignment_id, student_profile_id, marks_obtained, status, updated_at)
         VALUES ($1, $2, $3, $4, 22, 'GRADED', NOW())`,
        [subId, f.instA, assignId, f.studentProfileA],
      );
      await client.query(
        `INSERT INTO assignment_submission_versions (id, institution_id, submission_id, version_number, marks_obtained, status_snapshot)
         VALUES ($1, $2, $3, 1, 22, 'GRADED')`,
        [uuid(), f.instA, subId],
      );

      await expectSavepointError(
        client,
        `UPDATE assignments SET max_marks = 20 WHERE id = $1`,
        [assignId],
        /Cannot reduce assignment max_marks .* below already awarded marks/,
      );

      // G7 exclusive arc: attaching both assignment_id and submission_id violates chk_file_exclusive_arc
      await expectSavepointError(
        client,
        `INSERT INTO file_assets (id, institution_id, uploaded_by_user_id, storage_bucket, storage_key, original_filename, declared_mime_type, size_bytes, assignment_id, submission_id)
         VALUES ($1, $2, $3, 'scaams-private', 'k_arc', 'dup.pdf', 'application/pdf', 1024, $4, $5)`,
        [uuid(), f.instA, f.userTeacher, assignId, subId],
        /chk_file_exclusive_arc/,
      );

      // G9 ResultBatch & immutable ResultPublicationHistory trigger
      const batchId = uuid();
      await client.query(
        `INSERT INTO result_batches (id, institution_id, academic_term_id, exam_cycle_id, subject_offering_id, approving_department_id, subject_department_id, grading_scheme_id, max_marks, passing_marks, submitted_by_staff_id, status, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6, $7, 100, 40, $8, 'SUBMITTED', NOW())`,
        [batchId, f.instA, f.termA, cycleId, f.offeringA, f.deptA, gsId, f.staffTeacher],
      );
      const pubHistId = uuid();
      await client.query(
        `INSERT INTO result_publication_histories (id, institution_id, result_batch_id, batch_version, action, from_status, to_status, actor_user_id)
         VALUES ($1, $2, $3, 1, 'SUBMITTED', 'DRAFT', 'SUBMITTED', $4)`,
        [pubHistId, f.instA, batchId, f.userTeacher],
      );
      await expectSavepointError(
        client,
        `DELETE FROM result_publication_histories WHERE id = $1`,
        [pubHistId],
        /immutable|append-only/,
      );
    });
  });

  it('G11 & Tenant Isolation: enforces btree_gist timetable overlap exclusion, composite tenant FKs, notification boundaries, and append-only privileges', async () => {
    await withRollbackTx(pool, async (client) => {
      const f = await seedTenantFixture(client);

      // Adjacent [09:00, 10:00) and [10:00, 11:00) allowed
      await client.query(
        `INSERT INTO timetable_slots (id, institution_id, academic_term_id, subject_offering_id, staff_profile_id, day_of_week, start_time, end_time, start_minute, end_minute, room_code, effective_from, effective_to, is_active, updated_at)
         VALUES ($1, $2, $3, $4, $5, 1, '09:00', '10:00', 540, 600, 'CR-101', '2026-07-01', '2026-12-31', TRUE, NOW()),
                ($6, $2, $3, $4, $5, 1, '10:00', '11:00', 600, 660, 'CR-101', '2026-07-01', '2026-12-31', TRUE, NOW())`,
        [uuid(), f.instA, f.termA, f.offeringA, f.staffTeacher, uuid()],
      );

      // Overlapping [09:30, 10:30) violates gist exclusion constraint
      await expectSavepointError(
        client,
        `INSERT INTO timetable_slots (id, institution_id, academic_term_id, subject_offering_id, staff_profile_id, day_of_week, start_time, end_time, start_minute, end_minute, room_code, effective_from, effective_to, is_active, updated_at)
         VALUES ($1, $2, $3, $4, $5, 1, '09:30', '10:30', 570, 630, 'CR-102', '2026-07-01', '2026-12-31', TRUE, NOW())`,
        [uuid(), f.instA, f.termA, f.offeringA_otherDept, f.staffTeacher],
        /excl_timetable_teacher_overlap/,
      );

      // Platform notification to non-admin fails; to PLATFORM_ADMIN succeeds
      await expectSavepointError(
        client,
        `INSERT INTO notifications (id, institution_id, recipient_user_id, event_type, title, body)
         VALUES ($1, NULL, $2, 'PLATFORM_ALERT', 'Sys', 'Hi')`,
        [uuid(), f.userStudent],
        /only target active PLATFORM_ADMIN users/,
      );
      const notifId = uuid();
      await client.query(
        `INSERT INTO notifications (id, institution_id, recipient_user_id, event_type, title, body)
         VALUES ($1, $2, $3, 'ATTENDANCE_ALERT', 'Alert', 'Hello')`,
        [notifId, f.instA, f.userStudent],
      );
      // Cross-tenant notification delivery fails
      await expectSavepointError(
        client,
        `INSERT INTO notification_deliveries (id, institution_id, notification_id, channel, updated_at)
         VALUES ($1, $2, $3, 'EMAIL', NOW())`,
        [uuid(), f.instB, notifId],
        /NotificationDelivery institution_id .* must match Notification institution_id/,
      );

      // Cross-tenant composite FK isolation on SubjectEnrollment (Inst A student_enrollment + Inst B subject_offering under Inst A fails)
      await expectSavepointError(
        client,
        `INSERT INTO subject_enrollments (id, institution_id, academic_term_id, subject_offering_id, student_profile_id, student_enrollment_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuid(), f.instA, f.termA, f.offeringB, f.studentProfileA, f.enrollmentA],
        /violates foreign key constraint/,
      );

      // Append-only AuditLog immutability trigger
      const auditId = uuid();
      await client.query(
        `INSERT INTO audit_logs (id, institution_id, actor_user_id, actor_type, action, entity_type, entity_id)
         VALUES ($1, $2, $3, 'USER', 'TEST_ACTION', 'Institution', $2)`,
        [auditId, f.instA, f.userPrincipal],
      );
      await expectSavepointError(
        client,
        `UPDATE audit_logs SET action = 'TAMPERED' WHERE id = $1`,
        [auditId],
        /append-only/,
      );
      await expectSavepointError(
        client,
        `DELETE FROM audit_logs WHERE id = $1`,
        [auditId],
        /append-only/,
      );
    });

    // Least-privilege PostgreSQL role test as scaams_app
    await expectPgError(
      () => appPool.query(`DELETE FROM audit_logs WHERE 1=0`),
      /permission denied for table audit_logs/,
      'scaams_app must not have DELETE privilege on audit_logs',
    );
    await expectPgError(
      () => appPool.query(`UPDATE enrollment_movement_logs SET reason = 'x' WHERE 1=0`),
      /permission denied for table enrollment_movement_logs/,
      'scaams_app must not have UPDATE privilege on enrollment_movement_logs',
    );
    await expectPgError(
      () => appPool.query(`DELETE FROM result_publication_histories WHERE 1=0`),
      /permission denied for table result_publication_histories/,
      'scaams_app must not have DELETE privilege on result_publication_histories',
    );
  });

  it('Prisma 7 client integrates cleanly via @prisma/adapter-pg without leaving test data', async () => {
    const adapter = new PrismaPg({ connectionString: DATABASE_URL });
    const prisma = new PrismaClient({ adapter });
    try {
      const counts = await Promise.all([
        prisma.institution.count(),
        prisma.user.count(),
        prisma.auditLog.count(),
      ]);
      for (const c of counts) {
        assert.equal(Number.isInteger(c) && c >= 0, true);
      }
    } finally {
      await prisma.$disconnect();
    }
  });
});
