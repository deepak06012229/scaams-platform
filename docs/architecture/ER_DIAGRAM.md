# SCAAMS 2.0 — Entity-Relationship Diagram & Cardinality Specification

> **Status:** Updated per Approved Architecture Decisions (Pre-Migration Final Review)  
> **Prisma Schema Proposal:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma)  
> **Related Documents:** [DATABASE_DESIGN.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md) | [ROLE_PERMISSION_MATRIX.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ROLE_PERMISSION_MATRIX.md) | [DATABASE_DECISIONS.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DECISIONS.md)

---

## 1. Architectural Scope Classification (43 Models)

1. **Platform & Authentication Scope (`5 tables`)**: `institutions`, `users`, `platform_role_assignments` (scoped platform role `PLATFORM_ADMIN`, separate from institution roles), `user_devices`, `auth_sessions`.
2. **Institution Membership, Invitations & RBAC Scope (`3 tables`)**: `institution_memberships`, `membership_roles` (multi-role per institution), `institution_invitations` (single-use expiring invitations for initial `PRINCIPAL`, staff, and verified parent onboarding).
3. **Academic Structure & Curriculum Scope (`11 tables`)**: `departments`, `academic_years`, `academic_terms` (Odd/Even calendar terms), `curriculum_semesters` (Sem 1..8), `classes`, `divisions`, `division_batches` (optional A1/A2/A3 lab batches), `subjects`, `subject_offerings`, `subject_teachers`, `subject_enrollments` (optional electives).
4. **People, Enrollments & Parent-Child Relationships (`4 tables`)**: `student_profiles`, `staff_profiles`, `student_enrollments`, `parent_student_links`.
5. **Attendance, QR Engine & Post-Lock Approvals (`4 tables`)**: `lecture_sessions`, `attendance_qr_tokens`, `attendance_records`, `attendance_correction_requests`.
6. **Course Resources, Assignments, Submissions & Private Object Storage (`4 tables`)**: `course_resources`, `assignments`, `assignment_submissions`, `file_assets`.
7. **Grading Schemes, Results Approval & SGPA/CGPA Readiness (`7 tables`)**: `grading_schemes`, `subject_assessment_components`, `exam_cycles`, `result_batches`, `student_results`, `student_component_marks`, `student_term_summaries`.
8. **Notifications, Retention Governance & Audit Logs (`5 tables`)**: `notifications`, `notification_deliveries`, `retention_policies`, `legal_holds`, `audit_logs`.

---

## 2. Consolidated Domain Overview ER Diagram

```mermaid
erDiagram
    users ||--o{ platform_role_assignments : "holds platform role"
    users ||--o{ user_devices : "registers"
    users ||--o{ auth_sessions : "opens"
    users ||--o{ institution_memberships : "joins"
    institutions ||--o{ institution_memberships : "has members"
    institutions ||--o{ institution_invitations : "issues"

    institution_memberships ||--o{ membership_roles : "holds college roles"
    institution_memberships ||--o| student_profiles : "profiles as"
    institution_memberships ||--o| staff_profiles : "profiles as"
    institution_memberships ||--o{ parent_student_links : "parent in"
    student_profiles ||--o{ parent_student_links : "child in"

    institutions ||--o{ departments : "organizes"
    staff_profiles o|--o{ departments : "heads as HOD"
    departments ||--o{ classes : "contains"
    departments ||--o{ subjects : "owns"
    institutions ||--o{ academic_years : "runs"
    institutions ||--o{ curriculum_semesters : "defines Sem 1-8"
    academic_years ||--o{ academic_terms : "divides into terms"
    academic_years ||--o{ divisions : "instantiates"
    classes ||--o{ divisions : "splits into"
    divisions ||--o{ division_batches : "optional A1/A2/A3"

    academic_terms ||--o{ subject_offerings : "schedules"
    curriculum_semesters ||--o{ subject_offerings : "maps sem"
    divisions o|--o{ subject_offerings : "receives"
    division_batches o|--o{ subject_offerings : "optional batch"
    subjects ||--o{ subject_offerings : "offered via"
    subject_offerings ||--o{ subject_teachers : "assigned"
    subject_offerings ||--o{ subject_enrollments : "optional electives"

    student_profiles ||--o{ student_enrollments : "enrolled via"
    academic_terms ||--o{ student_enrollments : "for term"
    divisions ||--o{ student_enrollments : "placed in"
    division_batches o|--o{ student_enrollments : "optional batch"

    subject_offerings ||--o{ lecture_sessions : "conducts"
    lecture_sessions ||--o{ attendance_qr_tokens : "rotates"
    lecture_sessions ||--o{ attendance_records : "logs"
    attendance_records ||--o{ attendance_correction_requests : "post-lock HOD review"

    subject_offerings ||--o{ course_resources : "shares"
    subject_offerings ||--o{ assignments : "issues"
    course_resources ||--o{ file_assets : "attaches"
    assignments ||--o{ assignment_submissions : "collects"
    assignments ||--o{ file_assets : "attaches"
    assignment_submissions ||--o{ file_assets : "attaches"

    grading_schemes ||--o{ result_batches : "versions rules"
    subject_offerings ||--o{ subject_assessment_components : "defines components"
    academic_terms ||--o{ exam_cycles : "evaluates in"
    exam_cycles ||--o{ result_batches : "groups"
    result_batches ||--o{ student_results : "contains"
    student_results ||--o{ student_component_marks : "stores component marks"
    academic_terms ||--o{ student_term_summaries : "SGPA/CGPA ready"

    users ||--o{ notifications : "receives"
    notifications ||--o{ notification_deliveries : "dispatches"
    institutions ||--o{ retention_policies : "governs"
    institutions ||--o{ legal_holds : "protects"
    institutions ||--o{ audit_logs : "audits"
```

