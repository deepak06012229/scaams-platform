# SCAAMS 2.0 — Role-Based & Resource-Level Authorization Matrix

> **Status:** Updated per Approved Architecture Decisions (Pre-Migration Final Review)  
> **Prisma Schema Proposal:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma)  
> **Related Documents:** [DATABASE_DESIGN.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md) | [ER_DIAGRAM.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ER_DIAGRAM.md) | [DATABASE_DECISIONS.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DECISIONS.md)

---

## 1. Security & Scoped Role Model

SCAAMS 2.0 separates **Platform Roles** (`platform_role_assignments`) from **Institution Roles** (`institution_memberships` + `membership_roles`):

1. **Platform Scope (`PLATFORM_ADMIN`)**:
   - Stored exclusively in `platform_role_assignments` (`role = 'PLATFORM_ADMIN'`, `revoked_at IS NULL`), **never** as a boolean on `users` and **never** mixed into `institution_roles`.
   - Manages platform tenancy: creates `institutions`, suspends/archives tenants, configures platform health, and issues the initial secure `PRINCIPAL` invitation (`institution_invitations`).
   - Does **not** act as a regular academic user inside a college unless explicitly granted an institution membership.
2. **Institution Scope (`STUDENT`, `PARENT`, `TEACHER`, `HOD`, `PRINCIPAL`)**:
   - Stored in `membership_roles` linked to `institution_memberships`.
   - **Multi-Role Support:** A user may hold multiple active roles in the same institution (e.g., `HOD` + `TEACHER`, `TEACHER` + `PARENT`, `PRINCIPAL` + `TEACHER` if allowed by institution policy).
   - **Strict Tenant Isolation:** Every institution-scoped query is bound to `activeInstitutionId` verified against `institution_memberships`.
3. **Maker-Checker Separation of Duties**:
   - A `TEACHER` cannot approve their own results.
   - An `HOD` who is also the submitting teacher (`submitted_by_staff_id = hod_staff_id`) **cannot** self-approve `result_batches` or `attendance_correction_requests`—approval escalates to `PRINCIPAL` (or another designated independent approver).

---

## 2. Role Hierarchy & Scope Summary

| Role | Table Anchor | Resource Ownership Scope | Multi-Role / Escalation Rule |
| :--- | :--- | :--- | :--- |
| **`PLATFORM_ADMIN`** | `platform_role_assignments` | Platform-wide tenant governance (`institutions`, initial `PRINCIPAL` invites) | Separate from college roles; audited on all tenant actions |
| **`PRINCIPAL`** | `staff_profiles` + `membership_roles` | Entire `institution_id` | Institution oversight, exceptional overrides, escalated result approvals, retention & legal holds |
| **`HOD`** | `staff_profiles` + `departments.hod_staff_id` | Assigned `department_id` | Approves Class Dept results (`approving_department_id`), optional L2 Subject Dept review (`subject_department_id`), post-lock attendance corrections; escalates own-taught courses |
| **`TEACHER`** | `staff_profiles` + `subject_teachers` | Active `subject_offerings` (+ optional `divisions.class_teacher_staff_id`) | Manages lectures, dynamic QR, pre-lock attendance, assignments, component marks, result submission |
| **`PARENT`** | `institution_memberships` + `parent_student_links` | Verified linked children (`verification_status = 'VERIFIED'`) | Granular link flags; **never** auto-receives raw student submission file download access |
| **`STUDENT`** | `student_profiles` + `student_enrollments` (+ `subject_enrollments`) | Self (`student_profile_id`) | Cannot self-verify parent links; sees only `PUBLISHED` & non-withheld results |

---

## 3. Comprehensive Role-Permission Matrix

**Legend:** **C** = Create | **R** = Read | **U** = Update | **D** = Soft-Delete/Revoke | **A** = Approve/Publish/Action  
**Scope Key:** `Platform` = All tenants | `Inst` = Own `institution_id` | `Dept` = Owned `department_id` | `Assigned` = Active `subject_teachers` | `Linked` = Verified `parent_student_links` | `Own` = Self | `—` = Denied

### 3.1 Platform, Institutions, Onboarding & Retention Governance

| Resource / Action | Platform Admin | Principal | HOD | Teacher | Parent | Student |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Create / Suspend `institutions` | **C / R / U** (`Platform`) | R / U (`Inst` settings) | R | R | R (public) | R (public) |
| Invite initial `PRINCIPAL` (`institution_invitations`) | **C / R / D** (`Platform`) | — | — | — | — | — |
| Invite `HOD` / `TEACHER` / `PARENT` / `STUDENT` | — | **C / R / D** (`Inst`) | **C / R** (`Dept` staff/parent*) | — | — | — |
| Manage `retention_policies` & `legal_holds` | R (oversight) | **C / R / U / A** (`Inst`) | — | — | — | — |
| Execute / Audit archival & controlled deletion | R | **A** (`Inst`, audited) | — | — | — | — |

