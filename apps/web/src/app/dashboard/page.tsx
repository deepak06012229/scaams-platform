'use client';

import Link from 'next/link';
import { Layers } from 'lucide-react';
import {
  HodDashboard,
  ParentDashboard,
  PlatformAdminDashboard,
  PrincipalDashboard,
  StudentDashboard,
  TeacherDashboard,
} from '@/components/dashboard/role-dashboards';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { PHASE4_FEATURE_SLOTS } from '@/lib/phase4-status';

export default function DashboardPage() {
  const { user, activeRole } = useAuth();

  const roleTitles: Record<string, { title: string; desc: string }> = {
    STUDENT: {
      title: 'Student Academic Workspace',
      desc: 'Attendance summary, QR check-in, enrolled subjects, assignments, and published results.',
    },
    PARENT: {
      title: 'Parent Monitoring Portal',
      desc: 'Verified child attendance, coursework progress, and permitted examination records.',
    },
    TEACHER: {
      title: 'Faculty Teaching Console',
      desc: 'Assigned subject offerings, live lecture QR sessions, assignments, and mark drafts.',
    },
    HOD: {
      title: 'Department Head Operations',
      desc: 'Maker-checker approval inbox for department result batches and post-lock corrections.',
    },
    PRINCIPAL: {
      title: 'Principal Executive Governance',
      desc: 'Institution-wide departments, grading formula sign-off, result publication, and audit trails.',
    },
    PLATFORM_ADMIN: {
      title: 'Platform Multi-Tenant Control',
      desc: 'SaaS tenant provisioning, subscription plans, and service health telemetry.',
    },
  };

  const headerInfo =
    (activeRole && roleTitles[activeRole]) ?? {
      title: 'SCAAMS Workspace',
      desc: 'Select an active institutional role or membership to continue.',
    };

  return (
    <AppShell title={headerInfo.title} description={headerInfo.desc}>
      {user && activeRole === 'STUDENT' && <StudentDashboard user={user} />}
      {user && activeRole === 'PARENT' && <ParentDashboard />}
      {user && activeRole === 'TEACHER' && <TeacherDashboard />}
      {user && activeRole === 'HOD' && <HodDashboard />}
      {user && activeRole === 'PRINCIPAL' && <PrincipalDashboard />}
      {user && activeRole === 'PLATFORM_ADMIN' && <PlatformAdminDashboard />}
      {!activeRole && (
        <EmptyState
          title="No active institutional role assigned"
          description="Your account is authenticated but has no active role membership in this tenant yet."
          icon={<Layers className="h-5 w-5" />}
        />
      )}

      {/* Isolated Phase 4 rollout visibility banner */}
      {activeRole !== 'PLATFORM_ADMIN' && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-xs font-semibold text-[#0F172A]">
                Phase 4 module rollout tracker
              </h2>
              <p className="text-xs text-[#64748B]">
                Panels below connect automatically as Announcements, Activities, Notifications, Reports, Analytics, and Retention APIs are activated.
              </p>
            </div>
            <Link
              href="/dashboard/campus-life"
              className="text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              Inspect integration status
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PHASE4_FEATURE_SLOTS.map((slot) => (
              <div
                key={slot.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                <span className="truncate font-medium text-[#0F172A]">
                  {slot.label}
                </span>
                <StatusBadge
                  value={slot.ready ? 'LIVE' : 'PHASE 4 PENDING'}
                  tone={slot.ready ? 'teal' : 'neutral'}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