---

## 3. Detailed Module ER Diagrams

### 3.1 Tenancy, Platform & Institution Roles, Invitations & Parent-Child Links

```mermaid
erDiagram
    institutions {
        uuid id PK
        string code UK
        string name
        string timezone
        enum status
    }
    users {
        uuid id PK
        string email UK
        string phone UK
        string password_hash
        enum status
        timestamptz email_verified_at
        timestamptz phone_verified_at
        string legacy_reference
    }
    platform_role_assignments {
        uuid id PK
        uuid user_id FK
        enum role
        uuid granted_by_user_id FK
        timestamptz revoked_at
    }
    institution_memberships {
        uuid id PK
        uuid institution_id FK
        uuid user_id FK
        enum status
    }
    membership_roles {
        uuid id PK
        uuid institution_id FK
        uuid membership_id FK
        enum role
        timestamptz revoked_at
    }
    institution_invitations {
        uuid id PK
        uuid institution_id FK
        string email
        string phone
        enum intended_role
        uuid student_profile_id FK
        string token_hash UK
        enum status
        timestamptz expires_at
    }
    parent_student_links {
        uuid id PK
        uuid institution_id FK
        uuid parent_membership_id FK
        uuid student_profile_id FK
        enum relationship_type
        boolean can_view_attendance
        boolean can_view_results
        boolean can_view_assignments
        boolean can_download_submission_files
        enum verification_status
        enum verification_source
        uuid invitation_id FK
    }

    users ||--o{ platform_role_assignments : "scoped platform roles"
    users ||--o{ institution_memberships : "1:N"
    institutions ||--o{ institution_memberships : "1:N"
    institutions ||--o{ institution_invitations : "1:N"
    institution_memberships ||--o{ membership_roles : "1:N multi-role"
    institution_memberships ||--o{ parent_student_links : "parent M:N"
    institution_invitations o|--o{ parent_student_links : "verifies"
```

### 3.2 Academic Terms vs Curriculum Semesters, Batches & Electives

