'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckCheck,
  FileSpreadsheet,
  Megaphone,
  Shield,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { StatTile } from '@/components/ui/stat-tile';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { scaamsApi, ScaamsApiError } from '@/lib/api';

type TabKey =
  | 'announcements'
  | 'activities'
  | 'notifications'
  | 'reports'
  | 'governance';

export default function CampusOperationsPhase4Page() {
  const { user, activeRole } = useAuth();
  const isStaff =
    activeRole === 'TEACHER' ||
    activeRole === 'HOD' ||
    activeRole === 'PRINCIPAL';
  const isPrincipal = activeRole === 'PRINCIPAL';

  const [tab, setTab] = useState<TabKey>('announcements');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Announcements state
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  // Activities state
  const [activities, setActivities] = useState<any[]>([]);
  const [actTitle, setActTitle] = useState('');
  const [actVenue, setActVenue] = useState('');

  // Notifications state
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [preferences, setPreferences] = useState<any[]>([]);
  const [sseLive, setSseLive] = useState(false);

  // Reports state
  const [terms, setTerms] = useState<any[]>([]);
  const [selectedTermId, setSelectedTermId] = useState('');
  const [defaulters, setDefaulters] = useState<any[]>([]);
  const [exportJob, setExportJob] = useState<any>(null);

  // Analytics & Retention state
  const [overview, setOverview] = useState<any>(null);
  const [legalHolds, setLegalHolds] = useState<any[]>([]);
  const [dryCheck, setDryCheck] = useState<any>(null);
  const [holdTitle, setHoldTitle] = useState('');
  const [holdReason, setHoldReason] = useState('');

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [annRes, actRes, notifRes, unreadRes, prefRes, termRes] =
        await Promise.allSettled([
          scaamsApi.get<{ items: any[] }>('/api/v1/announcements/feed?limit=15'),
          scaamsApi.get<{ items: any[] }>('/api/v1/activities?limit=15'),
          scaamsApi.get<any>('/api/v1/notifications?limit=20'),
          scaamsApi.get<{ unreadCount: number }>(
            '/api/v1/notifications/unread-count',
          ),
          scaamsApi.get<any[]>('/api/v1/notification-preferences'),
          scaamsApi.get<{ items: any[] }>('/api/v1/academic-terms?limit=10'),
        ]);

      if (annRes.status === 'fulfilled') {
        setAnnouncements(annRes.value.data.items ?? []);
      }
      if (actRes.status === 'fulfilled') {
        setActivities(actRes.value.data.items ?? []);
      }
      if (notifRes.status === 'fulfilled') {
        const raw = notifRes.value.data;
        setNotifications(Array.isArray(raw) ? raw : raw?.items ?? []);
      }
      if (unreadRes.status === 'fulfilled') {
        setUnreadCount(unreadRes.value.data.unreadCount ?? 0);
      }
      if (prefRes.status === 'fulfilled') {
        setPreferences(
          Array.isArray(prefRes.value.data) ? prefRes.value.data : [],
        );
      }
      if (termRes.status === 'fulfilled') {
        const tItems = termRes.value.data.items ?? [];
        setTerms(tItems);
        if (tItems.length > 0 && !selectedTermId) {
          const curr = tItems.find((t: any) => t.isCurrent) ?? tItems[0];
          setSelectedTermId(curr.id);
        }
      }

      if (isPrincipal) {
        const [ovRes, holdsRes] = await Promise.allSettled([
          scaamsApi.get<any>('/api/v1/analytics/institution/overview'),
          scaamsApi.get<any[]>('/api/v1/retention/legal-holds'),
        ]);
        if (ovRes.status === 'fulfilled') setOverview(ovRes.value.data);
        if (holdsRes.status === 'fulfilled') {
          setLegalHolds(
            Array.isArray(holdsRes.value.data) ? holdsRes.value.data : [],
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Failed to load Phase 4 operations data.',
      );
    } finally {
      setLoading(false);
    }
  }, [isPrincipal, selectedTermId]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  // Real-time SSE listener for notifications badge when on Notifications tab
  useEffect(() => {
    if (typeof window === 'undefined' || tab !== 'notifications') {
      return;
    }
    const source = new EventSource('/api/v1/notifications/stream', {
      withCredentials: true,
    });
    source.onopen = () => setSseLive(true);
    source.onmessage = (evt) => {
      try {
        const payload = JSON.parse(evt.data) as { unreadCount?: number };
        if (typeof payload.unreadCount === 'number') {
          setUnreadCount(payload.unreadCount);
        }
      } catch {
        // Ignore keepalive frames
      }
    };
    source.onerror = () => setSseLive(false);
    return () => {
      source.close();
      setSseLive(false);
    };
  }, [tab]);

  // Load defaulters when Reports tab + term selected
  useEffect(() => {
    if (tab !== 'reports' || !isStaff || !selectedTermId) return;
    scaamsApi
      .get<{ items: any[] }>(
        `/api/v1/reports/attendance/defaulters?academicTermId=${selectedTermId}&thresholdPct=75`,
      )
      .then((res) => setDefaulters(res.data.items ?? []))
      .catch(() => setDefaulters([]));
  }, [tab, isStaff, selectedTermId]);

  async function publishAnnouncement(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const deptId = user?.headedDepartmentIds?.[0];
      const created = await scaamsApi.post<any>('/api/v1/announcements', {
        title: annTitle.trim(),
        summary: annTitle.trim(),
        body: annBody.trim(),
        category: 'GENERAL',
        priority: 'NORMAL',
        audienceScope: isPrincipal ? 'INSTITUTION' : 'DEPARTMENT',
        targets: isPrincipal
          ? []
          : deptId
            ? [{ departmentId: deptId }]
            : [],
      });
      await scaamsApi.post(`/api/v1/announcements/${created.data.id}/publish`, {});
      setAnnTitle('');
      setAnnBody('');
      setNotice('Announcement published and fan-out notifications queued.');
      await loadTab();
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to publish announcement.',
      );
    }
  }

  async function createAndOpenActivity(e: FormEvent) {
    e.preventDefault();
    if (!user?.staffProfileId) return;
    setError(null);
    setNotice(null);
    try {
      const start = new Date(Date.now() + 3 * 86400000).toISOString();
      const end = new Date(Date.now() + 3 * 86400000 + 7200000).toISOString();
      const created = await scaamsApi.post<any>('/api/v1/activities', {
        coordinatorStaffId: user.staffProfileId,
        departmentId: user.headedDepartmentIds?.[0] ?? undefined,
        title: actTitle.trim(),
        description: `${actTitle.trim()} hosted at ${actVenue.trim()}`,
        activityCategory: 'TECHNICAL',
        venue: actVenue.trim(),
        startAt: start,
        endAt: end,
        maxParticipants: 60,
      });
      await scaamsApi.post(`/api/v1/activities/${created.data.id}/status`, {
        status: 'REGISTRATION_OPEN',
      });
      setActTitle('');
      setActVenue('');
      setNotice('Activity created and registration opened.');
      await loadTab();
    } catch (err) {
      setError(
        err instanceof ScaamsApiError ? err.message : 'Unable to create activity.',
      );
    }
  }

  async function toggleActivityRegistration(act: any) {
    setError(null);
    setNotice(null);
    try {
      const detail = await scaamsApi.get<any>(`/api/v1/activities/${act.id}`);
      const hasActive =
        detail.data.myRegistration &&
        detail.data.myRegistration.status !== 'CANCELLED';
      if (hasActive) {
        await scaamsApi.del(`/api/v1/activities/${act.id}/register`);
        setNotice(`Cancelled registration for ${act.title}.`);
      } else {
        const res = await scaamsApi.post<any>(
          `/api/v1/activities/${act.id}/register`,
          {},
        );
        setNotice(`Registration recorded with status: ${res.data.status}.`);
      }
      await loadTab();
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Registration request failed.',
      );
    }
  }

  async function markAllNotificationsRead() {
    await scaamsApi.post('/api/v1/notifications/read-all', {});
    await loadTab();
  }

  async function queueExport(format: 'CSV' | 'PDF') {
    if (!selectedTermId) return;
    setError(null);
    try {
      const res = await scaamsApi.post<any>('/api/v1/reports/exports', {
        reportType: 'ATTENDANCE_DEFAULTERS',
        format,
        filters: { academicTermId: selectedTermId, thresholdPct: 75 },
      });
      setExportJob(res.data);
      setNotice(
        `Queued ${format} export job (${res.data.asyncJobId}). Refresh status after worker completes.`,
      );
    } catch (err) {
      setError(
        err instanceof ScaamsApiError ? err.message : 'Unable to enqueue export.',
      );
    }
  }

  async function pollExportJob() {
    if (!exportJob?.asyncJobId) return;
    const res = await scaamsApi.get<any>(
      `/api/v1/reports/exports/${exportJob.asyncJobId}`,
    );
    setExportJob({ ...res.data, asyncJobId: res.data.id });
    if (res.data.outputFileAssetId) {
      const dl = await scaamsApi.get<{ downloadUrl: string }>(
        `/api/v1/files/${res.data.outputFileAssetId}/download-url`,
      );
      if (dl.data.downloadUrl) {
        window.open(dl.data.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    }
  }

  async function placeLegalHold(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await scaamsApi.post('/api/v1/retention/legal-holds', {
        title: holdTitle.trim(),
        reason: holdReason.trim(),
        scopeType: 'INSTITUTION',
      });
      setHoldTitle('');
      setHoldReason('');
      setNotice('Institutional legal hold activated.');
      await loadTab();
    } catch (err) {
      setError(
        err instanceof ScaamsApiError ? err.message : 'Unable to place legal hold.',
      );
    }
  }

  async function runRetentionDryCheck() {
    const res = await scaamsApi.post<any>('/api/v1/retention/run-dry-check', {});
    setDryCheck(res.data);
  }

  const tabs: Array<{ key: TabKey; label: string; icon: any; show?: boolean }> = [
    { key: 'announcements', label: 'Announcements', icon: Megaphone },
    { key: 'activities', label: 'Activities', icon: CalendarDays },
    {
      key: 'notifications',
      label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`,
      icon: Bell,
    },
    { key: 'reports', label: 'Reports & Exports', icon: FileSpreadsheet, show: isStaff },
    {
      key: 'governance',
      label: 'Analytics & Retention',
      icon: isPrincipal ? Shield : BarChart3,
      show: isPrincipal,
    },
  ];

  return (
    <AppShell
      title="Campus Announcements, Activities, Notifications & Reports"
      description="Live Phase 4 engagement feeds, SSE notifications, defaulter exports, Redis analytics, and retention governance."
    >
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
        {tabs
          .filter((t) => t.show !== false)
          .map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1E3A8A] text-white'
                    : 'bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
      </div>

      {error && <ErrorAlert message={error} onRetry={loadTab} />}
      {notice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#15803D]">
          {notice}
        </p>
      )}

      {/* TAB 1: ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <div className={`grid gap-6 ${isStaff ? 'lg:grid-cols-[1.4fr_1fr]' : ''}`}>
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Personalized announcement feed
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'title',
                  header: 'Notice',
                  render: (a: any) => (
                    <div>
                      <div className="font-medium flex items-center gap-2">
                        <span>{a.title}</span>
                        {a.isPinned && <StatusBadge value="PINNED" tone="teal" />}
                      </div>
                      <p className="text-xs text-[#475569] line-clamp-2 mt-0.5">
                        {a.summary ?? a.body}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'scope',
                  header: 'Category',
                  render: (a: any) => <StatusBadge value={a.category} />,
                },
              ]}
              rows={announcements}
              rowKey={(a: any) => a.id}
              emptyTitle="No active announcements in your feed"
              emptyDescription="Targeted notices matching your institution, department, or classes will appear here."
            />
          </section>

          {isStaff && (
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Compose & publish notice
              </h2>
              <form onSubmit={publishAnnouncement} className="space-y-3">
                <TextInput
                  label="Headline"
                  placeholder="Mid-semester practical schedule"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  required
                />
                <TextInput
                  label="Message body"
                  placeholder="Full announcement details"
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  required
                />
                <Button type="submit" variant="primary" className="w-full">
                  Publish announcement
                </Button>
              </form>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: ACTIVITIES */}
      {tab === 'activities' && (
        <div className={`grid gap-6 ${isStaff ? 'lg:grid-cols-[1.4fr_1fr]' : ''}`}>
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Extracurricular events & workshops
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'title',
                  header: 'Event',
                  render: (act: any) => (
                    <div>
                      <div className="font-medium">{act.title}</div>
                      <div className="text-xs text-[#64748B]">
                        {act.venue} · {new Date(act.startAt).toLocaleDateString()}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (act: any) => <StatusBadge value={act.status} />,
                },
                {
                  key: 'act',
                  header: 'Registration',
                  align: 'right',
                  render: (act: any) =>
                    activeRole === 'STUDENT' &&
                    act.status === 'REGISTRATION_OPEN' ? (
                      <Button
                        size="sm"
                        variant="accent"
                        onClick={() => toggleActivityRegistration(act)}
                      >
                        Register / Toggle
                      </Button>
                    ) : null,
                },
              ]}
              rows={activities}
              rowKey={(a: any) => a.id}
            />
          </section>

          {isStaff && (
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Host campus activity
              </h2>
              <form onSubmit={createAndOpenActivity} className="space-y-3">
                <TextInput
                  label="Activity title"
                  placeholder="Cloud Systems Bootcamp"
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  required
                />
                <TextInput
                  label="Venue"
                  placeholder="Innovation Auditorium"
                  value={actVenue}
                  onChange={(e) => setActVenue(e.target.value)}
                  required
                />
                <Button type="submit" variant="primary" className="w-full">
                  Create & open registration
                </Button>
              </form>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: NOTIFICATIONS & SSE */}
      {tab === 'notifications' && (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Notifications inbox
                </h2>
                <StatusBadge
                  value={sseLive ? 'SSE LIVE' : 'SYNCED'}
                  tone={sseLive ? 'teal' : 'neutral'}
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={markAllNotificationsRead}
                icon={<CheckCheck className="h-3.5 w-3.5" />}
              >
                Mark all read
              </Button>
            </div>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'msg',
                  header: 'Notification',
                  render: (n: any) => (
                    <div>
                      <div className="font-medium">{n.title}</div>
                      <div className="text-xs text-[#64748B]">{n.body}</div>
                    </div>
                  ),
                },
                {
                  key: 'state',
                  header: 'State',
                  align: 'right',
                  render: (n: any) => (
                    <StatusBadge
                      value={n.readAt ? 'READ' : 'UNREAD'}
                      tone={n.readAt ? 'neutral' : 'teal'}
                    />
                  ),
                },
              ]}
              rows={notifications}
              rowKey={(n: any) => n.id}
            />
          </section>

          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Saved delivery preferences ({preferences.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              User channel opt-ins apply across outbox email and push workers.
            </p>
            {preferences.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                Default opt-in active for In-App & Email delivery.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {preferences.map((p: any) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-[#E2E8F0] p-2.5"
                  >
                    <span className="font-mono-code">{p.eventCategory}</span>
                    <span>
                      InApp: {p.inAppEnabled ? 'On' : 'Off'} · Email:{' '}
                      {p.emailEnabled ? 'On' : 'Off'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: REPORTS & MINIO EXPORTS */}
      {tab === 'reports' && isStaff && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-xs font-medium">
              <span>Academic term:</span>
              <select
                value={selectedTermId}
                onChange={(e) => setSelectedTermId(e.target.value)}
                className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs bg-white"
              >
                {terms.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.status})
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => queueExport('CSV')}>
                Export Defaulters CSV
              </Button>
              <Button size="sm" variant="primary" onClick={() => queueExport('PDF')}>
                Export Defaulters PDF
              </Button>
              {exportJob?.asyncJobId && (
                <Button size="sm" variant="accent" onClick={pollExportJob}>
                  Check / Download ({exportJob.status})
                </Button>
              )}
            </div>
          </div>

          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Attendance defaulters below 75%
            </h2>
            <DataTable
              columns={[
                {
                  key: 'stu',
                  header: 'Student',
                  render: (d: any) => (
                    <div>
                      <div className="font-medium">{d.studentName}</div>
                      <div className="font-mono-code text-xs text-[#64748B]">
                        {d.admissionNumber} · Div {d.divisionName}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'att',
                  header: 'Attended / Held',
                  align: 'right',
                  render: (d: any) => `${d.attended} / ${d.conducted}`,
                },
                {
                  key: 'pct',
                  header: 'Percentage',
                  align: 'right',
                  render: (d: any) => (
                    <StatusBadge value={`${d.percentage}%`} tone="danger" />
                  ),
                },
              ]}
              rows={defaulters}
              rowKey={(d: any) => d.studentProfileId}
              emptyTitle="No defaulters below 75%"
              emptyDescription="Students with cumulative locked attendance below 75% will appear here."
            />
          </section>
        </div>
      )}

      {/* TAB 5: ANALYTICS & RETENTION */}
      {tab === 'governance' && isPrincipal && (
        <div className="space-y-6">
          {overview && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Institution attendance"
                value={`${overview.avgAttendancePct}%`}
                detail={overview.cached ? 'Served from Redis cache' : 'Live SQL rollup'}
                accent="teal"
              />
              <StatTile label="Active students" value={overview.totalStudents} accent="primary" />
              <StatTile label="Active staff" value={overview.totalStaff} />
              <StatTile label="Published result batches" value={`${overview.publishedBatchesPct}%`} />
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Legal holds ({legalHolds.filter((h) => h.isActive).length} active)
                </h2>
                <Button size="sm" variant="secondary" onClick={runRetentionDryCheck}>
                  Run retention dry-check
                </Button>
              </div>
              {dryCheck && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs space-y-1">
                  <div className="font-medium">
                    Institution hold blocking archival:{' '}
                    {dryCheck.blockedByInstitutionHold ? 'YES' : 'NO'}
                  </div>
                  <div className="text-[#64748B]">
                    Evaluated {dryCheck.summaryByCategory?.length ?? 0} active policy category rule(s).
                  </div>
                </div>
              )}
              <DataTable
                columns={[
                  {
                    key: 'hold',
                    header: 'Hold',
                    render: (h: any) => (
                      <div>
                        <div className="font-medium">{h.title}</div>
                        <div className="text-xs text-[#64748B]">{h.scopeType}</div>
                      </div>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (h: any) => (
                      <StatusBadge
                        value={h.isActive ? 'ACTIVE HOLD' : 'RELEASED'}
                        tone={h.isActive ? 'warning' : 'neutral'}
                      />
                    ),
                  },
                ]}
                rows={legalHolds}
                rowKey={(h: any) => h.id}
              />
            </section>

            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Place institutional preservation legal hold
              </h2>
              <form onSubmit={placeLegalHold} className="space-y-3">
                <TextInput
                  label="Hold title"
                  placeholder="University Audit Preservation Hold"
                  value={holdTitle}
                  onChange={(e) => setHoldTitle(e.target.value)}
                  required
                />
                <TextInput
                  label="Compliance / statutory reason"
                  placeholder="Required for examination records preservation"
                  value={holdReason}
                  onChange={(e) => setHoldReason(e.target.value)}
                  required
                />
                <Button type="submit" variant="primary" className="w-full">
                  Activate institutional legal hold
                </Button>
              </form>
            </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
