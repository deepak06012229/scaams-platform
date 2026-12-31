import { Module } from '@nestjs/common';
import { AppConfigModule } from './common/config/app-config.module';
import { GuardsModule } from './common/guards/guards.module';
import { AppLoggerModule } from './common/logging/app-logger.module';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { HealthModule } from './infrastructure/health/health.module';
import { MailModule } from './infrastructure/mail/mail.module';
import { OutboxModule } from './infrastructure/outbox/outbox.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { AcademicTermsModule } from './modules/academic/academic-terms/academic-terms.module';
import { ExaminationsModule } from './modules/assessment/examinations/examinations.module';
import { GradingModule } from './modules/assessment/grading/grading.module';
import { ResultsModule } from './modules/assessment/results/results.module';
import { AnnouncementsModule } from './modules/campus-life/announcements/announcements.module';
import { ActivitiesModule } from './modules/campus-life/activities/activities.module';
import { NotificationsModule } from './modules/campus-life/notifications/notifications.module';
import { ReportsModule } from './modules/campus-life/reports/reports.module';
import { AnalyticsModule } from './modules/governance/analytics/analytics.module';
import { RetentionModule } from './modules/governance/retention/retention.module';
import { AcademicYearsModule } from './modules/academic/academic-years/academic-years.module';
import { ClassesModule } from './modules/academic/classes/classes.module';
import { CurriculumModule } from './modules/academic/curriculum/curriculum.module';
import { DepartmentsModule } from './modules/academic/departments/departments.module';
import { DivisionsModule } from './modules/academic/divisions/divisions.module';
import { SubjectsModule } from './modules/academic/subjects/subjects.module';
import { TimetableModule } from './modules/academic/timetable/timetable.module';
import { AssignmentsModule } from './modules/classroom/assignments/assignments.module';
import { AttendanceModule } from './modules/classroom/attendance/attendance.module';
import { FilesModule } from './modules/content/files/files.module';
import { ResourcesModule } from './modules/content/resources/resources.module';
import { BulkImportsModule } from './modules/people/bulk-imports/bulk-imports.module';
import { EnrollmentsModule } from './modules/people/enrollments/enrollments.module';
import { ParentsModule } from './modules/people/parents/parents.module';
import { StaffModule } from './modules/people/staff/staff.module';
import { StudentsModule } from './modules/people/students/students.module';
import { AuditLogsModule } from './modules/governance/audit-logs/audit-logs.module';
import { InstitutionsModule } from './modules/governance/institutions/institutions.module';
import { PlatformAdminModule } from './modules/governance/platform-admin/platform-admin.module';
import { AuthModule } from './modules/identity/auth/auth.module';
import { MembershipsModule } from './modules/identity/memberships/memberships.module';
import { RolesPermissionsModule } from './modules/identity/roles-permissions/roles-permissions.module';
import { UsersModule } from './modules/identity/users/users.module';

@Module({
  imports: [
    AppConfigModule,
    AppLoggerModule,
    PrismaModule,
    RedisModule,
    QueueModule,
    OutboxModule,
    StorageModule,
    MailModule,
    HealthModule,
    AuditLogsModule,
    RolesPermissionsModule,
    GuardsModule,
    AuthModule,
    UsersModule,
    PlatformAdminModule,
    InstitutionsModule,
    MembershipsModule,
    DepartmentsModule,
    AcademicYearsModule,
    AcademicTermsModule,
    ClassesModule,
    DivisionsModule,
    SubjectsModule,
    CurriculumModule,
    TimetableModule,
    BulkImportsModule,
    StudentsModule,
    StaffModule,
    EnrollmentsModule,
    ParentsModule,
    FilesModule,
    AttendanceModule,
    AssignmentsModule,
    ResourcesModule,
    ExaminationsModule,
    GradingModule,
    ResultsModule,
    AnnouncementsModule,
    ActivitiesModule,
    NotificationsModule,
    ReportsModule,
    AnalyticsModule,
    RetentionModule,
  ],
})
export class AppModule {}