### 3.2 Academic Structure, Batches & Electives

| Resource / Action | Platform Admin | Principal | HOD | Teacher | Parent | Student |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Departments & HOD assignment | — | **C / R / U / D** (`Inst`) | R (`Inst`) | R (`Inst`) | R | R |
| Academic Years & `academic_terms` (Odd/Even) | — | **C / R / U** (`Inst`) | R (`Inst`) | R (`Inst`) | R | R |
| `curriculum_semesters` (Sem 1–8) & `grading_schemes` | — | **C / R / U** (`Inst`) | R (`Inst`) | R (`Inst`) | R | R |
| Classes, Divisions & optional `division_batches` | — | **C / R / U / D** (`Inst`) | **C / R / U** (`Dept`) | R (`Inst`) | R | R |
| Subjects & `subject_offerings` (core, batch, elective) | — | **C / R / U / D** (`Inst`) | **C / R / U** (`Dept`) | R (`Assigned`) | R (`Linked`) | R (`Own`) |
| `subject_assessment_components` | — | **C / R / U** (`Inst`) | **C / R / U** (`Dept`) | **R / U*** (`Assigned`, policy) | — | R (weights) |
| `student_enrollments` & optional `subject_enrollments` | — | **C / R / U** (`Inst`) | **C / R / U** (`Dept`) | R (`Assigned`) | R (`Linked`) | R (`Own`) |
| `parent_student_links` (import / verify / revoke) | — | **C / R / U / A** (`Inst`) | **R / A*** (`Dept` policy) | — | R (`Linked`) | R (`Own`) |

*\*Pending policy toggle: Principal always holds full institution authority; HOD delegation and parent download policy (`can_download_submission_files`) are configurable per institution.*

### 3.3 Attendance, QR Scanning & Post-Lock Corrections

| Resource / Action | Platform Admin | Principal | HOD | Teacher | Parent | Student |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Start / Manage `lecture_sessions` | — | R (`Inst`) | **C / R / U** (`Dept`) | **C / R / U** (`Assigned`) | — | R (`Own` enrolled) |
| Issue / Rotate dynamic `attendance_qr_tokens` | — | — | **C / A** (`Dept` if teaching) | **C / A** (`Assigned` active) | — | — |
| Scan QR (`WEB` or `ANDROID`) into `attendance_records` | — | — | — | — | — | **C** (`Own` enrolled) |
| Edit attendance while session is `ACTIVE` (pre-lock) | — | — | **C / U** (`Dept`, audited) | **C / U** (`Assigned`, audited) | — | — |
| Approve audited device exception (`is_device_exception`) | — | **A** (`Inst`, audited) | **A** (`Dept`, audited) | **A** (`Assigned` pre-lock, audited) | — | — |
| Submit post-lock `attendance_correction_requests` | — | — | **C** (`Dept` if teaching) | **C** (`Assigned`, reason req.) | — | — |
| Approve / Reject post-lock correction requests | — | **A** (`Inst`, incl. HOD escalations) | **A** (`Dept`, **non-requester**) | — | — | — |
| View attendance & reports | — | R (`Inst`) | R (`Dept`) | R (`Assigned`) | R (`Linked` + flag) | R (`Own`) |

### 3.4 Course Resources, Assignments, Submissions & Private Object Storage

| Resource / Action | Platform Admin | Principal | HOD | Teacher | Parent | Student |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Create / Publish / Archive `course_resources` | — | R (`Inst`) | R (`Dept`) | **C / R / U / D** (`Assigned`) | R (`Linked` + flag) | R (`Own` enrolled) |
| Download course resource `file_assets` (signed URL) | — | R (`Inst`) | R (`Dept`) | R (`Assigned`) | R (`Linked` + flag) | R (`Own` enrolled) |
| Create / Publish / Close `assignments` | — | R (`Inst`) | R (`Dept`) | **C / R / U / D** (`Assigned`) | R (`Linked` + flag) | R (`Own` enrolled) |
| Download assignment prompt `file_assets` (signed URL) | — | R (`Inst`) | R (`Dept`) | R (`Assigned`) | R (`Linked` + flag) | R (`Own` enrolled) |
| Submit / Update `assignment_submissions` & upload files | — | — | — | — | — | **C / U** (`Own` before cutoff) |
| Grade / Return submission for revision | — | R (`Inst`) | R (`Dept`) | **U / A** (`Assigned`) | — | — |
| View submission status, marks & teacher feedback | — | R (`Inst`) | R (`Dept`) | R (`Assigned`) | **R** (`Linked` + flag) | R (`Own`) |
| Download raw student submission files (signed URL) | — | R (`Inst`) | R (`Dept`) | R (`Assigned`) | **DENIED by default** *(only if `can_download_submission_files = true`)* | R (`Own`) |

### 3.5 Results, Component Marks, Multi-Level Approval & Publication