```mermaid
erDiagram
    academic_years {
        uuid id PK
        uuid institution_id FK
        string name UK
        boolean is_current
        enum status
    }
    academic_terms {
        uuid id PK
        uuid institution_id FK
        uuid academic_year_id FK
        string name
        enum term_type
        int term_number
        boolean is_current
    }
    curriculum_semesters {
        uuid id PK
        uuid institution_id FK
        int semester_number UK
        string code UK
        string name
        int year_level
    }
    classes {
        uuid id PK
        uuid institution_id FK
        uuid department_id FK
        string code UK
        int year_level
    }
    divisions {
        uuid id PK
        uuid institution_id FK
        uuid academic_year_id FK
        uuid class_id FK
        string name
    }
    division_batches {
        uuid id PK
        uuid institution_id FK
        uuid academic_year_id FK
        uuid division_id FK
        string code UK
        string name
    }
    subject_offerings {
        uuid id PK
        uuid institution_id FK
        uuid academic_term_id FK
        uuid curriculum_semester_id FK
        uuid academic_class_id FK
        uuid division_id FK
        uuid division_batch_id FK
        uuid subject_id FK
        enum offering_scope
    }
    student_enrollments {
        uuid id PK
        uuid institution_id FK
        uuid academic_term_id FK
        uuid curriculum_semester_id FK
        uuid student_profile_id FK
        uuid division_id FK
        uuid division_batch_id FK
        string roll_number
    }
    subject_enrollments {
        uuid id PK
        uuid institution_id FK
        uuid academic_term_id FK
        uuid subject_offering_id FK
        uuid student_profile_id FK
        uuid student_enrollment_id FK
        enum status
    }

    academic_years ||--o{ academic_terms : "Odd/Even terms"
    academic_years ||--o{ divisions : "year-scoped"
    classes ||--o{ divisions : "1:N"
    divisions ||--o{ division_batches : "optional A1/A2/A3"
    academic_terms ||--o{ subject_offerings : "1:N"
    curriculum_semesters ||--o{ subject_offerings : "1:N"
    divisions o|--o{ subject_offerings : "division core"
    division_batches o|--o{ subject_offerings : "lab batch"
    subject_offerings ||--o{ subject_enrollments : "electives"
    student_enrollments ||--o{ subject_enrollments : "term validated"
```

### 3.3 Attendance, QR Security & Post-Lock Approval

```mermaid
erDiagram
    lecture_sessions {
        uuid id PK
        uuid institution_id FK
        uuid subject_offering_id FK
        uuid conducted_by_staff_id FK
        enum status
        boolean qr_enabled
        int qr_rotation_seconds
        boolean require_geofence
        boolean require_wifi_signal
    }
    attendance_qr_tokens {
        uuid id PK
        uuid institution_id FK
        uuid lecture_session_id FK
        string token_hash UK
        int sequence_no
        timestamptz expires_at
    }
    attendance_records {
        uuid id PK
        uuid institution_id FK
        uuid lecture_session_id FK
        uuid student_profile_id FK
        uuid qr_token_id FK
        uuid scanned_device_id FK
        enum scan_platform
        boolean is_device_exception
        enum status
        enum marking_source
    }
    attendance_correction_requests {
        uuid id PK
        uuid institution_id FK
        uuid lecture_session_id FK
        uuid attendance_record_id FK
        uuid requested_by_staff_id FK
        enum previous_status
        enum requested_status
        enum status
        uuid reviewed_by_staff_id FK
    }

    lecture_sessions ||--o{ attendance_qr_tokens : "1:N"
    lecture_sessions ||--o{ attendance_records : "1:N"
    attendance_qr_tokens o|--o{ attendance_records : "verifies"
    attendance_records ||--o{ attendance_correction_requests : "post-lock workflow"
```

### 3.4 Configurable Grading, Component-Wise Marks & Results Approval

