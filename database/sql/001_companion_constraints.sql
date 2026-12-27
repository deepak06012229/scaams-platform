-- ============================================================================
-- SCAAMS 2.0 — Companion PostgreSQL 16+ Constraints, Indexes, Exclusions & Triggers
-- Applied as part of Initial Migration after Prisma DDL generation.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================================
-- 1. FUNCTIONAL & PARTIAL UNIQUE INDEXES (BEYOND PRISMA PSL)
-- ============================================================================
CREATE UNIQUE INDEX uq_institutions_domain_active
  ON institutions (LOWER(domain))
  WHERE domain IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_institutions_subdomain_active
  ON institutions (LOWER(subdomain))
  WHERE subdomain IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_users_email_active
  ON users (LOWER(email))
  WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_users_legacy_ref
  ON users (legacy_reference)
  WHERE legacy_reference IS NOT NULL;

CREATE UNIQUE INDEX uq_academic_year_current
  ON academic_years (institution_id)
  WHERE is_current = TRUE;

CREATE UNIQUE INDEX uq_academic_term_current
  ON academic_terms (institution_id)
  WHERE is_current = TRUE;

-- SubjectOffering scope-aware uniqueness
CREATE UNIQUE INDEX uq_offering_division
  ON subject_offerings (institution_id, academic_term_id, division_id, subject_id)
  WHERE offering_scope = 'DIVISION';

CREATE UNIQUE INDEX uq_offering_batch
  ON subject_offerings (institution_id, academic_term_id, division_id, division_batch_id, subject_id)
  WHERE offering_scope = 'DIVISION_BATCH';

CREATE UNIQUE INDEX uq_offering_elective_class
  ON subject_offerings (institution_id, academic_term_id, curriculum_semester_id, academic_class_id, subject_id)
  WHERE offering_scope = 'ELECTIVE' AND division_id IS NULL AND academic_class_id IS NOT NULL;

CREATE UNIQUE INDEX uq_offering_elective_inst
  ON subject_offerings (institution_id, academic_term_id, curriculum_semester_id, subject_id)
  WHERE offering_scope = 'ELECTIVE' AND division_id IS NULL AND academic_class_id IS NULL;

CREATE UNIQUE INDEX uq_subject_teachers_primary
  ON subject_teachers (institution_id, subject_offering_id)
  WHERE is_primary = TRUE AND unassigned_at IS NULL;

-- Anti-Proxy 1-Device-Per-Lecture Default Lock (respects audited exceptions)
CREATE UNIQUE INDEX uq_attendance_device_per_lecture
  ON attendance_records (institution_id, lecture_session_id, scanned_device_id)
  WHERE scanned_device_id IS NOT NULL AND is_device_exception = FALSE;

-- Single pending correction request per attendance record
CREATE UNIQUE INDEX uq_acr_one_pending_per_record
  ON attendance_correction_requests (institution_id, attendance_record_id)
  WHERE status = 'PENDING';

-- Idempotent lecture generation from weekly timetable slot
CREATE UNIQUE INDEX uq_lecture_timetable_date
  ON lecture_sessions (institution_id, timetable_slot_id, session_date)
  WHERE timetable_slot_id IS NOT NULL AND status <> 'CANCELLED';

-- Unique activity certificate numbers when assigned
CREATE UNIQUE INDEX uq_activity_cert_number
  ON activity_registrations (institution_id, certificate_number)
  WHERE certificate_number IS NOT NULL;

-- At most one active/trial/past_due SaaS subscription per institution
CREATE UNIQUE INDEX uq_inst_active_subscription
  ON institution_subscriptions (institution_id)
  WHERE status IN ('TRIAL', 'ACTIVE', 'PAST_DUE');