| Resource / Action | Platform Admin | Principal | HOD | Teacher | Parent | Student |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Manage `exam_cycles` | — | **C / R / U / A** (`Inst`) | R (`Inst`) | R (`Inst`) | R (active) | R (active) |
| Enter/update `student_component_marks` & draft `student_results` | — | R (`Inst`) | R (`Dept`) | **C / U** (`Assigned`, `DRAFT` / `REVISION_REQUESTED`) | — | — |
| Submit `result_batches` (`SUBMITTED`) | — | — | — | **A** (`Assigned`) | — | — |
| Level 1 Approval (`approving_department_id` = Class Dept) | — | **A** (`Inst` / escalated) | **A** (`Dept`, **if not submitter**) | — | — | — |
| Level 2 Optional Review (`subject_department_id` = Subject Dept) | — | **A** (`Inst` / escalated) | **A** (`Subject Dept`, **if not submitter**) | — | — | — |
| Controlled Publication (`PUBLISHED`) | — | **A** (`Inst`) | **A** (`Dept`, under institution policy) | — | — | — |
| Lock Batch (`LOCKED`) & Exceptional Overrides | — | **A** (`Inst`, audited) | — | — | — | — |
| Individual `is_withheld` hold/release | — | **A** (`Inst`, audited) | **A** (`Dept`, audited) | — | — | — |
| View `PUBLISHED` & non-withheld results / term summaries | — | R (`Inst`) | R (`Dept`) | R (`Assigned`) | R (`Linked` + flag) | R (`Own`) |

### 3.6 Notifications & Immutable Audit Logs

| Resource / Action | Platform Admin | Principal | HOD | Teacher | Parent | Student |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Manage own `notifications` & `user_devices` | R / U (`Own`) | R / U (`Own`) | R / U (`Own`) | R / U (`Own`) | R / U (`Own`) | R / U (`Own`) |
| Read `audit_logs` | R (Platform events) | **R** (`Inst` all) | **R** (`Dept` entities) | — | — | — |
| Update or Delete `audit_logs` | **NEVER** | **NEVER** | **NEVER** | **NEVER** | **NEVER** | **NEVER** |

---

## 4. Critical Resource-Level SQL Predicates

### 4.1 Student Offering Eligibility (Supports Core Divisions, Optional Batches & Optional Electives)
A `STUDENT` is enrolled in `subject_offerings` (`so`) **if and only if** one of the following holds for their `ACTIVE`/`PROMOTED` `student_enrollments` row (`se`):
```sql
(
  so.offering_scope = 'DIVISION'
  AND se.division_id = so.division_id
)
OR (
  so.offering_scope = 'DIVISION_BATCH'
  AND se.division_id = so.division_id
  AND se.division_batch_id = so.division_batch_id
)
OR (
  so.offering_scope = 'ELECTIVE'
  AND EXISTS (
    SELECT 1 FROM subject_enrollments sub_e
    WHERE sub_e.institution_id = so.institution_id
      AND sub_e.academic_term_id = so.academic_term_id
      AND sub_e.subject_offering_id = so.id
      AND sub_e.student_profile_id = se.student_profile_id
      AND sub_e.status = 'ACTIVE'
  )
)
```

### 4.2 Parent Visibility & Raw File Restriction
- Parent viewing child summary/attendance/results requires:
  `psl.verification_status = 'VERIFIED'` AND matching `psl.can_view_* = TRUE`.
- Parent downloading a student submission `FileAsset` via signed URL requires:
  `psl.verification_status = 'VERIFIED'` AND `psl.can_view_assignments = TRUE` AND `psl.can_download_submission_files = TRUE` AND institution settings permit parent file downloads.

### 4.3 Cross-Department HOD Approval & Escalation Predicate
- **Level 1 (Class Dept HOD):** Allowed when `d.id = rb.approving_department_id` AND `d.hod_staff_id = :staffId` AND `rb.submitted_by_staff_id <> :staffId` AND `rb.status = 'SUBMITTED'`.
- **Escalation:** If `d.hod_staff_id = rb.submitted_by_staff_id`, `escalated_to_principal` is set to `TRUE` on submission and only `PRINCIPAL` (or another authorized independent approver configured by policy) may approve Level 1.
- **Level 2 (Optional Subject Dept HOD):** When `rb.requires_subject_dept_review = TRUE` and status is `PENDING_SECONDARY_REVIEW`, Subject Dept HOD (`d.id = rb.subject_department_id`) approves if `rb.submitted_by_staff_id <> :staffId` (else escalates to `PRINCIPAL`).

### 4.4 Results Concealment
For `STUDENT` and `PARENT` roles, queries against `student_results`, `student_component_marks`, and `student_term_summaries` enforce:
`rb.status IN ('PUBLISHED', 'LOCKED') AND sr.is_withheld = FALSE` (and `sts.is_published = TRUE` for term summaries).
