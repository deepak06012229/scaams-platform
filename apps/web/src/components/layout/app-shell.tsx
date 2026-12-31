'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Megaphone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingRows } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth, type ActivePersonaRole } from '@/context/auth-context';
import { ScaamsApiError, scaamsApi } from '@/lib/api';

interface NavLinkItem {
  href: string;
  label: string;
  icon: ReactNode;
  roles?: ActivePersonaRole[];
}

const NAV_ITEMS: NavLinkItem[] = [
  {
    href: '/dashboard',
    label: 'Overview',
    icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: '/dashboard/attendance',
    label: 'Attendance & QR',
    icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
    roles: ['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'],
  },
  {
    href: '/dashboard/assignments',
    label: 'Assignments & Materials',
    icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
    roles: ['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'],
  },
  {
    href: '/dashboard/results',
    label: 'Exams & Results',
    icon: <Award className="h-4 w-4" aria-hidden="true" />,
    roles: ['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'],
  },
  {
    href: '/dashboard/structure',
    label: 'Campus Structure',
    icon: <Layers className="h-4 w-4" aria-hidden="true" />,
    roles: ['TEACHER', 'HOD', 'PRINCIPAL'],
  },
  {
    href: '/dashboard/campus-life',
    label: 'Announcements & Reports',
    icon: <Megaphone className="h-4 w-4" aria-hidden="true" />,
    roles: ['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'],
  },
  {
    href: '/dashboard/security',
    label: 'Security & Sessions',
    icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
  },
];

export function AppShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    activeRole,
    loading,
    switchInstitution,
    setActiveRole,
    logout,
  } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switchingTenant, setSwitchingTenant] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    scaamsApi
      .get<{ unreadCount: number }>('/api/v1/notifications/unread-count')
      .then((res) => {
        if (active) setUnreadCount(res.data.unreadCount ?? 0);
      })
      .catch(() => {
        // Non-blocking badge probe
      });
    return () => {
      active = false;
    };
  }, [user, pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] p-6 sm:p-10">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="h-14 rounded-xl border border-[#E2E8F0] bg-white animate-pulse" />
          <LoadingRows rows={5} />
        </div>
      </div>
    );
  }

  const availableRoles: ActivePersonaRole[] = [...user.roles];
  if (user.platformRoles.includes('PLATFORM_ADMIN')) {
    availableRoles.push('PLATFORM_ADMIN');
  }

  const activeMembership = user.memberships.find(
    (m) => m.institution.id === user.activeInstitutionId,
  );

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      !item.roles ||
      !activeRole ||
      item.roles.includes(activeRole),
  );

  async function handleInstitutionChange(nextInstitutionId: string) {
    if (!nextInstitutionId || nextInstitutionId === user?.activeInstitutionId) {
      return;
    }
    setSwitchError(null);
    setSwitchingTenant(true);
    try {
      await switchInstitution(nextInstitutionId);
      router.refresh();
    } catch (err) {
      setSwitchError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to switch institution workspace.',
      );
    } finally {
      setSwitchingTenant(false);
    }
  }

  async function handleSignOut() {
    await logout();
    router.replace('/login');
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#0F172A] text-[#F8FAFC]">
      <div>
        <div className="flex items-center justify-between border-b border-[#1E293B] px-5 py-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E3A8A] text-xs font-semibold text-white">
              SC
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">
                SCAAMS 2.0
              </div>
              <div className="text-[11px] text-slate-400">
                {activeMembership?.institution.code ?? 'PLATFORM'}
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Workspace sections" className="p-3 space-y-1">
          {visibleNav.map((item) => {
            const active =
              item.href === '/dashboard'
                ? pathname === '/dashboard'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#1E3A8A] text-white'
                    : 'text-slate-300 hover:bg-[#1E293B] hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#1E293B] p-4 space-y-3">
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-white">
              {user.firstName} {user.lastName}
            </span>
            <StatusBadge
              value={user.mfaEnabled ? 'MFA ON' : 'STANDARD'}
              tone={user.mfaEnabled ? 'teal' : 'neutral'}
            />
          </div>
          <p className="truncate text-[11px] text-slate-400">{user.email}</p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={handleSignOut}
          icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          className="w-full justify-start text-slate-300 hover:bg-[#1E293B] hover:text-white"
        >
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-[#0F172A]">
      {/* Desktop Rail */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#1E293B]">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            {navContent}
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC] lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[#0F172A]">
                  {title}
                </h1>
                {description && (
                  <p className="text-xs text-[#64748B] hidden sm:block">
                    {description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* Tenant / Institution Switcher */}
              {user.memberships.length > 0 && (
                <label className="flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs">
                  <Building2 className="h-3.5 w-3.5 text-[#1E3A8A] shrink-0" />
                  <span className="sr-only">Active institution</span>
                  <select
                    aria-label="Active institution"
                    disabled={switchingTenant}
                    value={user.activeInstitutionId ?? ''}
                    onChange={(e) => handleInstitutionChange(e.target.value)}
                    className="bg-transparent font-medium text-[#0F172A] focus:outline-none cursor-pointer"
                  >
                    {user.memberships.map((m) => (
                      <option key={m.institution.id} value={m.institution.id}>
                        {m.institution.name} ({m.institution.code})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Persona Role Switcher */}
              {availableRoles.length > 0 && (
                <label className="flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs">
                  <span className="text-[#64748B]">View:</span>
                  <select
                    aria-label="Active workspace role"
                    value={activeRole ?? ''}
                    onChange={(e) =>
                      setActiveRole(e.target.value as ActivePersonaRole)
                    }
                    className="bg-transparent font-semibold text-[#1E3A8A] focus:outline-none cursor-pointer"
                  >
                    {availableRoles.map((r) => (
                      <option key={r} value={r}>
                        {r.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <Link
                href="/dashboard/campus-life"
                title="Announcements & notifications"
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0D9488] px-1 text-[10px] font-semibold text-white tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          {user.mustChangePassword && (
            <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-[#92400E] sm:px-6 lg:px-8 flex items-center justify-between gap-3">
              <span>
                Your account requires an initial password change before continuing normal institutional work.
              </span>
              <Link
                href="/dashboard/security"
                className="font-semibold underline shrink-0"
              >
                Update password
              </Link>
            </div>
          )}

          {switchError && (
            <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-[#991B1B] sm:px-6 lg:px-8">
              {switchError}
            </div>
          )}
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