-- Legacy ETL Idempotency Partial Unique Indexes
CREATE UNIQUE INDEX uq_dept_legacy ON departments (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_year_legacy ON academic_years (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_term_legacy ON academic_terms (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_class_legacy ON classes (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_div_legacy ON divisions (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_subject_legacy ON subjects (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_student_legacy ON student_profiles (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_staff_legacy ON staff_profiles (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_enrollment_legacy ON student_enrollments (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_lecture_legacy ON lecture_sessions (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_attendance_legacy ON attendance_records (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_assignment_legacy ON assignments (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_resource_legacy ON course_resources (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_offering_legacy ON subject_offerings (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_submission_legacy ON assignment_submissions (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_exam_cycle_legacy ON exam_cycles (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_result_batch_legacy ON result_batches (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_student_result_legacy ON student_results (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_term_summary_legacy ON student_term_summaries (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;

-- ============================================================================
-- 2. QUERY-JUSTIFIED PERFORMANCE PARTIAL INDEXES
-- ============================================================================
CREATE INDEX idx_outbox_dispatch
  ON outbox_events (status, next_attempt_at, created_at)
  WHERE status IN ('PENDING', 'FAILED_RETRY');

CREATE INDEX idx_notifications_unread
  ON notifications (institution_id, recipient_user_id, created_at DESC)
  WHERE read_at IS NULL AND institution_id IS NOT NULL;

CREATE INDEX idx_notifications_platform
  ON notifications (recipient_user_id, created_at DESC)
  WHERE institution_id IS NULL;

CREATE INDEX idx_lecture_auto_lock
  ON lecture_sessions (institution_id, scheduled_end_at)
  WHERE status = 'ACTIVE';

-- ============================================================================
-- 3. TIMETABLE OVERLAP EXCLUSION CONSTRAINTS (G11)
-- ============================================================================
ALTER TABLE timetable_slots ADD CONSTRAINT excl_timetable_teacher_overlap
  EXCLUDE USING gist (
    institution_id WITH =,
    academic_term_id WITH =,
    staff_profile_id WITH =,
    day_of_week WITH =,
    int4range(start_minute, end_minute) WITH &&,
    daterange(effective_from, effective_to, '[]') WITH &&
  ) WHERE (is_active = TRUE);

ALTER TABLE timetable_slots ADD CONSTRAINT excl_timetable_room_overlap
  EXCLUDE USING gist (
    institution_id WITH =,
    academic_term_id WITH =,
    room_code WITH =,
    day_of_week WITH =,
    int4range(start_minute, end_minute) WITH &&,
    daterange(effective_from, effective_to, '[]') WITH &&
  ) WHERE (is_active = TRUE AND room_code IS NOT NULL);

ALTER TABLE timetable_slots ADD CONSTRAINT excl_timetable_offering_overlap
  EXCLUDE USING gist (
    institution_id WITH =,
    academic_term_id WITH =,
    subject_offering_id WITH =,
    day_of_week WITH =,
    int4range(start_minute, end_minute) WITH &&,
    daterange(effective_from, effective_to, '[]') WITH &&
  ) WHERE (is_active = TRUE);

-- ============================================================================
-- 4. DOMAIN & INVARIANT CHECK CONSTRAINTS
-- ============================================================================
ALTER TABLE users ADD CONSTRAINT chk_users_contact
  CHECK (deleted_at IS NOT NULL OR email IS NOT NULL OR phone IS NOT NULL);
ALTER TABLE users ADD CONSTRAINT chk_users_failed_logins
  CHECK (failed_login_attempts >= 0);

ALTER TABLE auth_sessions ADD CONSTRAINT chk_auth_session_revoked_reason
  CHECK (revoked_at IS NULL OR revocation_reason IS NOT NULL);
ALTER TABLE auth_security_tokens ADD CONSTRAINT chk_security_token_bounds
  CHECK (expires_at > created_at AND attempt_count >= 0);
ALTER TABLE user_mfa_factors ADD CONSTRAINT chk_mfa_factor_enabled
  CHECK (is_enabled = FALSE OR verified_at IS NOT NULL);

ALTER TABLE institution_invitations ADD CONSTRAINT chk_invitation_contact
  CHECK (email IS NOT NULL OR phone IS NOT NULL);
ALTER TABLE institution_invitations ADD CONSTRAINT chk_invitation_parent_target CHECK (
  (student_profile_id IS NULL AND relationship_type IS NULL)
  OR (intended_role = 'PARENT' AND student_profile_id IS NOT NULL AND relationship_type IS NOT NULL)
);

ALTER TABLE parent_student_links ADD CONSTRAINT chk_parent_link_revoked_audit CHECK (
  verification_status <> 'REVOKED'
  OR (revoked_by_user_id IS NOT NULL AND revoked_by_snapshot IS NOT NULL AND revoked_at IS NOT NULL AND revocation_reason IS NOT NULL)
);

ALTER TABLE academic_years ADD CONSTRAINT chk_academic_year_dates CHECK (end_date > start_date);
ALTER TABLE academic_terms ADD CONSTRAINT chk_academic_term_dates CHECK (end_date > start_date);
ALTER TABLE academic_terms ADD CONSTRAINT chk_academic_term_num CHECK (term_number BETWEEN 1 AND 4);
ALTER TABLE curriculum_semesters ADD CONSTRAINT chk_curriculum_sem_num CHECK (semester_number BETWEEN 1 AND 12);
ALTER TABLE curriculum_semesters ADD CONSTRAINT chk_curriculum_sem_year CHECK (year_level BETWEEN 1 AND 6);
ALTER TABLE classes ADD CONSTRAINT chk_classes_year_level CHECK (year_level BETWEEN 1 AND 10);
ALTER TABLE divisions ADD CONSTRAINT chk_divisions_capacity CHECK (max_capacity IS NULL OR max_capacity > 0);
ALTER TABLE division_batches ADD CONSTRAINT chk_batches_capacity CHECK (max_capacity IS NULL OR max_capacity > 0);

ALTER TABLE subjects ADD CONSTRAINT chk_subjects_marks CHECK (
  credits >= 0 AND default_max_marks > 0 AND default_passing_marks >= 0 AND default_passing_marks <= default_max_marks
);
ALTER TABLE subject_offerings ADD CONSTRAINT chk_offering_marks CHECK (max_marks > 0 AND passing_marks >= 0 AND passing_marks <= max_marks);
ALTER TABLE subject_offerings ADD CONSTRAINT chk_offering_scope_consistency CHECK (
  (offering_scope = 'DIVISION' AND academic_class_id IS NOT NULL AND division_id IS NOT NULL AND division_batch_id IS NULL)
  OR (offering_scope = 'DIVISION_BATCH' AND academic_class_id IS NOT NULL AND division_id IS NOT NULL AND division_batch_id IS NOT NULL)
  OR (offering_scope = 'ELECTIVE' AND division_batch_id IS NULL AND (division_id IS NULL OR academic_class_id IS NOT NULL))
);

ALTER TABLE lecture_sessions ADD CONSTRAINT chk_lecture_window CHECK (scheduled_end_at > scheduled_start_at);
ALTER TABLE lecture_sessions ADD CONSTRAINT chk_qr_rotation CHECK (qr_rotation_seconds BETWEEN 5 AND 120);
ALTER TABLE lecture_sessions ADD CONSTRAINT chk_geofence_fields CHECK (
  require_geofence = FALSE OR (geofence_lat IS NOT NULL AND geofence_lng IS NOT NULL AND geofence_radius_m > 0)
);
ALTER TABLE attendance_qr_tokens ADD CONSTRAINT chk_qr_expiry CHECK (expires_at > issued_at);
ALTER TABLE attendance_records ADD CONSTRAINT chk_device_exception_audit CHECK (
  is_device_exception = FALSE OR (device_exception_reason IS NOT NULL AND device_exception_approved_by_user_id IS NOT NULL)
);
ALTER TABLE attendance_scan_attempts ADD CONSTRAINT chk_scan_risk_score CHECK (risk_score BETWEEN 0 AND 100);
ALTER TABLE institution_wifi_aps ADD CONSTRAINT chk_wifi_hmac_format CHECK (char_length(bssid_hmac) = 64 AND hmac_key_version >= 1);

ALTER TABLE attendance_correction_requests ADD CONSTRAINT chk_correction_status_diff CHECK (previous_status <> requested_status);
ALTER TABLE attendance_correction_requests ADD CONSTRAINT chk_correction_maker_checker CHECK (
  reviewed_by_staff_id IS NULL OR requested_by_staff_id <> reviewed_by_staff_id
);
ALTER TABLE attendance_correction_requests ADD CONSTRAINT chk_acr_decision_audit CHECK (
  status = 'PENDING' OR (reviewed_by_staff_id IS NOT NULL AND reviewed_at IS NOT NULL)
);

ALTER TABLE assignments ADD CONSTRAINT chk_assignment_marks CHECK (
  max_marks > 0 AND (passing_marks IS NULL OR (passing_marks >= 0 AND passing_marks <= max_marks))
);
ALTER TABLE assignments ADD CONSTRAINT chk_assignment_cutoff CHECK (late_cutoff_at IS NULL OR late_cutoff_at >= due_at);
ALTER TABLE assignment_submissions ADD CONSTRAINT chk_submission_marks CHECK (
  attempt_count >= 1 AND (marks_obtained IS NULL OR marks_obtained >= 0)
);
ALTER TABLE assignment_submission_versions ADD CONSTRAINT chk_submission_version_bounds CHECK (
  version_number >= 1 AND (marks_obtained IS NULL OR marks_obtained >= 0)
);
ALTER TABLE file_assets ADD CONSTRAINT chk_file_size CHECK (size_bytes > 0);
ALTER TABLE file_assets ADD CONSTRAINT chk_file_exclusive_arc CHECK (
  num_nonnulls(assignment_id, submission_id, submission_version_id, course_resource_id, attendance_correction_id, announcement_id, activity_id) <= 1
);
ALTER TABLE file_assets ADD CONSTRAINT chk_file_clean_verified CHECK (
  scan_status <> 'CLEAN'
  OR (upload_status = 'UPLOADED' AND checksum_sha256 IS NOT NULL AND detected_mime_type IS NOT NULL AND scanned_at IS NOT NULL)
);

ALTER TABLE grading_schemes ADD CONSTRAINT chk_grading_scheme_pct CHECK (passing_percentage BETWEEN 0 AND 100);
ALTER TABLE grading_schemes ADD CONSTRAINT chk_grading_scheme_pts CHECK (max_grade_points IS NULL OR max_grade_points > 0);
ALTER TABLE grading_schemes ADD CONSTRAINT chk_grading_scheme_dates CHECK (effective_to IS NULL OR effective_to >= effective_from);
ALTER TABLE grading_schemes ADD CONSTRAINT chk_grading_formula_validated CHECK (
  is_formula_validated = FALSE OR (formula_validated_by_user_id IS NOT NULL AND formula_validated_at IS NOT NULL)
);

ALTER TABLE subject_assessment_components ADD CONSTRAINT chk_component_bounds CHECK (
  max_marks > 0 AND min_passing_marks >= 0 AND min_passing_marks <= max_marks AND weight_percentage > 0 AND weight_percentage <= 100
);
ALTER TABLE exam_cycles ADD CONSTRAINT chk_exam_submission_window CHECK (
  submission_closes_at IS NULL OR submission_opens_at IS NULL OR submission_closes_at > submission_opens_at
);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_marks CHECK (max_marks > 0 AND passing_marks >= 0 AND passing_marks <= max_marks);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_scheme_required CHECK (
  status IN ('DRAFT', 'REVISION_REQUESTED') OR grading_scheme_id IS NOT NULL
);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_maker_checker_l1 CHECK (
  submitted_by_staff_id IS NULL OR reviewed_by_staff_id IS NULL OR submitted_by_staff_id <> reviewed_by_staff_id
);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_maker_checker_l2 CHECK (
  submitted_by_staff_id IS NULL OR secondary_reviewed_by_staff_id IS NULL OR submitted_by_staff_id <> secondary_reviewed_by_staff_id
);
ALTER TABLE student_results ADD CONSTRAINT chk_result_marks CHECK (
  total_max_marks > 0 AND (total_marks_obtained IS NULL OR (total_marks_obtained >= 0 AND total_marks_obtained <= total_max_marks))
);
ALTER TABLE student_results ADD CONSTRAINT chk_result_absent CHECK ((is_absent = TRUE AND total_marks_obtained IS NULL) OR (is_absent = FALSE));
ALTER TABLE student_results ADD CONSTRAINT chk_result_withheld_audit CHECK (
  is_withheld = FALSE OR (withheld_reason IS NOT NULL AND withheld_by_user_id IS NOT NULL AND withheld_at IS NOT NULL)
);
ALTER TABLE student_component_marks ADD CONSTRAINT chk_component_marks CHECK (
  max_marks_snapshot > 0 AND (marks_obtained IS NULL OR (marks_obtained >= 0 AND marks_obtained <= max_marks_snapshot))
);
ALTER TABLE student_component_marks ADD CONSTRAINT chk_component_absent CHECK ((is_absent = TRUE AND marks_obtained IS NULL) OR (is_absent = FALSE));
ALTER TABLE student_term_summaries ADD CONSTRAINT chk_term_credits CHECK (
  total_credits_attempted >= 0 AND total_credits_earned >= 0 AND total_credits_earned <= total_credits_attempted
);
ALTER TABLE result_correction_requests ADD CONSTRAINT chk_result_correction_maker_checker CHECK (
  reviewed_by_staff_id IS NULL OR requested_by_staff_id <> reviewed_by_staff_id
);

ALTER TABLE notifications ADD CONSTRAINT chk_notification_tenant_boundary CHECK (
  (institution_id IS NOT NULL AND event_type NOT LIKE 'PLATFORM_%')
  OR (institution_id IS NULL AND event_type LIKE 'PLATFORM_%')
);
ALTER TABLE outbox_events ADD CONSTRAINT chk_outbox_bounds CHECK (attempt_count >= 0 AND max_attempts >= 1);
ALTER TABLE async_job_records ADD CONSTRAINT chk_async_job_counts CHECK (
  total_items >= 0 AND processed_items >= 0 AND error_count >= 0
);

ALTER TABLE timetable_slots ADD CONSTRAINT chk_timetable_bounds CHECK (
  day_of_week BETWEEN 1 AND 7 AND start_minute >= 0 AND end_minute <= 1440 AND end_minute > start_minute AND effective_to >= effective_from
);
ALTER TABLE timetable_exceptions ADD CONSTRAINT chk_timetable_exception_fields CHECK (
  (exception_type <> 'SUBSTITUTED' OR substitute_staff_id IS NOT NULL)
  AND (new_start_minute IS NULL OR new_end_minute > new_start_minute)
);
ALTER TABLE curriculum_units ADD CONSTRAINT chk_curriculum_unit_bounds CHECK (
  unit_number >= 1 AND planned_hours >= 0 AND (weightage_pct IS NULL OR (weightage_pct >= 0 AND weightage_pct <= 100))
);
ALTER TABLE curriculum_topics ADD CONSTRAINT chk_curriculum_topic_bounds CHECK (topic_number >= 1 AND planned_hours >= 0);
ALTER TABLE announcements ADD CONSTRAINT chk_announcement_dates CHECK (expires_at IS NULL OR published_at IS NULL OR expires_at > published_at);
ALTER TABLE announcement_targets ADD CONSTRAINT chk_announcement_target_scope CHECK (
  num_nonnulls(department_id, academic_class_id, division_id, subject_offering_id) <= 1
  AND (department_id IS NOT NULL OR academic_class_id IS NOT NULL OR division_id IS NOT NULL OR subject_offering_id IS NOT NULL OR target_role IS NOT NULL)
);
ALTER TABLE extracurricular_activities ADD CONSTRAINT chk_activity_bounds CHECK (
  end_at > start_at
  AND (max_participants IS NULL OR max_participants > 0)
  AND (registration_closes_at IS NULL OR registration_opens_at IS NULL OR registration_closes_at > registration_opens_at)
);
ALTER TABLE enrollment_movement_logs ADD CONSTRAINT chk_enrollment_movement_diff CHECK (
  from_division_id <> to_division_id OR from_batch_id IS DISTINCT FROM to_batch_id OR from_roll_number <> to_roll_number
);

ALTER TABLE retention_policies ADD CONSTRAINT chk_retention_days CHECK (retention_days > 0);
ALTER TABLE legal_holds ADD CONSTRAINT chk_legal_hold_scope CHECK (
  (scope_type = 'INSTITUTION' AND scope_entity_id IS NULL)
  OR (scope_type <> 'INSTITUTION' AND scope_entity_id IS NOT NULL)
);
ALTER TABLE audit_logs ADD CONSTRAINT chk_audit_role_exclusivity CHECK (
  NOT (actor_role IS NOT NULL AND actor_platform_role IS NOT NULL)
);

-- ============================================================================
-- 5. IMMUTABILITY & DOMAIN INTEGRITY TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be updated or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE OR REPLACE FUNCTION prevent_enrollment_movement_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'enrollment_movement_logs is immutable and cannot be updated or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_enrollment_movement_immutable
  BEFORE UPDATE OR DELETE ON enrollment_movement_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_enrollment_movement_mutation();

CREATE OR REPLACE FUNCTION prevent_result_pub_history_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'result_publication_histories is append-only and cannot be updated or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_result_pub_history_immutable
  BEFORE UPDATE OR DELETE ON result_publication_histories
  FOR EACH ROW EXECUTE FUNCTION prevent_result_pub_history_mutation();

CREATE OR REPLACE FUNCTION prevent_parent_self_link() RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM student_profiles sp
    WHERE sp.institution_id = NEW.institution_id
      AND sp.id = NEW.student_profile_id
      AND sp.membership_id = NEW.parent_membership_id
  ) THEN
    RAISE EXCEPTION 'A student membership cannot be linked as their own parent';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_parent_student_no_self_link
  BEFORE INSERT OR UPDATE ON parent_student_links
  FOR EACH ROW EXECUTE FUNCTION prevent_parent_self_link();

CREATE OR REPLACE FUNCTION verify_qr_token_scope() RETURNS TRIGGER AS $$
DECLARE
  token_inst_id UUID;
  token_session_id UUID;
BEGIN
  IF NEW.qr_token_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT t.institution_id, t.lecture_session_id
    INTO token_inst_id, token_session_id
  FROM attendance_qr_tokens t
  WHERE t.id = NEW.qr_token_id;

  IF token_inst_id IS DISTINCT FROM NEW.institution_id OR token_session_id IS DISTINCT FROM NEW.lecture_session_id THEN
    RAISE EXCEPTION 'QR token (%) does not belong to institution (%) and lecture session (%)', NEW.qr_token_id, NEW.institution_id, NEW.lecture_session_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_attendance_record_qr_scope
  BEFORE INSERT OR UPDATE ON attendance_records
  FOR EACH ROW EXECUTE FUNCTION verify_qr_token_scope();

CREATE TRIGGER trg_attendance_scan_attempt_qr_scope
  BEFORE INSERT OR UPDATE ON attendance_scan_attempts
  FOR EACH ROW EXECUTE FUNCTION verify_qr_token_scope();

CREATE OR REPLACE FUNCTION verify_component_mark_offering() RETURNS TRIGGER AS $$
DECLARE
  batch_offering_id UUID;
  comp_offering_id UUID;
BEGIN
  SELECT rb.subject_offering_id INTO batch_offering_id
  FROM student_results sr
  JOIN result_batches rb ON rb.institution_id = sr.institution_id AND rb.id = sr.result_batch_id
  WHERE sr.institution_id = NEW.institution_id AND sr.id = NEW.student_result_id;

  SELECT sac.subject_offering_id INTO comp_offering_id
  FROM subject_assessment_components sac
  WHERE sac.institution_id = NEW.institution_id AND sac.id = NEW.assessment_component_id;

  IF batch_offering_id IS DISTINCT FROM comp_offering_id THEN
    RAISE EXCEPTION 'Assessment component does not belong to the result batch subject offering';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_component_mark_same_offering
  BEFORE INSERT OR UPDATE ON student_component_marks
  FOR EACH ROW EXECUTE FUNCTION verify_component_mark_offering();

CREATE OR REPLACE FUNCTION verify_submission_marks_within_max() RETURNS TRIGGER AS $$
DECLARE
  assignment_max NUMERIC(6,2);
  target_assignment_id UUID;
BEGIN
  IF NEW.marks_obtained IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'assignment_submissions' THEN
    target_assignment_id := NEW.assignment_id;
  ELSE
    SELECT s.assignment_id INTO target_assignment_id
    FROM assignment_submissions s
    WHERE s.institution_id = NEW.institution_id AND s.id = NEW.submission_id;
  END IF;

  SELECT a.max_marks INTO assignment_max
  FROM assignments a
  WHERE a.institution_id = NEW.institution_id AND a.id = target_assignment_id;

  IF assignment_max IS NULL OR NEW.marks_obtained > assignment_max THEN
    RAISE EXCEPTION 'marks_obtained (%) exceeds assignment max_marks (%)', NEW.marks_obtained, assignment_max;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_submission_marks_within_max
  BEFORE INSERT OR UPDATE ON assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION verify_submission_marks_within_max();

CREATE TRIGGER trg_submission_version_marks_within_max
  BEFORE INSERT OR UPDATE ON assignment_submission_versions
  FOR EACH ROW EXECUTE FUNCTION verify_submission_marks_within_max();

CREATE OR REPLACE FUNCTION prevent_assignment_max_marks_underflow() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.max_marks < OLD.max_marks THEN
    IF EXISTS (
      SELECT 1 FROM assignment_submissions s
      WHERE s.institution_id = NEW.institution_id
        AND s.assignment_id = NEW.id
        AND s.marks_obtained IS NOT NULL
        AND s.marks_obtained > NEW.max_marks
    ) OR EXISTS (
      SELECT 1
      FROM assignment_submission_versions v
      JOIN assignment_submissions s ON s.institution_id = v.institution_id AND s.id = v.submission_id
      WHERE s.institution_id = NEW.institution_id
        AND s.assignment_id = NEW.id
        AND v.marks_obtained IS NOT NULL
        AND v.marks_obtained > NEW.max_marks
    ) THEN
      RAISE EXCEPTION 'Cannot reduce assignment max_marks (%) below already awarded marks', NEW.max_marks;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_assignment_prevent_max_marks_underflow
  BEFORE UPDATE OF max_marks ON assignments
  FOR EACH ROW EXECUTE FUNCTION prevent_assignment_max_marks_underflow();

CREATE OR REPLACE FUNCTION verify_attendance_correction_integrity() RETURNS TRIGGER AS $$
DECLARE
  dept_hod_staff_id UUID;
  reviewer_has_principal BOOLEAN;
  reviewer_is_dept_hod BOOLEAN;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Finalized attendance_correction_requests cannot be modified';
  END IF;

  IF NEW.reviewed_by_staff_id IS NOT NULL THEN
    IF NEW.reviewed_by_staff_id = NEW.requested_by_staff_id THEN
      RAISE EXCEPTION 'Requester cannot review their own attendance correction request';
    END IF;

    SELECT d.hod_staff_id INTO dept_hod_staff_id
    FROM departments d
    WHERE d.institution_id = NEW.institution_id AND d.id = NEW.approving_department_id;

    SELECT EXISTS (
      SELECT 1
      FROM staff_profiles sp
      JOIN membership_roles mr
        ON mr.institution_id = sp.institution_id
       AND mr.membership_id = sp.membership_id
      WHERE sp.institution_id = NEW.institution_id
        AND sp.id = NEW.reviewed_by_staff_id
        AND sp.deleted_at IS NULL
        AND mr.role = 'PRINCIPAL'
        AND mr.is_active = TRUE
        AND mr.revoked_at IS NULL
    ) INTO reviewer_has_principal;

    reviewer_is_dept_hod := (dept_hod_staff_id IS NOT NULL AND dept_hod_staff_id = NEW.reviewed_by_staff_id);

    IF NEW.escalated_to_principal = TRUE THEN
      IF reviewer_is_dept_hod OR NOT reviewer_has_principal THEN
        RAISE EXCEPTION 'Escalated attendance correction requires independent PRINCIPAL approval';
      END IF;
    ELSE
      IF NOT (reviewer_is_dept_hod OR reviewer_has_principal) THEN
        RAISE EXCEPTION 'Attendance correction reviewer must be approving department HOD or PRINCIPAL';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_attendance_correction_integrity
  BEFORE INSERT OR UPDATE ON attendance_correction_requests
  FOR EACH ROW EXECUTE FUNCTION verify_attendance_correction_integrity();

CREATE OR REPLACE FUNCTION verify_result_batch_integrity() RETURNS TRIGGER AS $$
DECLARE
  expected_subject_dept UUID;
  expected_class_dept UUID;
  expected_approving_dept UUID;
  dept_hod_staff_id UUID;
  reviewer_has_principal BOOLEAN;
BEGIN
  SELECT s.department_id, c.department_id
    INTO expected_subject_dept, expected_class_dept
  FROM subject_offerings so
  JOIN subjects s ON s.institution_id = so.institution_id AND s.id = so.subject_id
  LEFT JOIN classes c ON c.institution_id = so.institution_id AND c.id = so.academic_class_id
  WHERE so.institution_id = NEW.institution_id AND so.id = NEW.subject_offering_id;

  expected_approving_dept := COALESCE(expected_class_dept, expected_subject_dept);

  IF NEW.subject_department_id IS DISTINCT FROM expected_subject_dept THEN
    RAISE EXCEPTION 'ResultBatch subject_department_id (%) must match Subject department_id (%)', NEW.subject_department_id, expected_subject_dept;
  END IF;

  IF NEW.approving_department_id IS DISTINCT FROM expected_approving_dept THEN
    RAISE EXCEPTION 'ResultBatch approving_department_id (%) must match expected approving department (%)', NEW.approving_department_id, expected_approving_dept;
  END IF;

  IF NEW.escalated_to_principal = TRUE AND NEW.reviewed_by_staff_id IS NOT NULL THEN
    SELECT d.hod_staff_id INTO dept_hod_staff_id
    FROM departments d
    WHERE d.institution_id = NEW.institution_id AND d.id = NEW.approving_department_id;

    SELECT EXISTS (
      SELECT 1
      FROM staff_profiles sp
      JOIN membership_roles mr
        ON mr.institution_id = sp.institution_id
       AND mr.membership_id = sp.membership_id
      WHERE sp.institution_id = NEW.institution_id
        AND sp.id = NEW.reviewed_by_staff_id
        AND sp.deleted_at IS NULL
        AND mr.role = 'PRINCIPAL'
        AND mr.is_active = TRUE
        AND mr.revoked_at IS NULL
    ) INTO reviewer_has_principal;

    IF (dept_hod_staff_id IS NOT NULL AND NEW.reviewed_by_staff_id = dept_hod_staff_id) OR NOT reviewer_has_principal THEN
      RAISE EXCEPTION 'Escalated ResultBatch requires independent PRINCIPAL approval';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_result_batch_integrity
  BEFORE INSERT OR UPDATE ON result_batches
  FOR EACH ROW EXECUTE FUNCTION verify_result_batch_integrity();

CREATE OR REPLACE FUNCTION verify_term_summary_validated_scheme() RETURNS TRIGGER AS $$
DECLARE
  scheme_validated BOOLEAN;
BEGIN
  IF NEW.sgpa IS NOT NULL OR NEW.cgpa IS NOT NULL OR NEW.is_published = TRUE THEN
    SELECT gs.is_formula_validated INTO scheme_validated
    FROM grading_schemes gs
    WHERE gs.institution_id = NEW.institution_id AND gs.id = NEW.grading_scheme_id;

    IF scheme_validated IS NOT TRUE THEN
      RAISE EXCEPTION 'Cannot compute or publish StudentTermSummary using unvalidated GradingScheme (%)', NEW.grading_scheme_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_term_summary_validated_scheme
  BEFORE INSERT OR UPDATE ON student_term_summaries
  FOR EACH ROW EXECUTE FUNCTION verify_term_summary_validated_scheme();

CREATE OR REPLACE FUNCTION verify_syllabus_progress_same_subject() RETURNS TRIGGER AS $$
DECLARE
  offering_subj UUID;
  topic_subj UUID;
BEGIN
  SELECT so.subject_id INTO offering_subj
  FROM subject_offerings so
  WHERE so.institution_id = NEW.institution_id AND so.id = NEW.subject_offering_id;

  SELECT cu.subject_id INTO topic_subj
  FROM curriculum_topics ct
  JOIN curriculum_units cu ON cu.institution_id = ct.institution_id AND cu.id = ct.curriculum_unit_id
  WHERE ct.institution_id = NEW.institution_id AND ct.id = NEW.curriculum_topic_id;

  IF offering_subj IS DISTINCT FROM topic_subj THEN
    RAISE EXCEPTION 'CurriculumTopic subject (%) does not match SubjectOffering subject (%)', topic_subj, offering_subj;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_syllabus_progress_same_subject
  BEFORE INSERT OR UPDATE ON offering_syllabus_progress
  FOR EACH ROW EXECUTE FUNCTION verify_syllabus_progress_same_subject();

CREATE OR REPLACE FUNCTION verify_notification_tenant_integrity() RETURNS TRIGGER AS $$
DECLARE
  parent_inst_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'notifications' THEN
    IF NEW.institution_id IS NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM platform_role_assignments pra
        WHERE pra.user_id = NEW.recipient_user_id
          AND pra.is_active = TRUE
          AND pra.revoked_at IS NULL
      ) THEN
        RAISE EXCEPTION 'Platform notification (institution_id IS NULL) can only target active PLATFORM_ADMIN users';
      END IF;
    ELSE
      IF NOT EXISTS (
        SELECT 1 FROM institution_memberships im
        WHERE im.institution_id = NEW.institution_id
          AND im.user_id = NEW.recipient_user_id
          AND im.deleted_at IS NULL
      ) THEN
        RAISE EXCEPTION 'Tenant notification recipient (%) has no membership in institution (%)', NEW.recipient_user_id, NEW.institution_id;
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'notification_deliveries' THEN
    SELECT n.institution_id INTO parent_inst_id
    FROM notifications n
    WHERE n.id = NEW.notification_id;

    IF parent_inst_id IS DISTINCT FROM NEW.institution_id THEN
      RAISE EXCEPTION 'NotificationDelivery institution_id (%) must match Notification institution_id (%)', NEW.institution_id, parent_inst_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_notification_tenant_integrity
  BEFORE INSERT OR UPDATE ON notifications
  FOR EACH ROW EXECUTE FUNCTION verify_notification_tenant_integrity();

CREATE TRIGGER trg_notification_delivery_tenant_integrity
  BEFORE INSERT OR UPDATE ON notification_deliveries
  FOR EACH ROW EXECUTE FUNCTION verify_notification_tenant_integrity();

-- ============================================================================
-- 6. LEAST-PRIVILEGE APPEND-ONLY PROTECTION FOR APPLICATION DB ROLE
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scaams_app') THEN
    REVOKE UPDATE, DELETE ON TABLE audit_logs FROM scaams_app;
    REVOKE UPDATE, DELETE ON TABLE enrollment_movement_logs FROM scaams_app;
    REVOKE UPDATE, DELETE ON TABLE result_publication_histories FROM scaams_app;
  END IF;
END
$$;