```mermaid
erDiagram
    grading_schemes {
        uuid id PK
        uuid institution_id FK
        string code
        int version
        enum scale_type
        jsonb grade_bands
        jsonb aggregation_config
    }
    subject_assessment_components {
        uuid id PK
        uuid institution_id FK
        uuid subject_offering_id FK
        enum component_type
        string code UK
        numeric max_marks
        numeric weight_percentage
        boolean is_mandatory_to_pass
    }
    exam_cycles {
        uuid id PK
        uuid institution_id FK
        uuid academic_term_id FK
        uuid default_grading_scheme_id FK
        string code UK
        enum exam_type
        enum status
    }
    result_batches {
        uuid id PK
        uuid institution_id FK
        uuid academic_term_id FK
        uuid exam_cycle_id FK
        uuid subject_offering_id FK
        uuid approving_department_id FK
        uuid subject_department_id FK
        uuid grading_scheme_id FK
        boolean requires_subject_dept_review
        boolean escalated_to_principal
        enum status
        uuid submitted_by_staff_id FK
        uuid reviewed_by_staff_id FK
        uuid secondary_reviewed_by_staff_id FK
    }
    student_results {
        uuid id PK
        uuid institution_id FK
        uuid result_batch_id FK
        uuid student_profile_id FK
        numeric total_marks_obtained
        numeric total_max_marks
        boolean is_withheld
        string grade
        numeric grade_points
        enum result_status
    }
    student_component_marks {
        uuid id PK
        uuid institution_id FK
        uuid student_result_id FK
        uuid assessment_component_id FK
        numeric marks_obtained
        numeric max_marks_snapshot
        boolean is_absent
    }
    student_term_summaries {
        uuid id PK
        uuid institution_id FK
        uuid student_profile_id FK
        uuid academic_term_id FK
        uuid curriculum_semester_id FK
        uuid grading_scheme_id FK
        numeric sgpa
        numeric cgpa
        enum overall_status
        boolean is_published
    }

    grading_schemes o|--o{ result_batches : "snapshots version"
    grading_schemes ||--o{ student_term_summaries : "snapshots version"
    exam_cycles ||--o{ result_batches : "1:N"
    result_batches ||--o{ student_results : "1:N"
    student_results ||--o{ student_component_marks : "1:N components"
    subject_assessment_components ||--o{ student_component_marks : "component def"
```

---

## 4. Key Relationship & Cardinality Reference

| Parent Entity | Child Entity | Cardinality | Foreign Key Mapping | Delete Policy | Integrity Guarantee |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `users` | `platform_role_assignments` | `1 : N` | `(user_id) -> users(id)` | `RESTRICT` | Scoped `PLATFORM_ADMIN` separate from college roles |
| `institutions` | `institution_invitations` | `1 : N` | `(institution_id) -> institutions(id)` | `RESTRICT` | Secure Principal, staff, and parent invite workflow |
| `academic_years` | `academic_terms` | `1 : N` | `(institution_id, academic_year_id)` | `RESTRICT` | Odd/Even calendar terms separate from Sem 1–8 |
| `divisions` | `division_batches` | `1 : N` | `(institution_id, academic_year_id, division_id)` | `RESTRICT` | Optional practical batches (`A1`, `A2`, `A3`) |
| `divisions` | `subject_offerings` | `0..1 : N` | `(institution_id, academic_year_id, division_id)` | `RESTRICT` | Nullable only for cross-division `ELECTIVE` |
| `division_batches` | `subject_offerings` | `0..1 : N` | `(institution_id, academic_year_id, division_id, division_batch_id)` | `RESTRICT` | Batch-level practical offering |
| `subject_offerings` | `subject_enrollments` | `1 : N` | `(institution_id, academic_term_id, subject_offering_id)` | `RESTRICT` | Student-level elective enrollment |
| `student_enrollments` | `subject_enrollments` | `1 : N` | `(institution_id, academic_term_id, student_profile_id, student_enrollment_id)` | `RESTRICT` | Prevents cross-student / cross-term elective mismatch |
| `attendance_records` | `attendance_correction_requests` | `1 : N` | `(institution_id, lecture_session_id, attendance_record_id)` | `RESTRICT` | Mandatory HOD approval after lecture lock |
| `subject_offerings` | `subject_assessment_components` | `1 : N` | `(institution_id, subject_offering_id)` | `RESTRICT` | Separate Internal/External/Practical/Assignment components |
| `student_results` | `student_component_marks` | `1 : N` | `(institution_id, student_result_id)` | `RESTRICT` | Component-wise marks stored separately |
| `departments` | `result_batches` (Class) | `1 : N` | `(institution_id, approving_department_id)` | `RESTRICT` | Default Class Department HOD approval |
| `departments` | `result_batches` (Subject) | `1 : N` | `(institution_id, subject_department_id)` | `RESTRICT` | Subject Department recorded separately + optional L2 review |
| `grading_schemes` | `result_batches` | `0..1 : N` | `(institution_id, grading_scheme_id)` | `RESTRICT` | Preserves exact grading scheme version per published batch |
| `institutions` | `retention_policies` | `1 : N` | `(institution_id) -> institutions(id)` | `RESTRICT` | Configurable retention per category |
| `institutions` | `legal_holds` | `1 : N` | `(institution_id) -> institutions(id)` | `RESTRICT` | Blocks archival/deletion under active hold |
