-- CreateEnum
CREATE TYPE "InstitutionStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "UserAccountStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'LOCKED', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('PLATFORM_ADMIN');

-- CreateEnum
CREATE TYPE "ClientPlatform" AS ENUM ('WEB', 'ANDROID', 'IOS');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'LEFT');

-- CreateEnum
CREATE TYPE "InstitutionRole" AS ENUM ('STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "AcademicPeriodStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AcademicTermType" AS ENUM ('ODD', 'EVEN', 'SUMMER', 'FULL_YEAR');

-- CreateEnum
CREATE TYPE "SubjectType" AS ENUM ('THEORY', 'PRACTICAL', 'TUTORIAL', 'PROJECT', 'ELECTIVE');

-- CreateEnum
CREATE TYPE "SubjectOfferingScope" AS ENUM ('DIVISION', 'DIVISION_BATCH', 'ELECTIVE');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY');

-- CreateEnum
CREATE TYPE "StudentAcademicStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'DETAINED', 'DROPPED', 'GRADUATED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "StaffEmploymentStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'RESIGNED', 'RETIRED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'PROMOTED', 'DETAINED', 'TRANSFERRED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "SubjectEnrollmentStatus" AS ENUM ('ACTIVE', 'DROPPED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ParentRelationshipType" AS ENUM ('FATHER', 'MOTHER', 'LEGAL_GUARDIAN', 'OTHER');

-- CreateEnum
CREATE TYPE "LinkVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REVOKED');

-- CreateEnum
CREATE TYPE "ParentVerificationSource" AS ENUM ('ADMIN_IMPORT', 'INVITATION_CODE', 'STAFF_VERIFIED');

-- CreateEnum
CREATE TYPE "LectureSessionType" AS ENUM ('REGULAR', 'EXTRA', 'PRACTICAL', 'TUTORIAL', 'REMEDIAL');

-- CreateEnum
CREATE TYPE "LectureSessionStatus" AS ENUM ('SCHEDULED', 'ACTIVE', 'LOCKED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

-- CreateEnum
CREATE TYPE "AttendanceMarkingSource" AS ENUM ('QR_SCAN', 'MANUAL_TEACHER', 'MANUAL_OVERRIDE', 'SYSTEM_FINALIZE');

-- CreateEnum
CREATE TYPE "CorrectionRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ResourceType" AS ENUM ('LECTURE_NOTES', 'SYLLABUS', 'LAB_MANUAL', 'SLIDES', 'REFERENCE_LINK', 'OTHER');

-- CreateEnum
CREATE TYPE "AssignmentType" AS ENUM ('HOMEWORK', 'LAB_WORK', 'PROJECT', 'QUIZ', 'CASE_STUDY');

-- CreateEnum
CREATE TYPE "SubmissionMode" AS ENUM ('FILE_UPLOAD', 'TEXT_ENTRY', 'LINK', 'HYBRID', 'OFFLINE');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'LATE_SUBMITTED', 'UNDER_REVIEW', 'RETURNED_FOR_REVISION', 'GRADED');

-- CreateEnum
CREATE TYPE "FileCategory" AS ENUM ('ASSIGNMENT_MATERIAL', 'SUBMISSION_DOCUMENT', 'COURSE_RESOURCE', 'EVENT_POSTER', 'ANNOUNCEMENT_ATTACHMENT', 'ACTIVITY_CERTIFICATE', 'REPORT_EXPORT', 'BULK_IMPORT', 'PROFILE_AVATAR', 'ATTENDANCE_EVIDENCE', 'OTHER');

-- CreateEnum
CREATE TYPE "FileScanStatus" AS ENUM ('PENDING', 'CLEAN', 'INFECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "GradingScaleType" AS ENUM ('PERCENTAGE', 'TEN_POINT_GPA', 'FOUR_POINT_GPA', 'PASS_FAIL');

-- CreateEnum
CREATE TYPE "AssessmentComponentType" AS ENUM ('INTERNAL', 'MID_TERM', 'EXTERNAL', 'PRACTICAL', 'ASSIGNMENT', 'VIVA', 'PROJECT', 'OTHER');

-- CreateEnum
CREATE TYPE "ExamType" AS ENUM ('INTERNAL_ASSESSMENT', 'MID_TERM', 'PRACTICAL', 'END_SEMESTER', 'CONSOLIDATED');

-- CreateEnum
CREATE TYPE "ExamCycleStatus" AS ENUM ('DRAFT', 'OPEN_FOR_SUBMISSION', 'UNDER_REVIEW', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ResultBatchStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'REVISION_REQUESTED', 'PENDING_SECONDARY_REVIEW', 'APPROVED', 'PUBLISHED', 'LOCKED');

-- CreateEnum
CREATE TYPE "StudentResultStatus" AS ENUM ('PASS', 'FAIL', 'ABSENT', 'WITHHELD', 'EXEMPTED');

-- CreateEnum
CREATE TYPE "TermResultStatus" AS ENUM ('PENDING', 'PASS', 'ATKT', 'FAIL', 'WITHHELD');

-- CreateEnum
CREATE TYPE "NotificationPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'PUSH_EXPO', 'EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'BOUNCED');

-- CreateEnum
CREATE TYPE "RetentionDataCategory" AS ENUM ('ACADEMIC_RECORDS', 'AUDIT_LOGS', 'SECURITY_LOGIN_EVENTS', 'ATTENDANCE_QR_TOKENS', 'NOTIFICATIONS', 'FILE_ASSETS', 'EXAM_RECORDS');

-- CreateEnum
CREATE TYPE "RetentionAnchor" AS ENUM ('EVENT_CREATED_AT', 'STUDENT_GRADUATION_AT', 'TERM_ENDED_AT');

-- CreateEnum
CREATE TYPE "RetentionAction" AS ENUM ('ARCHIVE_COLD_STORAGE', 'PURGE_AFTER_ARCHIVE', 'PURGE_DIRECT');

-- CreateEnum
CREATE TYPE "LegalHoldScope" AS ENUM ('INSTITUTION', 'DEPARTMENT', 'STUDENT_PROFILE', 'ACADEMIC_TERM', 'RESULT_BATCH');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'SYSTEM_JOB', 'API_KEY');

-- CreateEnum
CREATE TYPE "OutboxEventStatus" AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED_RETRY', 'DEAD_LETTER');

-- CreateEnum
CREATE TYPE "AuthSecurityTokenType" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET', 'PHONE_OTP', 'MFA_CHALLENGE');

-- CreateEnum
CREATE TYPE "MfaFactorType" AS ENUM ('TOTP');

-- CreateEnum
CREATE TYPE "SessionRevocationReason" AS ENUM ('ROTATED', 'USER_LOGOUT', 'USER_LOGOUT_ALL', 'TOKEN_REUSE_DETECTED', 'PASSWORD_CHANGED', 'ADMIN_SUSPENDED', 'DEVICE_REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "FileUploadStatus" AS ENUM ('INITIATED', 'UPLOADED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AttendanceCorrectionCategory" AS ENUM ('TEACHER_ERROR', 'MEDICAL_LEAVE', 'ON_DUTY_EVENT', 'TECHNICAL_SCAN_ISSUE', 'OTHER');

-- CreateEnum
CREATE TYPE "AttendanceScanOutcome" AS ENUM ('ACCEPTED', 'REJECTED_EXPIRED_QR', 'REJECTED_INVALID_QR', 'REJECTED_REPLAY', 'REJECTED_DEVICE_CONFLICT', 'REJECTED_NOT_ENROLLED', 'REJECTED_LOCKED', 'FLAGGED_RISK_SIGNAL');

-- CreateEnum
CREATE TYPE "CalendarEventType" AS ENUM ('HOLIDAY', 'EXAM_DAY', 'EVENT', 'WORKING_OVERRIDE');

-- CreateEnum
CREATE TYPE "TimetableExceptionType" AS ENUM ('CANCELLED', 'SUBSTITUTED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "SyllabusProgressStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AnnouncementCategory" AS ENUM ('GENERAL', 'ACADEMIC', 'EXAMINATION', 'EVENT', 'URGENT', 'PLACEMENT');

-- CreateEnum
CREATE TYPE "AnnouncementAudienceScope" AS ENUM ('INSTITUTION', 'DEPARTMENT', 'ACADEMIC_CLASS', 'DIVISION', 'SUBJECT_OFFERING', 'ROLE_SPECIFIC');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ActivityCategory" AS ENUM ('TECHNICAL', 'CULTURAL', 'SPORTS', 'NSS_NCC', 'WORKSHOP', 'SEMINAR', 'CLUB', 'OTHER');

-- CreateEnum
CREATE TYPE "ActivityStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ActivityRegistrationStatus" AS ENUM ('REGISTERED', 'WAITLISTED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ActivityAttendanceStatus" AS ENUM ('PENDING', 'ATTENDED', 'ABSENT');

-- CreateEnum
CREATE TYPE "ActivityParticipationRole" AS ENUM ('PARTICIPANT', 'VOLUNTEER', 'ORGANIZER', 'WINNER');

-- CreateEnum
CREATE TYPE "ResultBatchTransitionAction" AS ENUM ('CREATED', 'SUBMITTED', 'RETURNED_FOR_REVISION', 'PRIMARY_APPROVED', 'SECONDARY_APPROVED', 'PUBLISHED', 'LOCKED', 'REOPENED_FOR_CORRECTION', 'REPUBLISHED');

-- CreateEnum
CREATE TYPE "ResultCorrectionType" AS ENUM ('MARKS_REVISION', 'ABSENT_CORRECTION', 'WITHHOLD_TOGGLE', 'GRACE_MARKS', 'REVALUATION');

-- CreateEnum
CREATE TYPE "ResultCorrectionStatus" AS ENUM ('PENDING', 'APPROVED_L1', 'APPROVED', 'REJECTED', 'APPLIED');

-- CreateEnum
CREATE TYPE "AsyncJobType" AS ENUM ('STUDENT_CSV_IMPORT', 'STAFF_CSV_IMPORT', 'REPORT_EXPORT_CSV', 'REPORT_EXPORT_PDF', 'DATA_RETENTION_SWEEP');

-- CreateEnum
CREATE TYPE "AsyncJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'PARTIAL_SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "SubscriptionPlanTier" AS ENUM ('FREE_TRIAL', 'STARTER', 'STANDARD', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED');

-- CreateTable
CREATE TABLE "institutions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "domain" VARCHAR(255),
    "subdomain" VARCHAR(63),
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    "status" "InstitutionStatus" NOT NULL DEFAULT 'ACTIVE',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "branding" JSONB NOT NULL DEFAULT '{}',
    "onboarding_completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "institutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255),
    "phone" VARCHAR(20),
    "password_hash" VARCHAR(255) NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100) NOT NULL,
    "avatar_url" VARCHAR(500),
    "status" "UserAccountStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "email_verified_at" TIMESTAMPTZ(6),
    "phone_verified_at" TIMESTAMPTZ(6),
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "password_changed_at" TIMESTAMPTZ(6),
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_role_assignments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "PlatformRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "granted_by_user_id" UUID,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "platform_role_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_identifier" VARCHAR(128) NOT NULL,
    "platform" "ClientPlatform" NOT NULL,
    "push_token" VARCHAR(512),
    "device_name" VARCHAR(150),
    "app_version" VARCHAR(30),
    "is_trusted" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "active_institution_id" UUID,
    "device_id" UUID,
    "token_family_id" UUID NOT NULL,
    "parent_session_id" UUID,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "platform" "ClientPlatform" NOT NULL,
    "user_agent" VARCHAR(500),
    "ip_address" INET,
    "mfa_verified_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "revocation_reason" "SessionRevocationReason",
    "last_used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_memberships" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "suspended_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "institution_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_roles" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "role" "InstitutionRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_by_user_id" UUID,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "membership_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_invitations" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "email" VARCHAR(255),
    "phone" VARCHAR(20),
    "intended_role" "InstitutionRole" NOT NULL,
    "department_id" UUID,
    "student_profile_id" UUID,
    "relationship_type" "ParentRelationshipType",
    "token_hash" CHAR(64) NOT NULL,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "invited_by_user_id" UUID NOT NULL,
    "accepted_by_user_id" UUID,
    "accepted_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "institution_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "hod_staff_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "status" "AcademicPeriodStatus" NOT NULL DEFAULT 'UPCOMING',
    "legacy_reference" VARCHAR(120),
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_terms" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "term_type" "AcademicTermType" NOT NULL,
    "term_number" SMALLINT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "status" "AcademicPeriodStatus" NOT NULL DEFAULT 'UPCOMING',
    "legacy_reference" VARCHAR(120),
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "academic_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_semesters" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "semester_number" SMALLINT NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "year_level" SMALLINT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "curriculum_semesters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classes" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "year_level" SMALLINT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "divisions" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "max_capacity" INTEGER,
    "class_teacher_staff_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "divisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "division_batches" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "division_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "max_capacity" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "division_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "default_curriculum_semester_id" UUID,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "short_name" VARCHAR(50),
    "subject_type" "SubjectType" NOT NULL,
    "is_elective_catalog" BOOLEAN NOT NULL DEFAULT false,
    "credits" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "default_max_marks" DECIMAL(6,2) NOT NULL DEFAULT 100,
    "default_passing_marks" DECIMAL(6,2) NOT NULL DEFAULT 40,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_offerings" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "curriculum_semester_id" UUID NOT NULL,
    "academic_class_id" UUID,
    "division_id" UUID,
    "division_batch_id" UUID,
    "subject_id" UUID NOT NULL,
    "grading_scheme_id" UUID,
    "offering_scope" "SubjectOfferingScope" NOT NULL DEFAULT 'DIVISION',
    "max_marks" DECIMAL(6,2) NOT NULL,
    "passing_marks" DECIMAL(6,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subject_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_teachers" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassigned_at" TIMESTAMPTZ(6),

    CONSTRAINT "subject_teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_enrollments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "student_enrollment_id" UUID NOT NULL,
    "status" "SubjectEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dropped_at" TIMESTAMPTZ(6),

    CONSTRAINT "subject_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "home_department_id" UUID NOT NULL,
    "admission_number" VARCHAR(60) NOT NULL,
    "university_prn" VARCHAR(60),
    "admission_year" SMALLINT NOT NULL,
    "graduated_at" TIMESTAMPTZ(6),
    "date_of_birth" DATE,
    "gender" "Gender",
    "academic_status" "StudentAcademicStatus" NOT NULL DEFAULT 'ACTIVE',
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_profiles" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "department_id" UUID,
    "employee_code" VARCHAR(60) NOT NULL,
    "designation" VARCHAR(100) NOT NULL,
    "qualification" VARCHAR(150),
    "joining_date" DATE,
    "employment_status" "StaffEmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_enrollments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "curriculum_semester_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "division_id" UUID NOT NULL,
    "division_batch_id" UUID,
    "roll_number" VARCHAR(30) NOT NULL,
    "enrollment_status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "legacy_reference" VARCHAR(120),
    "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_student_links" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "parent_membership_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "relationship_type" "ParentRelationshipType" NOT NULL,
    "is_primary_contact" BOOLEAN NOT NULL DEFAULT false,
    "can_view_attendance" BOOLEAN NOT NULL DEFAULT true,
    "can_view_results" BOOLEAN NOT NULL DEFAULT true,
    "can_view_assignments" BOOLEAN NOT NULL DEFAULT true,
    "can_download_submission_files" BOOLEAN NOT NULL DEFAULT false,
    "verification_status" "LinkVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verification_source" "ParentVerificationSource" NOT NULL,
    "invitation_id" UUID,
    "created_by_user_id" UUID NOT NULL,
    "verified_by_user_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "revoked_by_user_id" UUID,
    "revoked_by_snapshot" VARCHAR(200),
    "revoked_at" TIMESTAMPTZ(6),
    "revocation_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "parent_student_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lecture_sessions" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "conducted_by_staff_id" UUID NOT NULL,
    "timetable_slot_id" UUID,
    "curriculum_topic_id" UUID,
    "session_date" DATE NOT NULL,
    "scheduled_start_at" TIMESTAMPTZ(6) NOT NULL,
    "scheduled_end_at" TIMESTAMPTZ(6) NOT NULL,
    "actual_started_at" TIMESTAMPTZ(6),
    "locked_at" TIMESTAMPTZ(6),
    "topic" VARCHAR(300),
    "room_number" VARCHAR(50),
    "session_type" "LectureSessionType" NOT NULL DEFAULT 'REGULAR',
    "status" "LectureSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "qr_enabled" BOOLEAN NOT NULL DEFAULT true,
    "qr_rotation_seconds" SMALLINT NOT NULL DEFAULT 15,
    "qr_window_expires_at" TIMESTAMPTZ(6),
    "require_geofence" BOOLEAN NOT NULL DEFAULT false,
    "geofence_lat" DECIMAL(9,6),
    "geofence_lng" DECIMAL(9,6),
    "geofence_radius_m" INTEGER,
    "require_wifi_signal" BOOLEAN NOT NULL DEFAULT false,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "lecture_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_qr_tokens" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "lecture_session_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "sequence_no" INTEGER NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "attendance_qr_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "lecture_session_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "qr_token_id" UUID,
    "qr_token_sequence_no" INTEGER,
    "scanned_device_id" UUID,
    "scan_platform" "ClientPlatform",
    "is_device_exception" BOOLEAN NOT NULL DEFAULT false,
    "device_exception_reason" VARCHAR(300),
    "device_exception_approved_by_user_id" UUID,
    "marked_by_user_id" UUID,
    "status" "AttendanceStatus" NOT NULL,
    "marking_source" "AttendanceMarkingSource" NOT NULL,
    "marked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client_scan_at" TIMESTAMPTZ(6),
    "scan_ip" INET,
    "scan_lat" DECIMAL(9,6),
    "scan_lng" DECIMAL(9,6),
    "distance_meters" DECIMAL(8,2),
    "wifi_bssid_hmac" CHAR(64),
    "wifi_hmac_key_version" SMALLINT,
    "verification_signals" JSONB,
    "override_reason" VARCHAR(500),
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_correction_requests" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "lecture_session_id" UUID NOT NULL,
    "attendance_record_id" UUID NOT NULL,
    "approving_department_id" UUID NOT NULL,
    "requested_by_staff_id" UUID NOT NULL,
    "previous_status" "AttendanceStatus" NOT NULL,
    "requested_status" "AttendanceStatus" NOT NULL,
    "correction_category" "AttendanceCorrectionCategory" NOT NULL DEFAULT 'TEACHER_ERROR',
    "escalated_to_principal" BOOLEAN NOT NULL DEFAULT false,
    "reason" VARCHAR(500) NOT NULL,
    "status" "CorrectionRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_staff_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "review_remarks" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "attendance_correction_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_resources" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "uploaded_by_staff_id" UUID NOT NULL,
    "title" VARCHAR(250) NOT NULL,
    "description" TEXT,
    "resource_type" "ResourceType" NOT NULL,
    "external_url" VARCHAR(1000),
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "published_at" TIMESTAMPTZ(6),
    "legacy_reference" VARCHAR(120),
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "course_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "created_by_staff_id" UUID NOT NULL,
    "title" VARCHAR(250) NOT NULL,
    "description" TEXT,
    "instructions" TEXT,
    "assignment_type" "AssignmentType" NOT NULL,
    "max_marks" DECIMAL(6,2) NOT NULL,
    "passing_marks" DECIMAL(6,2),
    "published_at" TIMESTAMPTZ(6),
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "allow_late_submission" BOOLEAN NOT NULL DEFAULT false,
    "late_cutoff_at" TIMESTAMPTZ(6),
    "submission_mode" "SubmissionMode" NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'DRAFT',
    "legacy_reference" VARCHAR(120),
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_submissions" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "submission_text" TEXT,
    "submission_url" VARCHAR(1000),
    "attempt_count" INTEGER NOT NULL DEFAULT 1,
    "submitted_at" TIMESTAMPTZ(6),
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'DRAFT',
    "marks_obtained" DECIMAL(6,2),
    "feedback" TEXT,
    "graded_by_staff_id" UUID,
    "graded_at" TIMESTAMPTZ(6),
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "assignment_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_assets" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "assignment_id" UUID,
    "submission_id" UUID,
    "submission_version_id" UUID,
    "course_resource_id" UUID,
    "attendance_correction_id" UUID,
    "announcement_id" UUID,
    "activity_id" UUID,
    "file_category" "FileCategory" NOT NULL DEFAULT 'OTHER',
    "upload_status" "FileUploadStatus" NOT NULL DEFAULT 'INITIATED',
    "storage_bucket" VARCHAR(100) NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "original_filename" VARCHAR(255) NOT NULL,
    "declared_mime_type" VARCHAR(120) NOT NULL,
    "detected_mime_type" VARCHAR(120),
    "size_bytes" BIGINT NOT NULL,
    "checksum_sha256" CHAR(64),
    "scan_status" "FileScanStatus" NOT NULL DEFAULT 'PENDING',
    "uploaded_at" TIMESTAMPTZ(6),
    "scanned_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "file_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grading_schemes" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "scale_type" "GradingScaleType" NOT NULL,
    "max_grade_points" DECIMAL(4,2),
    "passing_percentage" DECIMAL(5,2) NOT NULL DEFAULT 40,
    "grade_bands" JSONB NOT NULL,
    "aggregation_config" JSONB NOT NULL DEFAULT '{}',
    "is_formula_validated" BOOLEAN NOT NULL DEFAULT false,
    "formula_validated_by_user_id" UUID,
    "formula_validated_at" TIMESTAMPTZ(6),
    "formula_validation_notes" VARCHAR(500),
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "grading_schemes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_assessment_components" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "component_type" "AssessmentComponentType" NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "max_marks" DECIMAL(6,2) NOT NULL,
    "min_passing_marks" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "weight_percentage" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "is_mandatory_to_pass" BOOLEAN NOT NULL DEFAULT true,
    "display_order" SMALLINT NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subject_assessment_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_cycles" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "default_grading_scheme_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "exam_type" "ExamType" NOT NULL,
    "submission_opens_at" TIMESTAMPTZ(6),
    "submission_closes_at" TIMESTAMPTZ(6),
    "status" "ExamCycleStatus" NOT NULL DEFAULT 'DRAFT',
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "exam_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "result_batches" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "exam_cycle_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "approving_department_id" UUID NOT NULL,
    "subject_department_id" UUID NOT NULL,
    "grading_scheme_id" UUID,
    "requires_subject_dept_review" BOOLEAN NOT NULL DEFAULT false,
    "escalated_to_principal" BOOLEAN NOT NULL DEFAULT false,
    "max_marks" DECIMAL(6,2) NOT NULL,
    "passing_marks" DECIMAL(6,2) NOT NULL,
    "status" "ResultBatchStatus" NOT NULL DEFAULT 'DRAFT',
    "submitted_by_staff_id" UUID,
    "submitted_at" TIMESTAMPTZ(6),
    "reviewed_by_staff_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "review_remarks" TEXT,
    "secondary_reviewed_by_staff_id" UUID,
    "secondary_reviewed_at" TIMESTAMPTZ(6),
    "secondary_review_remarks" TEXT,
    "published_by_user_id" UUID,
    "published_at" TIMESTAMPTZ(6),
    "scheduled_publish_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "legacy_reference" VARCHAR(120),
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "result_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_results" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "result_batch_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "total_marks_obtained" DECIMAL(7,2),
    "total_max_marks" DECIMAL(7,2) NOT NULL,
    "percentage" DECIMAL(5,2),
    "is_absent" BOOLEAN NOT NULL DEFAULT false,
    "is_exempted" BOOLEAN NOT NULL DEFAULT false,
    "is_withheld" BOOLEAN NOT NULL DEFAULT false,
    "withheld_reason" VARCHAR(300),
    "withheld_by_user_id" UUID,
    "withheld_at" TIMESTAMPTZ(6),
    "grade" VARCHAR(10),
    "grade_points" DECIMAL(4,2),
    "credits_earned" DECIMAL(4,2),
    "result_status" "StudentResultStatus" NOT NULL,
    "remarks" VARCHAR(500),
    "entered_by_staff_id" UUID NOT NULL,
    "updated_by_user_id" UUID NOT NULL,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_component_marks" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "student_result_id" UUID NOT NULL,
    "assessment_component_id" UUID NOT NULL,
    "marks_obtained" DECIMAL(6,2),
    "max_marks_snapshot" DECIMAL(6,2) NOT NULL,
    "is_absent" BOOLEAN NOT NULL DEFAULT false,
    "is_exempted" BOOLEAN NOT NULL DEFAULT false,
    "remarks" VARCHAR(300),
    "entered_by_staff_id" UUID NOT NULL,
    "updated_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_component_marks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_term_summaries" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "curriculum_semester_id" UUID NOT NULL,
    "grading_scheme_id" UUID NOT NULL,
    "total_credits_attempted" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "total_credits_earned" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "sgpa" DECIMAL(4,2),
    "cgpa" DECIMAL(4,2),
    "overall_status" "TermResultStatus" NOT NULL DEFAULT 'PENDING',
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(6),
    "published_by_user_id" UUID,
    "legacy_reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_term_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "institution_id" UUID,
    "recipient_user_id" UUID NOT NULL,
    "event_type" VARCHAR(80) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "priority" "NotificationPriority" NOT NULL DEFAULT 'NORMAL',
    "read_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_deliveries" (
    "id" UUID NOT NULL,
    "institution_id" UUID,
    "notification_id" UUID NOT NULL,
    "device_id" UUID,
    "channel" "NotificationChannel" NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "provider_message_id" VARCHAR(200),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notification_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retention_policies" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "data_category" "RetentionDataCategory" NOT NULL,
    "retention_days" INTEGER NOT NULL,
    "retention_anchor" "RetentionAnchor" NOT NULL,
    "archival_action" "RetentionAction" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "retention_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_holds" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "reason" TEXT NOT NULL,
    "scope_type" "LegalHoldScope" NOT NULL,
    "scope_entity_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "placed_by_user_id" UUID NOT NULL,
    "placed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_by_user_id" UUID,
    "released_at" TIMESTAMPTZ(6),
    "release_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "legal_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "institution_id" UUID,
    "actor_user_id" UUID,
    "actor_role" "InstitutionRole",
    "actor_platform_role" "PlatformRole",
    "actor_type" "ActorType" NOT NULL DEFAULT 'USER',
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" UUID NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "reason" TEXT,
    "request_id" VARCHAR(64),
    "ip_address" INET,
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "institution_id" UUID,
    "aggregate_type" VARCHAR(80) NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "queue_name" VARCHAR(60) NOT NULL,
    "idempotency_key" VARCHAR(160) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 10,
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_security_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_type" "AuthSecurityTokenType" NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "target_identifier" VARCHAR(255),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "requested_ip" INET,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_security_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_mfa_factors" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "factor_type" "MfaFactorType" NOT NULL DEFAULT 'TOTP',
    "encrypted_secret" TEXT NOT NULL,
    "encryption_key_id" VARCHAR(32) NOT NULL,
    "backup_code_hashes" JSONB NOT NULL DEFAULT '[]',
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "last_used_step" BIGINT,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_mfa_factors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_calendar_events" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "academic_term_id" UUID,
    "department_id" UUID,
    "title" VARCHAR(180) NOT NULL,
    "description" VARCHAR(500),
    "event_date" DATE NOT NULL,
    "event_type" "CalendarEventType" NOT NULL,
    "blocks_regular_lectures" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "academic_calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timetable_slots" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "day_of_week" SMALLINT NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "end_time" VARCHAR(5) NOT NULL,
    "start_minute" SMALLINT NOT NULL,
    "end_minute" SMALLINT NOT NULL,
    "room_code" VARCHAR(50),
    "session_type" "LectureSessionType" NOT NULL DEFAULT 'REGULAR',
    "effective_from" DATE NOT NULL,
    "effective_to" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "timetable_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timetable_exceptions" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "timetable_slot_id" UUID NOT NULL,
    "exception_date" DATE NOT NULL,
    "exception_type" "TimetableExceptionType" NOT NULL,
    "substitute_staff_id" UUID,
    "new_room_code" VARCHAR(50),
    "new_start_minute" SMALLINT,
    "new_end_minute" SMALLINT,
    "reason" VARCHAR(400) NOT NULL,
    "approved_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "timetable_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_units" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "unit_number" SMALLINT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "planned_hours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "weightage_pct" DECIMAL(5,2),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "curriculum_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_topics" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "curriculum_unit_id" UUID NOT NULL,
    "topic_number" SMALLINT NOT NULL,
    "title" VARCHAR(250) NOT NULL,
    "planned_hours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "learning_outcome" VARCHAR(400),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "curriculum_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offering_syllabus_progress" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "curriculum_topic_id" UUID NOT NULL,
    "status" "SyllabusProgressStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "actual_hours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "completed_at" TIMESTAMPTZ(6),
    "lecture_session_id" UUID,
    "updated_by_staff_id" UUID NOT NULL,
    "remarks" VARCHAR(400),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "offering_syllabus_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_movement_logs" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "student_enrollment_id" UUID NOT NULL,
    "from_division_id" UUID NOT NULL,
    "to_division_id" UUID NOT NULL,
    "from_batch_id" UUID,
    "to_batch_id" UUID,
    "from_roll_number" VARCHAR(30) NOT NULL,
    "to_roll_number" VARCHAR(30) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "moved_by_user_id" UUID NOT NULL,
    "moved_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_movement_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_scan_attempts" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "lecture_session_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "qr_token_id" UUID,
    "device_id" UUID,
    "outcome" "AttendanceScanOutcome" NOT NULL,
    "scan_ip" INET,
    "scan_lat" DECIMAL(9,6),
    "scan_lng" DECIMAL(9,6),
    "distance_meters" DECIMAL(8,2),
    "wifi_bssid_hmac" CHAR(64),
    "wifi_hmac_key_version" SMALLINT,
    "risk_score" SMALLINT NOT NULL DEFAULT 0,
    "risk_flags" JSONB,
    "attempted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_scan_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_wifi_aps" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID,
    "building_name" VARCHAR(100),
    "room_code" VARCHAR(50),
    "label" VARCHAR(100) NOT NULL,
    "bssid_hmac" CHAR(64) NOT NULL,
    "hmac_key_version" SMALLINT NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "institution_wifi_aps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_submission_versions" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "submission_text" TEXT,
    "submission_url" VARCHAR(1000),
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "status_snapshot" "SubmissionStatus" NOT NULL,
    "marks_obtained" DECIMAL(6,2),
    "feedback" TEXT,
    "graded_by_staff_id" UUID,
    "graded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assignment_submission_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "title" VARCHAR(250) NOT NULL,
    "summary" VARCHAR(500),
    "body" TEXT NOT NULL,
    "category" "AnnouncementCategory" NOT NULL,
    "priority" "NotificationPriority" NOT NULL DEFAULT 'NORMAL',
    "audience_scope" "AnnouncementAudienceScope" NOT NULL,
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "scheduled_publish_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_targets" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "department_id" UUID,
    "academic_class_id" UUID,
    "division_id" UUID,
    "subject_offering_id" UUID,
    "target_role" "InstitutionRole",

    CONSTRAINT "announcement_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extracurricular_activities" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID,
    "academic_term_id" UUID,
    "coordinator_staff_id" UUID NOT NULL,
    "title" VARCHAR(250) NOT NULL,
    "description" TEXT NOT NULL,
    "activity_category" "ActivityCategory" NOT NULL,
    "venue" VARCHAR(200) NOT NULL,
    "start_at" TIMESTAMPTZ(6) NOT NULL,
    "end_at" TIMESTAMPTZ(6) NOT NULL,
    "registration_opens_at" TIMESTAMPTZ(6),
    "registration_closes_at" TIMESTAMPTZ(6),
    "max_participants" INTEGER,
    "status" "ActivityStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by_user_id" UUID NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "extracurricular_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_registrations" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "registered_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "ActivityRegistrationStatus" NOT NULL DEFAULT 'REGISTERED',
    "attendance_status" "ActivityAttendanceStatus" NOT NULL DEFAULT 'PENDING',
    "participation_role" "ActivityParticipationRole" NOT NULL DEFAULT 'PARTICIPANT',
    "achievement_note" VARCHAR(300),
    "certificate_number" VARCHAR(80),
    "verified_by_staff_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "activity_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "result_publication_histories" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "result_batch_id" UUID NOT NULL,
    "batch_version" INTEGER NOT NULL,
    "action" "ResultBatchTransitionAction" NOT NULL,
    "from_status" "ResultBatchStatus",
    "to_status" "ResultBatchStatus" NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "actor_staff_id" UUID,
    "remarks" TEXT,
    "snapshot_summary" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "result_publication_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "result_correction_requests" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "result_batch_id" UUID NOT NULL,
    "student_result_id" UUID NOT NULL,
    "student_component_mark_id" UUID,
    "requested_by_staff_id" UUID NOT NULL,
    "correction_type" "ResultCorrectionType" NOT NULL,
    "previous_values" JSONB NOT NULL,
    "proposed_values" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ResultCorrectionStatus" NOT NULL DEFAULT 'PENDING',
    "escalated_to_principal" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_by_staff_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "review_remarks" TEXT,
    "applied_by_user_id" UUID,
    "applied_at" TIMESTAMPTZ(6),
    "resulting_batch_version" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "result_correction_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_category" VARCHAR(60) NOT NULL,
    "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
    "email_enabled" BOOLEAN NOT NULL DEFAULT true,
    "push_enabled" BOOLEAN NOT NULL DEFAULT true,
    "sms_enabled" BOOLEAN NOT NULL DEFAULT false,
    "quiet_hours_start" VARCHAR(5),
    "quiet_hours_end" VARCHAR(5),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "async_job_records" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "requested_by_user_id" UUID NOT NULL,
    "job_type" "AsyncJobType" NOT NULL,
    "bull_job_id" VARCHAR(160),
    "status" "AsyncJobStatus" NOT NULL DEFAULT 'QUEUED',
    "total_items" INTEGER NOT NULL DEFAULT 0,
    "processed_items" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "input_file_asset_id" UUID,
    "output_file_asset_id" UUID,
    "error_summary" JSONB,
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "async_job_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "tier" "SubscriptionPlanTier" NOT NULL,
    "max_students" INTEGER,
    "max_staff" INTEGER,
    "max_storage_mb" INTEGER,
    "entitlements" JSONB NOT NULL DEFAULT '{}',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_subscriptions" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIAL',
    "starts_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMPTZ(6),
    "trial_ends_at" TIMESTAMPTZ(6),
    "entitlement_overrides" JSONB NOT NULL DEFAULT '{}',
    "usage_snapshot" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "institution_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "institutions_domain_idx" ON "institutions"("domain");

-- CreateIndex
CREATE INDEX "institutions_subdomain_idx" ON "institutions"("subdomain");

-- CreateIndex
CREATE INDEX "institutions_status_deleted_at_idx" ON "institutions"("status", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_institutions_code_active" ON "institutions"("code") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_legacy_reference_idx" ON "users"("legacy_reference");

-- CreateIndex
CREATE INDEX "users_status_deleted_at_idx" ON "users"("status", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_users_phone_active" ON "users"("phone") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "platform_role_assignments_role_is_active_idx" ON "platform_role_assignments"("role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "uq_platform_role_active" ON "platform_role_assignments"("user_id", "role") WHERE ("revoked_at" IS NULL);

-- CreateIndex
CREATE INDEX "user_devices_push_token_idx" ON "user_devices"("push_token");

-- CreateIndex
CREATE UNIQUE INDEX "user_devices_user_id_device_identifier_key" ON "user_devices"("user_id", "device_identifier");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_refresh_token_hash_key" ON "auth_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_revoked_at_expires_at_idx" ON "auth_sessions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "auth_sessions_token_family_id_revoked_at_idx" ON "auth_sessions"("token_family_id", "revoked_at");

-- CreateIndex
CREATE INDEX "auth_sessions_active_institution_id_idx" ON "auth_sessions"("active_institution_id");

-- CreateIndex
CREATE INDEX "institution_memberships_user_id_status_idx" ON "institution_memberships"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "institution_memberships_institution_id_id_key" ON "institution_memberships"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_memberships_inst_user_active" ON "institution_memberships"("institution_id", "user_id") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "membership_roles_institution_id_role_is_active_idx" ON "membership_roles"("institution_id", "role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "uq_membership_roles_active" ON "membership_roles"("institution_id", "membership_id", "role") WHERE ("revoked_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "institution_invitations_token_hash_key" ON "institution_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "institution_invitations_institution_id_status_expires_at_idx" ON "institution_invitations"("institution_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "institution_invitations_institution_id_email_idx" ON "institution_invitations"("institution_id", "email");

-- CreateIndex
CREATE INDEX "institution_invitations_institution_id_phone_idx" ON "institution_invitations"("institution_id", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "institution_invitations_institution_id_id_key" ON "institution_invitations"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "institution_invitations_institution_id_student_profile_id_i_key" ON "institution_invitations"("institution_id", "student_profile_id", "id");

-- CreateIndex
CREATE INDEX "departments_institution_id_hod_staff_id_idx" ON "departments"("institution_id", "hod_staff_id");

-- CreateIndex
CREATE INDEX "departments_institution_id_is_active_deleted_at_idx" ON "departments"("institution_id", "is_active", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "departments_institution_id_id_key" ON "departments"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_departments_code_active" ON "departments"("institution_id", "code") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "academic_years_institution_id_status_idx" ON "academic_years"("institution_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_institution_id_id_key" ON "academic_years"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_institution_id_name_key" ON "academic_years"("institution_id", "name");

-- CreateIndex
CREATE INDEX "academic_terms_institution_id_status_idx" ON "academic_terms"("institution_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_institution_id_id_key" ON "academic_terms"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_institution_id_academic_year_id_id_key" ON "academic_terms"("institution_id", "academic_year_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_institution_id_academic_year_id_term_number_key" ON "academic_terms"("institution_id", "academic_year_id", "term_number");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_semesters_institution_id_id_key" ON "curriculum_semesters"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_semesters_institution_id_semester_number_key" ON "curriculum_semesters"("institution_id", "semester_number");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_semesters_institution_id_code_key" ON "curriculum_semesters"("institution_id", "code");

-- CreateIndex
CREATE INDEX "classes_institution_id_is_active_deleted_at_idx" ON "classes"("institution_id", "is_active", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "classes_institution_id_id_key" ON "classes"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_classes_code_active" ON "classes"("institution_id", "department_id", "code") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "divisions_institution_id_class_teacher_staff_id_idx" ON "divisions"("institution_id", "class_teacher_staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "divisions_institution_id_id_key" ON "divisions"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "divisions_institution_id_academic_year_id_id_key" ON "divisions"("institution_id", "academic_year_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "divisions_institution_id_academic_year_id_class_id_id_key" ON "divisions"("institution_id", "academic_year_id", "class_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "divisions_institution_id_academic_year_id_class_id_name_key" ON "divisions"("institution_id", "academic_year_id", "class_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "division_batches_institution_id_id_key" ON "division_batches"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "division_batches_institution_id_academic_year_id_division_i_key" ON "division_batches"("institution_id", "academic_year_id", "division_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "division_batches_institution_id_division_id_code_key" ON "division_batches"("institution_id", "division_id", "code");

-- CreateIndex
CREATE INDEX "subjects_institution_id_department_id_is_active_idx" ON "subjects"("institution_id", "department_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_institution_id_id_key" ON "subjects"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_subjects_code_active" ON "subjects"("institution_id", "code") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "idx_offering_inst_term_div" ON "subject_offerings"("institution_id", "academic_term_id", "division_id");

-- CreateIndex
CREATE INDEX "idx_offering_inst_term_subj" ON "subject_offerings"("institution_id", "academic_term_id", "subject_id");

-- CreateIndex
CREATE INDEX "idx_offering_term_sem_scope" ON "subject_offerings"("institution_id", "academic_term_id", "curriculum_semester_id", "offering_scope");

-- CreateIndex
CREATE UNIQUE INDEX "uq_offering_inst_id" ON "subject_offerings"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_offering_inst_term_id" ON "subject_offerings"("institution_id", "academic_term_id", "id");

-- CreateIndex
CREATE INDEX "subject_teachers_institution_id_staff_profile_id_is_active_idx" ON "subject_teachers"("institution_id", "staff_profile_id", "is_active");

-- CreateIndex
CREATE INDEX "subject_teachers_institution_id_subject_offering_id_is_acti_idx" ON "subject_teachers"("institution_id", "subject_offering_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "uq_subject_teachers_active" ON "subject_teachers"("institution_id", "subject_offering_id", "staff_profile_id") WHERE ("unassigned_at" IS NULL);

-- CreateIndex
CREATE INDEX "idx_sub_enroll_term_student" ON "subject_enrollments"("institution_id", "academic_term_id", "student_profile_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sub_enroll_offering_student" ON "subject_enrollments"("institution_id", "subject_offering_id", "student_profile_id");

-- CreateIndex
CREATE INDEX "student_profiles_institution_id_home_department_id_academic_idx" ON "student_profiles"("institution_id", "home_department_id", "academic_status");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_institution_id_id_key" ON "student_profiles"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_institution_id_membership_id_key" ON "student_profiles"("institution_id", "membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_student_adm_active" ON "student_profiles"("institution_id", "admission_number") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "uq_student_prn_active" ON "student_profiles"("institution_id", "university_prn") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "staff_profiles_institution_id_department_id_employment_stat_idx" ON "staff_profiles"("institution_id", "department_id", "employment_status");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profiles_institution_id_id_key" ON "staff_profiles"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profiles_institution_id_membership_id_key" ON "staff_profiles"("institution_id", "membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_staff_emp_active" ON "staff_profiles"("institution_id", "employee_code") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "idx_enrollment_div_term" ON "student_enrollments"("institution_id", "division_id", "academic_term_id");

-- CreateIndex
CREATE INDEX "idx_enrollment_batch_term" ON "student_enrollments"("institution_id", "division_batch_id", "academic_term_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enrollment_inst_id" ON "student_enrollments"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enrollment_term_student" ON "student_enrollments"("institution_id", "academic_term_id", "student_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enrollment_term_student_id" ON "student_enrollments"("institution_id", "academic_term_id", "student_profile_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enrollment_term_div_roll" ON "student_enrollments"("institution_id", "academic_term_id", "division_id", "roll_number");

-- CreateIndex
CREATE INDEX "parent_student_links_institution_id_student_profile_id_veri_idx" ON "parent_student_links"("institution_id", "student_profile_id", "verification_status");

-- CreateIndex
CREATE INDEX "parent_student_links_institution_id_parent_membership_id_ve_idx" ON "parent_student_links"("institution_id", "parent_membership_id", "verification_status");

-- CreateIndex
CREATE UNIQUE INDEX "parent_student_links_institution_id_parent_membership_id_st_key" ON "parent_student_links"("institution_id", "parent_membership_id", "student_profile_id");

-- CreateIndex
CREATE INDEX "lecture_sessions_institution_id_subject_offering_id_session_idx" ON "lecture_sessions"("institution_id", "subject_offering_id", "session_date");

-- CreateIndex
CREATE INDEX "lecture_sessions_institution_id_conducted_by_staff_id_sessi_idx" ON "lecture_sessions"("institution_id", "conducted_by_staff_id", "session_date");

-- CreateIndex
CREATE INDEX "lecture_sessions_institution_id_status_scheduled_start_at_idx" ON "lecture_sessions"("institution_id", "status", "scheduled_start_at");

-- CreateIndex
CREATE INDEX "lecture_sessions_institution_id_timetable_slot_id_session_d_idx" ON "lecture_sessions"("institution_id", "timetable_slot_id", "session_date");

-- CreateIndex
CREATE UNIQUE INDEX "lecture_sessions_institution_id_id_key" ON "lecture_sessions"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_qr_tokens_token_hash_key" ON "attendance_qr_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "attendance_qr_tokens_expires_at_idx" ON "attendance_qr_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_qr_tokens_institution_id_id_key" ON "attendance_qr_tokens"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_qr_tokens_institution_id_lecture_session_id_id_key" ON "attendance_qr_tokens"("institution_id", "lecture_session_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_qr_tokens_institution_id_lecture_session_id_sequ_key" ON "attendance_qr_tokens"("institution_id", "lecture_session_id", "sequence_no");

-- CreateIndex
CREATE INDEX "attendance_records_institution_id_lecture_session_id_status_idx" ON "attendance_records"("institution_id", "lecture_session_id", "status");

-- CreateIndex
CREATE INDEX "attendance_records_institution_id_student_profile_id_status_idx" ON "attendance_records"("institution_id", "student_profile_id", "status");

-- CreateIndex
CREATE INDEX "idx_attendance_student_summary" ON "attendance_records"("institution_id", "student_profile_id", "lecture_session_id", "status");

-- CreateIndex
CREATE INDEX "attendance_records_institution_id_scanned_device_id_idx" ON "attendance_records"("institution_id", "scanned_device_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_institution_id_id_key" ON "attendance_records"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_institution_id_lecture_session_id_id_key" ON "attendance_records"("institution_id", "lecture_session_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_institution_id_lecture_session_id_studen_key" ON "attendance_records"("institution_id", "lecture_session_id", "student_profile_id");

-- CreateIndex
CREATE INDEX "idx_acr_inst_status_created" ON "attendance_correction_requests"("institution_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_acr_inst_lecture" ON "attendance_correction_requests"("institution_id", "lecture_session_id");

-- CreateIndex
CREATE INDEX "idx_acr_inst_dept_status" ON "attendance_correction_requests"("institution_id", "approving_department_id", "status");

-- CreateIndex
CREATE INDEX "idx_acr_inst_escalated_status" ON "attendance_correction_requests"("institution_id", "escalated_to_principal", "status");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_correction_requests_institution_id_id_key" ON "attendance_correction_requests"("institution_id", "id");

-- CreateIndex
CREATE INDEX "course_resources_institution_id_subject_offering_id_is_publ_idx" ON "course_resources"("institution_id", "subject_offering_id", "is_published", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "course_resources_institution_id_id_key" ON "course_resources"("institution_id", "id");

-- CreateIndex
CREATE INDEX "assignments_institution_id_subject_offering_id_status_due_a_idx" ON "assignments"("institution_id", "subject_offering_id", "status", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_institution_id_id_key" ON "assignments"("institution_id", "id");

-- CreateIndex
CREATE INDEX "assignment_submissions_institution_id_student_profile_id_st_idx" ON "assignment_submissions"("institution_id", "student_profile_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_submissions_institution_id_id_key" ON "assignment_submissions"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_submissions_institution_id_assignment_id_student_key" ON "assignment_submissions"("institution_id", "assignment_id", "student_profile_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_assignment_id_idx" ON "file_assets"("institution_id", "assignment_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_submission_id_idx" ON "file_assets"("institution_id", "submission_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_submission_version_id_idx" ON "file_assets"("institution_id", "submission_version_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_course_resource_id_idx" ON "file_assets"("institution_id", "course_resource_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_attendance_correction_id_idx" ON "file_assets"("institution_id", "attendance_correction_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_announcement_id_idx" ON "file_assets"("institution_id", "announcement_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_activity_id_idx" ON "file_assets"("institution_id", "activity_id");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_scan_status_created_at_idx" ON "file_assets"("institution_id", "scan_status", "created_at");

-- CreateIndex
CREATE INDEX "file_assets_upload_status_created_at_idx" ON "file_assets"("upload_status", "created_at");

-- CreateIndex
CREATE INDEX "file_assets_institution_id_uploaded_by_user_id_idx" ON "file_assets"("institution_id", "uploaded_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "file_assets_institution_id_id_key" ON "file_assets"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "file_assets_storage_bucket_storage_key_key" ON "file_assets"("storage_bucket", "storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "grading_schemes_institution_id_id_key" ON "grading_schemes"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "grading_schemes_institution_id_code_version_key" ON "grading_schemes"("institution_id", "code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "subject_assessment_components_institution_id_id_key" ON "subject_assessment_components"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "subject_assessment_components_institution_id_subject_offeri_key" ON "subject_assessment_components"("institution_id", "subject_offering_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "exam_cycles_institution_id_id_key" ON "exam_cycles"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_cycles_institution_id_academic_term_id_id_key" ON "exam_cycles"("institution_id", "academic_term_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_cycles_institution_id_academic_term_id_code_key" ON "exam_cycles"("institution_id", "academic_term_id", "code");

-- CreateIndex
CREATE INDEX "result_batches_institution_id_approving_department_id_statu_idx" ON "result_batches"("institution_id", "approving_department_id", "status");

-- CreateIndex
CREATE INDEX "result_batches_institution_id_subject_department_id_status_idx" ON "result_batches"("institution_id", "subject_department_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "result_batches_institution_id_id_key" ON "result_batches"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "result_batches_institution_id_exam_cycle_id_subject_offerin_key" ON "result_batches"("institution_id", "exam_cycle_id", "subject_offering_id");

-- CreateIndex
CREATE INDEX "student_results_institution_id_student_profile_id_idx" ON "student_results"("institution_id", "student_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_results_institution_id_id_key" ON "student_results"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_results_institution_id_result_batch_id_student_prof_key" ON "student_results"("institution_id", "result_batch_id", "student_profile_id");

-- CreateIndex
CREATE INDEX "student_component_marks_institution_id_assessment_component_idx" ON "student_component_marks"("institution_id", "assessment_component_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_component_marks_institution_id_id_key" ON "student_component_marks"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_component_marks_institution_id_student_result_id_as_key" ON "student_component_marks"("institution_id", "student_result_id", "assessment_component_id");

-- CreateIndex
CREATE INDEX "student_term_summaries_institution_id_academic_term_id_curr_idx" ON "student_term_summaries"("institution_id", "academic_term_id", "curriculum_semester_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_term_summaries_institution_id_student_profile_id_ac_key" ON "student_term_summaries"("institution_id", "student_profile_id", "academic_term_id");

-- CreateIndex
CREATE INDEX "notifications_institution_id_recipient_user_id_read_at_crea_idx" ON "notifications"("institution_id", "recipient_user_id", "read_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_recipient_user_id_created_at_idx" ON "notifications"("recipient_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notification_deliveries_institution_id_notification_id_idx" ON "notification_deliveries"("institution_id", "notification_id");

-- CreateIndex
CREATE INDEX "notification_deliveries_institution_id_status_created_at_idx" ON "notification_deliveries"("institution_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "retention_policies_institution_id_data_category_key" ON "retention_policies"("institution_id", "data_category");

-- CreateIndex
CREATE INDEX "legal_holds_institution_id_is_active_scope_type_scope_entit_idx" ON "legal_holds"("institution_id", "is_active", "scope_type", "scope_entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_institution_id_entity_type_entity_id_created_at_idx" ON "audit_logs"("institution_id", "entity_type", "entity_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_institution_id_actor_user_id_created_at_idx" ON "audit_logs"("institution_id", "actor_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_institution_id_action_created_at_idx" ON "audit_logs"("institution_id", "action", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "outbox_events_idempotency_key_key" ON "outbox_events"("idempotency_key");

-- CreateIndex
CREATE INDEX "outbox_events_status_next_attempt_at_created_at_idx" ON "outbox_events"("status", "next_attempt_at", "created_at");

-- CreateIndex
CREATE INDEX "outbox_events_institution_id_created_at_idx" ON "outbox_events"("institution_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "auth_security_tokens_token_hash_key" ON "auth_security_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "auth_security_tokens_user_id_token_type_expires_at_idx" ON "auth_security_tokens"("user_id", "token_type", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_mfa_factors_user_id_factor_type_key" ON "user_mfa_factors"("user_id", "factor_type");

-- CreateIndex
CREATE INDEX "academic_calendar_events_institution_id_academic_year_id_ev_idx" ON "academic_calendar_events"("institution_id", "academic_year_id", "event_date");

-- CreateIndex
CREATE INDEX "academic_calendar_events_institution_id_academic_term_id_ev_idx" ON "academic_calendar_events"("institution_id", "academic_term_id", "event_date");

-- CreateIndex
CREATE UNIQUE INDEX "academic_calendar_events_institution_id_id_key" ON "academic_calendar_events"("institution_id", "id");

-- CreateIndex
CREATE INDEX "timetable_slots_institution_id_academic_term_id_day_of_week_idx" ON "timetable_slots"("institution_id", "academic_term_id", "day_of_week", "is_active");

-- CreateIndex
CREATE INDEX "timetable_slots_institution_id_academic_term_id_staff_profi_idx" ON "timetable_slots"("institution_id", "academic_term_id", "staff_profile_id", "day_of_week");

-- CreateIndex
CREATE UNIQUE INDEX "timetable_slots_institution_id_id_key" ON "timetable_slots"("institution_id", "id");

-- CreateIndex
CREATE INDEX "timetable_exceptions_institution_id_exception_date_idx" ON "timetable_exceptions"("institution_id", "exception_date");

-- CreateIndex
CREATE UNIQUE INDEX "timetable_exceptions_institution_id_timetable_slot_id_excep_key" ON "timetable_exceptions"("institution_id", "timetable_slot_id", "exception_date");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_units_institution_id_id_key" ON "curriculum_units"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_units_institution_id_subject_id_unit_number_key" ON "curriculum_units"("institution_id", "subject_id", "unit_number");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_topics_institution_id_id_key" ON "curriculum_topics"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_topics_institution_id_curriculum_unit_id_topic_n_key" ON "curriculum_topics"("institution_id", "curriculum_unit_id", "topic_number");

-- CreateIndex
CREATE INDEX "offering_syllabus_progress_institution_id_subject_offering__idx" ON "offering_syllabus_progress"("institution_id", "subject_offering_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "offering_syllabus_progress_institution_id_subject_offering__key" ON "offering_syllabus_progress"("institution_id", "subject_offering_id", "curriculum_topic_id");

-- CreateIndex
CREATE INDEX "enrollment_movement_logs_institution_id_student_enrollment__idx" ON "enrollment_movement_logs"("institution_id", "student_enrollment_id", "moved_at" DESC);

-- CreateIndex
CREATE INDEX "enrollment_movement_logs_institution_id_academic_year_id_to_idx" ON "enrollment_movement_logs"("institution_id", "academic_year_id", "to_division_id", "moved_at" DESC);

-- CreateIndex
CREATE INDEX "attendance_scan_attempts_institution_id_lecture_session_id__idx" ON "attendance_scan_attempts"("institution_id", "lecture_session_id", "outcome", "attempted_at" DESC);

-- CreateIndex
CREATE INDEX "attendance_scan_attempts_institution_id_student_profile_id__idx" ON "attendance_scan_attempts"("institution_id", "student_profile_id", "attempted_at" DESC);

-- CreateIndex
CREATE INDEX "institution_wifi_aps_institution_id_is_active_building_name_idx" ON "institution_wifi_aps"("institution_id", "is_active", "building_name");

-- CreateIndex
CREATE UNIQUE INDEX "uq_wifi_ap_bssid_active" ON "institution_wifi_aps"("institution_id", "hmac_key_version", "bssid_hmac") WHERE ("is_active" = true);

-- CreateIndex
CREATE INDEX "assignment_submission_versions_institution_id_submission_id_idx" ON "assignment_submission_versions"("institution_id", "submission_id", "submitted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "assignment_submission_versions_institution_id_id_key" ON "assignment_submission_versions"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_submission_versions_institution_id_submission_id_key" ON "assignment_submission_versions"("institution_id", "submission_id", "version_number");

-- CreateIndex
CREATE INDEX "announcements_institution_id_status_is_pinned_published_at_idx" ON "announcements"("institution_id", "status", "is_pinned", "published_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "announcements_institution_id_id_key" ON "announcements"("institution_id", "id");

-- CreateIndex
CREATE INDEX "announcement_targets_institution_id_announcement_id_idx" ON "announcement_targets"("institution_id", "announcement_id");

-- CreateIndex
CREATE INDEX "announcement_targets_institution_id_department_id_division__idx" ON "announcement_targets"("institution_id", "department_id", "division_id");

-- CreateIndex
CREATE INDEX "extracurricular_activities_institution_id_status_start_at_idx" ON "extracurricular_activities"("institution_id", "status", "start_at");

-- CreateIndex
CREATE UNIQUE INDEX "extracurricular_activities_institution_id_id_key" ON "extracurricular_activities"("institution_id", "id");

-- CreateIndex
CREATE INDEX "activity_registrations_institution_id_activity_id_status_re_idx" ON "activity_registrations"("institution_id", "activity_id", "status", "registered_at");

-- CreateIndex
CREATE INDEX "activity_registrations_institution_id_certificate_number_idx" ON "activity_registrations"("institution_id", "certificate_number");

-- CreateIndex
CREATE UNIQUE INDEX "activity_registrations_institution_id_activity_id_student_p_key" ON "activity_registrations"("institution_id", "activity_id", "student_profile_id");

-- CreateIndex
CREATE INDEX "result_publication_histories_institution_id_result_batch_id_idx" ON "result_publication_histories"("institution_id", "result_batch_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "result_correction_requests_institution_id_status_created_at_idx" ON "result_correction_requests"("institution_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "result_correction_requests_institution_id_result_batch_id_idx" ON "result_correction_requests"("institution_id", "result_batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_institution_id_user_id_event_categ_key" ON "notification_preferences"("institution_id", "user_id", "event_category");

-- CreateIndex
CREATE INDEX "async_job_records_institution_id_requested_by_user_id_creat_idx" ON "async_job_records"("institution_id", "requested_by_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "async_job_records_status_created_at_idx" ON "async_job_records"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "async_job_records_institution_id_id_key" ON "async_job_records"("institution_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_code_key" ON "subscription_plans"("code");

-- CreateIndex
CREATE INDEX "subscription_plans_tier_is_active_idx" ON "subscription_plans"("tier", "is_active");

-- CreateIndex
CREATE INDEX "institution_subscriptions_institution_id_status_idx" ON "institution_subscriptions"("institution_id", "status");

-- CreateIndex
CREATE INDEX "institution_subscriptions_plan_id_idx" ON "institution_subscriptions"("plan_id");

-- AddForeignKey
ALTER TABLE "platform_role_assignments" ADD CONSTRAINT "platform_role_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_role_assignments" ADD CONSTRAINT "platform_role_assignments_granted_by_user_id_fkey" FOREIGN KEY ("granted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_active_institution_id_fkey" FOREIGN KEY ("active_institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "user_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_parent_session_id_fkey" FOREIGN KEY ("parent_session_id") REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_memberships" ADD CONSTRAINT "institution_memberships_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_memberships" ADD CONSTRAINT "institution_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_institution_id_membership_id_fkey" FOREIGN KEY ("institution_id", "membership_id") REFERENCES "institution_memberships"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_institution_id_student_profile_id_fkey" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_invited_by_user_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_accepted_by_user_id_fkey" FOREIGN KEY ("accepted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_institution_id_hod_staff_id_fkey" FOREIGN KEY ("institution_id", "hod_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_terms" ADD CONSTRAINT "academic_terms_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_terms" ADD CONSTRAINT "academic_terms_institution_id_academic_year_id_fkey" FOREIGN KEY ("institution_id", "academic_year_id") REFERENCES "academic_years"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_semesters" ADD CONSTRAINT "curriculum_semesters_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_institution_id_academic_year_id_fkey" FOREIGN KEY ("institution_id", "academic_year_id") REFERENCES "academic_years"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_institution_id_class_id_fkey" FOREIGN KEY ("institution_id", "class_id") REFERENCES "classes"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_institution_id_class_teacher_staff_id_fkey" FOREIGN KEY ("institution_id", "class_teacher_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "division_batches" ADD CONSTRAINT "division_batches_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "division_batches" ADD CONSTRAINT "division_batches_institution_id_academic_year_id_division__fkey" FOREIGN KEY ("institution_id", "academic_year_id", "division_id") REFERENCES "divisions"("institution_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_institution_id_default_curriculum_semester_id_fkey" FOREIGN KEY ("institution_id", "default_curriculum_semester_id") REFERENCES "curriculum_semesters"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_institution" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_term" FOREIGN KEY ("institution_id", "academic_year_id", "academic_term_id") REFERENCES "academic_terms"("institution_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_curriculum_sem" FOREIGN KEY ("institution_id", "curriculum_semester_id") REFERENCES "curriculum_semesters"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_class" FOREIGN KEY ("institution_id", "academic_class_id") REFERENCES "classes"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_division" FOREIGN KEY ("institution_id", "academic_year_id", "academic_class_id", "division_id") REFERENCES "divisions"("institution_id", "academic_year_id", "class_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_batch" FOREIGN KEY ("institution_id", "academic_year_id", "division_id", "division_batch_id") REFERENCES "division_batches"("institution_id", "academic_year_id", "division_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_subject" FOREIGN KEY ("institution_id", "subject_id") REFERENCES "subjects"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_offerings" ADD CONSTRAINT "fk_offering_grading_scheme" FOREIGN KEY ("institution_id", "grading_scheme_id") REFERENCES "grading_schemes"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_teachers" ADD CONSTRAINT "subject_teachers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_teachers" ADD CONSTRAINT "subject_teachers_institution_id_subject_offering_id_fkey" FOREIGN KEY ("institution_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_teachers" ADD CONSTRAINT "subject_teachers_institution_id_staff_profile_id_fkey" FOREIGN KEY ("institution_id", "staff_profile_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_enrollments" ADD CONSTRAINT "fk_sub_enroll_inst" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_enrollments" ADD CONSTRAINT "fk_sub_enroll_offering" FOREIGN KEY ("institution_id", "academic_term_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "academic_term_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_enrollments" ADD CONSTRAINT "fk_sub_enroll_student" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_enrollments" ADD CONSTRAINT "fk_sub_enroll_term_enroll" FOREIGN KEY ("institution_id", "academic_term_id", "student_profile_id", "student_enrollment_id") REFERENCES "student_enrollments"("institution_id", "academic_term_id", "student_profile_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_institution_id_membership_id_fkey" FOREIGN KEY ("institution_id", "membership_id") REFERENCES "institution_memberships"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_institution_id_home_department_id_fkey" FOREIGN KEY ("institution_id", "home_department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_institution_id_membership_id_fkey" FOREIGN KEY ("institution_id", "membership_id") REFERENCES "institution_memberships"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_enrollments" ADD CONSTRAINT "fk_enrollment_inst" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_enrollments" ADD CONSTRAINT "fk_enrollment_student" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_enrollments" ADD CONSTRAINT "fk_enrollment_term" FOREIGN KEY ("institution_id", "academic_year_id", "academic_term_id") REFERENCES "academic_terms"("institution_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_enrollments" ADD CONSTRAINT "fk_enrollment_curr_sem" FOREIGN KEY ("institution_id", "curriculum_semester_id") REFERENCES "curriculum_semesters"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_enrollments" ADD CONSTRAINT "fk_enrollment_division" FOREIGN KEY ("institution_id", "academic_year_id", "division_id") REFERENCES "divisions"("institution_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_enrollments" ADD CONSTRAINT "fk_enrollment_batch" FOREIGN KEY ("institution_id", "academic_year_id", "division_id", "division_batch_id") REFERENCES "division_batches"("institution_id", "academic_year_id", "division_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_institution_id_parent_membership_id_fkey" FOREIGN KEY ("institution_id", "parent_membership_id") REFERENCES "institution_memberships"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_institution_id_student_profile_id_fkey" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_institution_id_student_profile_id_inv_fkey" FOREIGN KEY ("institution_id", "student_profile_id", "invitation_id") REFERENCES "institution_invitations"("institution_id", "student_profile_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_revoked_by_user_id_fkey" FOREIGN KEY ("revoked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lecture_sessions" ADD CONSTRAINT "lecture_sessions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lecture_sessions" ADD CONSTRAINT "lecture_sessions_institution_id_subject_offering_id_fkey" FOREIGN KEY ("institution_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lecture_sessions" ADD CONSTRAINT "lecture_sessions_institution_id_conducted_by_staff_id_fkey" FOREIGN KEY ("institution_id", "conducted_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lecture_sessions" ADD CONSTRAINT "lecture_sessions_institution_id_timetable_slot_id_fkey" FOREIGN KEY ("institution_id", "timetable_slot_id") REFERENCES "timetable_slots"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lecture_sessions" ADD CONSTRAINT "lecture_sessions_institution_id_curriculum_topic_id_fkey" FOREIGN KEY ("institution_id", "curriculum_topic_id") REFERENCES "curriculum_topics"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_qr_tokens" ADD CONSTRAINT "attendance_qr_tokens_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_qr_tokens" ADD CONSTRAINT "attendance_qr_tokens_institution_id_lecture_session_id_fkey" FOREIGN KEY ("institution_id", "lecture_session_id") REFERENCES "lecture_sessions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_institution_id_lecture_session_id_fkey" FOREIGN KEY ("institution_id", "lecture_session_id") REFERENCES "lecture_sessions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_institution_id_student_profile_id_fkey" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "fk_att_record_qr_token" FOREIGN KEY ("qr_token_id") REFERENCES "attendance_qr_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_scanned_device_id_fkey" FOREIGN KEY ("scanned_device_id") REFERENCES "user_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_marked_by_user_id_fkey" FOREIGN KEY ("marked_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_device_exception_approved_by_user_id_fkey" FOREIGN KEY ("device_exception_approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "fk_acr_institution" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "fk_acr_lecture_session" FOREIGN KEY ("institution_id", "lecture_session_id") REFERENCES "lecture_sessions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "fk_acr_attendance_record" FOREIGN KEY ("institution_id", "lecture_session_id", "attendance_record_id") REFERENCES "attendance_records"("institution_id", "lecture_session_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "fk_acr_approving_department" FOREIGN KEY ("institution_id", "approving_department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "fk_acr_requested_by" FOREIGN KEY ("institution_id", "requested_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "fk_acr_reviewed_by" FOREIGN KEY ("institution_id", "reviewed_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_resources" ADD CONSTRAINT "course_resources_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_resources" ADD CONSTRAINT "course_resources_institution_id_subject_offering_id_fkey" FOREIGN KEY ("institution_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_resources" ADD CONSTRAINT "course_resources_institution_id_uploaded_by_staff_id_fkey" FOREIGN KEY ("institution_id", "uploaded_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_institution_id_subject_offering_id_fkey" FOREIGN KEY ("institution_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_institution_id_created_by_staff_id_fkey" FOREIGN KEY ("institution_id", "created_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_institution_id_assignment_id_fkey" FOREIGN KEY ("institution_id", "assignment_id") REFERENCES "assignments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_institution_id_student_profile_id_fkey" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_institution_id_graded_by_staff_id_fkey" FOREIGN KEY ("institution_id", "graded_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_assignment_id_fkey" FOREIGN KEY ("institution_id", "assignment_id") REFERENCES "assignments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_submission_id_fkey" FOREIGN KEY ("institution_id", "submission_id") REFERENCES "assignment_submissions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_submission_version_id_fkey" FOREIGN KEY ("institution_id", "submission_version_id") REFERENCES "assignment_submission_versions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_course_resource_id_fkey" FOREIGN KEY ("institution_id", "course_resource_id") REFERENCES "course_resources"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_attendance_correction_id_fkey" FOREIGN KEY ("institution_id", "attendance_correction_id") REFERENCES "attendance_correction_requests"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_announcement_id_fkey" FOREIGN KEY ("institution_id", "announcement_id") REFERENCES "announcements"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_institution_id_activity_id_fkey" FOREIGN KEY ("institution_id", "activity_id") REFERENCES "extracurricular_activities"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_schemes" ADD CONSTRAINT "grading_schemes_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_schemes" ADD CONSTRAINT "grading_schemes_formula_validated_by_user_id_fkey" FOREIGN KEY ("formula_validated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_assessment_components" ADD CONSTRAINT "subject_assessment_components_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_assessment_components" ADD CONSTRAINT "subject_assessment_components_institution_id_subject_offer_fkey" FOREIGN KEY ("institution_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_cycles" ADD CONSTRAINT "exam_cycles_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_cycles" ADD CONSTRAINT "exam_cycles_institution_id_academic_term_id_fkey" FOREIGN KEY ("institution_id", "academic_term_id") REFERENCES "academic_terms"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_cycles" ADD CONSTRAINT "exam_cycles_institution_id_default_grading_scheme_id_fkey" FOREIGN KEY ("institution_id", "default_grading_scheme_id") REFERENCES "grading_schemes"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_academic_term_id_exam_cycle__fkey" FOREIGN KEY ("institution_id", "academic_term_id", "exam_cycle_id") REFERENCES "exam_cycles"("institution_id", "academic_term_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_academic_term_id_subject_off_fkey" FOREIGN KEY ("institution_id", "academic_term_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "academic_term_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_approving_department_id_fkey" FOREIGN KEY ("institution_id", "approving_department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_subject_department_id_fkey" FOREIGN KEY ("institution_id", "subject_department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_grading_scheme_id_fkey" FOREIGN KEY ("institution_id", "grading_scheme_id") REFERENCES "grading_schemes"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_submitted_by_staff_id_fkey" FOREIGN KEY ("institution_id", "submitted_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_reviewed_by_staff_id_fkey" FOREIGN KEY ("institution_id", "reviewed_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_institution_id_secondary_reviewed_by_staff__fkey" FOREIGN KEY ("institution_id", "secondary_reviewed_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_batches" ADD CONSTRAINT "result_batches_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_institution_id_result_batch_id_fkey" FOREIGN KEY ("institution_id", "result_batch_id") REFERENCES "result_batches"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_institution_id_student_profile_id_fkey" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_institution_id_entered_by_staff_id_fkey" FOREIGN KEY ("institution_id", "entered_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_withheld_by_user_id_fkey" FOREIGN KEY ("withheld_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_component_marks" ADD CONSTRAINT "student_component_marks_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_component_marks" ADD CONSTRAINT "student_component_marks_institution_id_student_result_id_fkey" FOREIGN KEY ("institution_id", "student_result_id") REFERENCES "student_results"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_component_marks" ADD CONSTRAINT "student_component_marks_institution_id_assessment_componen_fkey" FOREIGN KEY ("institution_id", "assessment_component_id") REFERENCES "subject_assessment_components"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_component_marks" ADD CONSTRAINT "student_component_marks_institution_id_entered_by_staff_id_fkey" FOREIGN KEY ("institution_id", "entered_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_component_marks" ADD CONSTRAINT "student_component_marks_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_summaries" ADD CONSTRAINT "student_term_summaries_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_summaries" ADD CONSTRAINT "student_term_summaries_institution_id_student_profile_id_fkey" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_summaries" ADD CONSTRAINT "student_term_summaries_institution_id_academic_term_id_fkey" FOREIGN KEY ("institution_id", "academic_term_id") REFERENCES "academic_terms"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_summaries" ADD CONSTRAINT "student_term_summaries_institution_id_curriculum_semester__fkey" FOREIGN KEY ("institution_id", "curriculum_semester_id") REFERENCES "curriculum_semesters"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_summaries" ADD CONSTRAINT "student_term_summaries_institution_id_grading_scheme_id_fkey" FOREIGN KEY ("institution_id", "grading_scheme_id") REFERENCES "grading_schemes"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_summaries" ADD CONSTRAINT "student_term_summaries_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "user_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retention_policies" ADD CONSTRAINT "retention_policies_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retention_policies" ADD CONSTRAINT "retention_policies_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_holds" ADD CONSTRAINT "legal_holds_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_holds" ADD CONSTRAINT "legal_holds_placed_by_user_id_fkey" FOREIGN KEY ("placed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_holds" ADD CONSTRAINT "legal_holds_released_by_user_id_fkey" FOREIGN KEY ("released_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_security_tokens" ADD CONSTRAINT "auth_security_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_mfa_factors" ADD CONSTRAINT "user_mfa_factors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_institution_id_academic_year_id_fkey" FOREIGN KEY ("institution_id", "academic_year_id") REFERENCES "academic_years"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_institution_id_academic_year_id_a_fkey" FOREIGN KEY ("institution_id", "academic_year_id", "academic_term_id") REFERENCES "academic_terms"("institution_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_institution_id_academic_term_id_fkey" FOREIGN KEY ("institution_id", "academic_term_id") REFERENCES "academic_terms"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_institution_id_academic_term_id_subject_of_fkey" FOREIGN KEY ("institution_id", "academic_term_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "academic_term_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_institution_id_staff_profile_id_fkey" FOREIGN KEY ("institution_id", "staff_profile_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_exceptions" ADD CONSTRAINT "timetable_exceptions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_exceptions" ADD CONSTRAINT "timetable_exceptions_institution_id_timetable_slot_id_fkey" FOREIGN KEY ("institution_id", "timetable_slot_id") REFERENCES "timetable_slots"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_exceptions" ADD CONSTRAINT "timetable_exceptions_institution_id_substitute_staff_id_fkey" FOREIGN KEY ("institution_id", "substitute_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_exceptions" ADD CONSTRAINT "timetable_exceptions_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_units" ADD CONSTRAINT "curriculum_units_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_units" ADD CONSTRAINT "curriculum_units_institution_id_subject_id_fkey" FOREIGN KEY ("institution_id", "subject_id") REFERENCES "subjects"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_topics" ADD CONSTRAINT "curriculum_topics_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_topics" ADD CONSTRAINT "curriculum_topics_institution_id_curriculum_unit_id_fkey" FOREIGN KEY ("institution_id", "curriculum_unit_id") REFERENCES "curriculum_units"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offering_syllabus_progress" ADD CONSTRAINT "offering_syllabus_progress_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offering_syllabus_progress" ADD CONSTRAINT "offering_syllabus_progress_institution_id_subject_offering_fkey" FOREIGN KEY ("institution_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offering_syllabus_progress" ADD CONSTRAINT "offering_syllabus_progress_institution_id_curriculum_topic_fkey" FOREIGN KEY ("institution_id", "curriculum_topic_id") REFERENCES "curriculum_topics"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offering_syllabus_progress" ADD CONSTRAINT "offering_syllabus_progress_institution_id_lecture_session__fkey" FOREIGN KEY ("institution_id", "lecture_session_id") REFERENCES "lecture_sessions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offering_syllabus_progress" ADD CONSTRAINT "offering_syllabus_progress_institution_id_updated_by_staff_fkey" FOREIGN KEY ("institution_id", "updated_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_inst" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_year" FOREIGN KEY ("institution_id", "academic_year_id") REFERENCES "academic_years"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_enrollment" FOREIGN KEY ("institution_id", "student_enrollment_id") REFERENCES "student_enrollments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_from_div" FOREIGN KEY ("institution_id", "academic_year_id", "from_division_id") REFERENCES "divisions"("institution_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_to_div" FOREIGN KEY ("institution_id", "academic_year_id", "to_division_id") REFERENCES "divisions"("institution_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_from_batch" FOREIGN KEY ("institution_id", "academic_year_id", "from_division_id", "from_batch_id") REFERENCES "division_batches"("institution_id", "academic_year_id", "division_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_to_batch" FOREIGN KEY ("institution_id", "academic_year_id", "to_division_id", "to_batch_id") REFERENCES "division_batches"("institution_id", "academic_year_id", "division_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_movement_logs" ADD CONSTRAINT "fk_eml_moved_by" FOREIGN KEY ("moved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_scan_attempts" ADD CONSTRAINT "fk_asa_inst" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_scan_attempts" ADD CONSTRAINT "fk_asa_session" FOREIGN KEY ("institution_id", "lecture_session_id") REFERENCES "lecture_sessions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_scan_attempts" ADD CONSTRAINT "fk_asa_student" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_scan_attempts" ADD CONSTRAINT "fk_asa_qr_token" FOREIGN KEY ("qr_token_id") REFERENCES "attendance_qr_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_scan_attempts" ADD CONSTRAINT "fk_asa_device" FOREIGN KEY ("device_id") REFERENCES "user_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_wifi_aps" ADD CONSTRAINT "institution_wifi_aps_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_wifi_aps" ADD CONSTRAINT "institution_wifi_aps_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_wifi_aps" ADD CONSTRAINT "institution_wifi_aps_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_submission_versions" ADD CONSTRAINT "assignment_submission_versions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_submission_versions" ADD CONSTRAINT "assignment_submission_versions_institution_id_submission_i_fkey" FOREIGN KEY ("institution_id", "submission_id") REFERENCES "assignment_submissions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_submission_versions" ADD CONSTRAINT "assignment_submission_versions_institution_id_graded_by_st_fkey" FOREIGN KEY ("institution_id", "graded_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_targets" ADD CONSTRAINT "announcement_targets_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_targets" ADD CONSTRAINT "announcement_targets_institution_id_announcement_id_fkey" FOREIGN KEY ("institution_id", "announcement_id") REFERENCES "announcements"("institution_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_targets" ADD CONSTRAINT "announcement_targets_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_targets" ADD CONSTRAINT "announcement_targets_institution_id_academic_class_id_fkey" FOREIGN KEY ("institution_id", "academic_class_id") REFERENCES "classes"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_targets" ADD CONSTRAINT "announcement_targets_institution_id_division_id_fkey" FOREIGN KEY ("institution_id", "division_id") REFERENCES "divisions"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_targets" ADD CONSTRAINT "announcement_targets_institution_id_subject_offering_id_fkey" FOREIGN KEY ("institution_id", "subject_offering_id") REFERENCES "subject_offerings"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_institution_id_department_id_fkey" FOREIGN KEY ("institution_id", "department_id") REFERENCES "departments"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_institution_id_academic_term_id_fkey" FOREIGN KEY ("institution_id", "academic_term_id") REFERENCES "academic_terms"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_institution_id_coordinator_staf_fkey" FOREIGN KEY ("institution_id", "coordinator_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_registrations" ADD CONSTRAINT "activity_registrations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_registrations" ADD CONSTRAINT "activity_registrations_institution_id_activity_id_fkey" FOREIGN KEY ("institution_id", "activity_id") REFERENCES "extracurricular_activities"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_registrations" ADD CONSTRAINT "activity_registrations_institution_id_student_profile_id_fkey" FOREIGN KEY ("institution_id", "student_profile_id") REFERENCES "student_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_registrations" ADD CONSTRAINT "activity_registrations_institution_id_verified_by_staff_id_fkey" FOREIGN KEY ("institution_id", "verified_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_publication_histories" ADD CONSTRAINT "result_publication_histories_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_publication_histories" ADD CONSTRAINT "result_publication_histories_institution_id_result_batch_i_fkey" FOREIGN KEY ("institution_id", "result_batch_id") REFERENCES "result_batches"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_publication_histories" ADD CONSTRAINT "result_publication_histories_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_publication_histories" ADD CONSTRAINT "result_publication_histories_institution_id_actor_staff_id_fkey" FOREIGN KEY ("institution_id", "actor_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_correction_requests" ADD CONSTRAINT "result_correction_requests_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_correction_requests" ADD CONSTRAINT "result_correction_requests_institution_id_result_batch_id_fkey" FOREIGN KEY ("institution_id", "result_batch_id") REFERENCES "result_batches"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_correction_requests" ADD CONSTRAINT "result_correction_requests_institution_id_student_result_i_fkey" FOREIGN KEY ("institution_id", "student_result_id") REFERENCES "student_results"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_correction_requests" ADD CONSTRAINT "result_correction_requests_institution_id_student_componen_fkey" FOREIGN KEY ("institution_id", "student_component_mark_id") REFERENCES "student_component_marks"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_correction_requests" ADD CONSTRAINT "result_correction_requests_institution_id_requested_by_sta_fkey" FOREIGN KEY ("institution_id", "requested_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_correction_requests" ADD CONSTRAINT "result_correction_requests_institution_id_reviewed_by_staf_fkey" FOREIGN KEY ("institution_id", "reviewed_by_staff_id") REFERENCES "staff_profiles"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_correction_requests" ADD CONSTRAINT "result_correction_requests_applied_by_user_id_fkey" FOREIGN KEY ("applied_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "async_job_records" ADD CONSTRAINT "async_job_records_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "async_job_records" ADD CONSTRAINT "async_job_records_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "async_job_records" ADD CONSTRAINT "async_job_records_institution_id_input_file_asset_id_fkey" FOREIGN KEY ("institution_id", "input_file_asset_id") REFERENCES "file_assets"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "async_job_records" ADD CONSTRAINT "async_job_records_institution_id_output_file_asset_id_fkey" FOREIGN KEY ("institution_id", "output_file_asset_id") REFERENCES "file_assets"("institution_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_subscriptions" ADD CONSTRAINT "institution_subscriptions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_subscriptions" ADD CONSTRAINT "institution_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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

