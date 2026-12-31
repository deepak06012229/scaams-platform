'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  QrCode,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { CurrentUserMePayload } from '@scaams/shared-types';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { TextInput } from '@/components/ui/input';
import {
  EmptyState,
  ErrorAlert,
  LoadingRows,
} from '@/components/ui/state-panel';
import { StatTile } from '@/components/ui/stat-tile';
import { StatusBadge } from '@/components/ui/status-badge';
import { buildQueryString, scaamsApi, ScaamsApiError } from '@/lib/api';

// =========================================================
// 1. STUDENT DASHBOARD
// =========================================================
export function StudentDashboard({ user }: { user: CurrentUserMePayload }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<any>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [termSummaries, setTermSummaries] = useState<any[]>([]);
  const [schedule, setSchedule] = useState<any[]>([]);

  const [qrToken, setQrToken] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [attRes, asgRes, resRes, termRes, ttRes] = await Promise.allSettled([
        user.studentProfileId
          ? scaamsApi.get<any>(
              `/api/v1/attendance/students/${user.studentProfileId}/summary`,
            )
          : Promise.resolve(null),
        scaamsApi.get<{ items: any[] }>('/api/v1/assignments?limit=5'),
        user.studentProfileId
          ? scaamsApi.get<{ items: any[] }>(
              `/api/v1/results/students/${user.studentProfileId}`,
            )
          : Promise.resolve(null),
        scaamsApi.get<{ items: any[] }>('/api/v1/results/term-summaries?limit=5'),
        scaamsApi.get<{ slots?: any[]; schedule?: any[] }>(
          '/api/v1/timetable/my-schedule',
        ),
      ]);

      if (attRes.status === 'fulfilled' && attRes.value) {
        setAttendance(attRes.value.data);
      }
      if (asgRes.status === 'fulfilled') {
        setAssignments(asgRes.value.data.items ?? []);
      }
      if (resRes.status === 'fulfilled' && resRes.value) {
        setResults(resRes.value.data.items ?? []);
      }
      if (termRes.status === 'fulfilled') {
        setTermSummaries(termRes.value.data.items ?? []);
      }
      if (ttRes.status === 'fulfilled') {
        const d = ttRes.value.data;
        setSchedule(d.schedule ?? d.slots ?? []);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load student workspace.',
      );
    } finally {
      setLoading(false);
    }
  }, [user.studentProfileId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleQrScan(e: FormEvent) {
    e.preventDefault();
    setScanError(null);
    setScanResult(null);
    if (!qrToken.trim()) return;
    setScanning(true);
    try {
      const res = await scaamsApi.post<any>('/api/v1/attendance/scan', {
        qrToken: qrToken.trim(),
        deviceIdentifier: `web-browser-${user.id.slice(0, 8)}`,
      });
      setScanResult(
        `Attendance marked (${res.data.record?.status ?? 'PRESENT'})`,
      );
      setQrToken('');
      await load();
    } catch (err) {
      setScanError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to validate QR token.',
      );
    } finally {
      setScanning(false);
    }
  }

  if (loading) return <LoadingRows rows={5} />;
  if (error) return <ErrorAlert message={error} onRetry={load} />;

  const latestSummary = termSummaries[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Cumulative attendance"
          value={
            attendance ? `${attendance.overallPercentage}%` : '—'
          }
          detail={
            attendance
              ? `${attendance.overallAttended} / ${attendance.overallConducted} locked lectures`
              : 'Student profile pending'
          }
          accent={attendance?.isOverallBelowThreshold ? 'danger' : 'teal'}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <StatTile
          label="Active assignments"
          value={assignments.length}
          detail="Visible in enrolled subjects"
          accent="primary"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <StatTile
          label="Published subject results"
          value={results.length}
          detail="Includes withheld status masking"
          icon={<FileCheck2 className="h-4 w-4" />}
        />
        <StatTile
          label="Latest SGPA"
          value={latestSummary?.sgpa ?? 'Pending'}
          detail={
            latestSummary
              ? `${latestSummary.totalCreditsEarned} credits earned`
              : 'Published after Principal validation'
          }
          accent="primary"
          icon={<Award className="h-4 w-4" />}
        />
      </div>

      {/* Live QR Check-In & Attendance Matrix */}
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Subject-wise attendance ledger
              </h2>
              <p className="text-xs text-[#64748B]">
                Threshold target: {attendance?.thresholdPercentage ?? 75}%
              </p>
            </div>
            <Link href="/dashboard/attendance">
              <Button variant="secondary" size="sm">
                Full view
              </Button>
            </Link>
          </div>
          <DataTable
            columns={[
              {
                key: 'subject',
                header: 'Subject',
                render: (row: any) => (
                  <div>
                    <div className="font-medium">{row.subjectName}</div>
                    <div className="font-mono-code text-xs text-[#64748B]">
                      {row.subjectCode}
                    </div>
                  </div>
                ),
              },
              {
                key: 'ratio',
                header: 'Attended / Held',
                align: 'right',
                render: (row: any) => `${row.attended} / ${row.conducted}`,
              },
              {
                key: 'pct',
                header: 'Percentage',
                align: 'right',
                render: (row: any) => (
                  <StatusBadge
                    value={`${row.percentage}%`}
                    tone={row.isBelowThreshold ? 'danger' : 'success'}
                  />
                ),
              },
            ]}
            rows={attendance?.subjects ?? []}
            rowKey={(r: any) => r.subjectOfferingId}
            emptyTitle="No locked lecture sessions yet"
            emptyDescription="Subject attendance rows appear once faculty lock completed lectures."
          />
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#0D9488]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Quick lecture check-in
            </h2>
          </div>
          <p className="text-xs text-[#475569]">
            Paste or enter the rotating session QR payload issued by your instructor during an active lecture.
          </p>
          <form onSubmit={handleQrScan} className="space-y-3">
            {scanError && <ErrorAlert message={scanError} />}
            {scanResult && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-[#15803D] flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{scanResult}</span>
              </div>
            )}
            <TextInput
              label="Session QR payload"
              placeholder="Paste QR token string"
              value={qrToken}
              onChange={(e) => setQrToken(e.target.value)}
              monospace
              required
            />
            <Button
              type="submit"
              variant="accent"
              size="md"
              loading={scanning}
              className="w-full"
            >
              Submit attendance scan
            </Button>
          </form>

          <div className="border-t border-[#E2E8F0] pt-3">
            <h3 className="text-xs font-semibold text-[#0F172A] mb-2">
              Weekly schedule slots ({schedule.length})
            </h3>
            {schedule.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No active timetable slots assigned for current term.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs text-[#475569]">
                {schedule.slice(0, 4).map((s: any, idx: number) => (
                  <li
                    key={s.id ?? idx}
                    className="flex items-center justify-between border-b border-[#F1F5F9] pb-1"
                  >
                    <span className="truncate font-medium text-[#0F172A]">
                      {s.subjectOffering?.subject?.code ?? s.subjectCode ?? 'Lecture'}
                    </span>
                    <span className="font-mono-code text-[#64748B]">
                      D{s.dayOfWeek} {s.startTime}–{s.endTime}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

// =========================================================
// 2. PARENT DASHBOARD
// =========================================================
export function ParentDashboard() {
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<any>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [childLoading, setChildLoading] = useState(false);

  const loadChildren = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await scaamsApi.get<any[]>('/api/v1/parents/children');
      const list = Array.isArray(res.data) ? res.data : [];
      setChildren(list);
      if (list.length > 0 && !selectedChildId) {
        setSelectedChildId(list[0].studentProfile.id);
      }
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to load linked student records.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedChildId]);

  useEffect(() => {
    void loadChildren();
  }, [loadChildren]);

  const activeChild = children.find(
    (c) => c.studentProfile.id === selectedChildId,
  );

  useEffect(() => {
    if (!activeChild) return;
    const studentId = activeChild.studentProfile.id;
    const perms = activeChild.permissions;
    let cancelled = false;

    async function loadChildData() {
      setChildLoading(true);
      setAttendance(null);
      setAssignments([]);
      setResults([]);
      try {
        const [att, asg, res] = await Promise.allSettled([
          perms.canViewAttendance
            ? scaamsApi.get<any>(
                `/api/v1/attendance/students/${studentId}/summary`,
              )
            : Promise.resolve(null),
          perms.canViewAssignments
            ? scaamsApi.get<{ items: any[] }>(
                `/api/v1/assignments?studentProfileId=${studentId}&limit=6`,
              )
            : Promise.resolve(null),
          perms.canViewResults
            ? scaamsApi.get<{ items: any[] }>(
                `/api/v1/results/students/${studentId}`,
              )
            : Promise.resolve(null),
        ]);
        if (cancelled) return;
        if (att.status === 'fulfilled' && att.value) setAttendance(att.value.data);
        if (asg.status === 'fulfilled' && asg.value)
          setAssignments(asg.value.data.items ?? []);
        if (res.status === 'fulfilled' && res.value)
          setResults(res.value.data.items ?? []);
      } finally {
        if (!cancelled) setChildLoading(false);
      }
    }

    void loadChildData();
    return () => {
      cancelled = true;
    };
  }, [activeChild]);

  if (loading) return <LoadingRows rows={4} />;
  if (error) return <ErrorAlert message={error} onRetry={loadChildren} />;

  if (children.length === 0) {
    return (
      <EmptyState
        title="No verified student links yet"
        description="Your parent account does not have an approved parent-student link in this institution. Contact your department coordinator or Principal."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Child selector bar */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Users className="h-5 w-5 text-[#1E3A8A]" />
          <div>
            <div className="text-xs text-[#64748B]">Monitoring verified student</div>
            <select
              aria-label="Select child"
              value={selectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="mt-0.5 text-sm font-semibold text-[#0F172A] bg-transparent focus:outline-none cursor-pointer"
            >
              {children.map((c) => {
                const u = c.studentProfile.membership?.user;
                return (
                  <option key={c.linkId} value={c.studentProfile.id}>
                    {u ? `${u.firstName} ${u.lastName}` : c.studentProfile.admissionNumber}{' '}
                    ({c.studentProfile.admissionNumber})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {activeChild && (
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              value={activeChild.permissions.canViewAttendance ? 'ATTENDANCE ALLOWED' : 'ATTENDANCE RESTRICTED'}
              tone={activeChild.permissions.canViewAttendance ? 'teal' : 'warning'}
            />
            <StatusBadge
              value={activeChild.permissions.canViewResults ? 'RESULTS ALLOWED' : 'RESULTS RESTRICTED'}
              tone={activeChild.permissions.canViewResults ? 'teal' : 'warning'}
            />
            <StatusBadge
              value={activeChild.permissions.canViewAssignments ? 'ASSIGNMENTS ALLOWED' : 'ASSIGNMENTS RESTRICTED'}
              tone={activeChild.permissions.canViewAssignments ? 'teal' : 'warning'}
            />
          </div>
        )}
      </div>

      {childLoading ? (
        <LoadingRows rows={4} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile
              label="Overall attendance"
              value={
                activeChild?.permissions.canViewAttendance
                  ? attendance
                    ? `${attendance.overallPercentage}%`
                    : '—'
                  : 'Restricted'
              }
              detail={
                activeChild?.permissions.canViewAttendance && attendance
                  ? `${attendance.overallAttended} / ${attendance.overallConducted} lectures`
                  : 'Controlled by institutional parent permissions'
              }
              accent={attendance?.isOverallBelowThreshold ? 'danger' : 'teal'}
            />
            <StatTile
              label="Assignments tracked"
              value={
                activeChild?.permissions.canViewAssignments
                  ? assignments.length
                  : 'Restricted'
              }
              detail={
                activeChild?.permissions.canDownloadSubmissionFiles
                  ? 'Submission attachments permitted'
                  : 'Attachment downloads masked'
              }
              accent="primary"
            />
            <StatTile
              label="Published results"
              value={
                activeChild?.permissions.canViewResults
                  ? results.length
                  : 'Restricted'
              }
              detail="Withheld marks remain hidden automatically"
            />
          </div>

          {activeChild?.permissions.canViewResults && (
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Published subject results
              </h2>
              <DataTable
                columns={[
                  {
                    key: 'subject',
                    header: 'Subject',
                    render: (r: any) => (
                      <div>
                        <div className="font-medium">
                          {r.resultBatch?.subjectOffering?.subject?.name ?? 'Subject'}
                        </div>
                        <div className="font-mono-code text-xs text-[#64748B]">
                          {r.resultBatch?.examCycle?.name ?? 'Exam'}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'marks',
                    header: 'Marks',
                    align: 'right',
                    render: (r: any) =>
                      r.isWithheld
                        ? 'Masked'
                        : r.totalMarksObtained !== null
                          ? `${r.totalMarksObtained} / ${r.totalMaxMarks}`
                          : r.isAbsent
                            ? 'AB'
                            : '—',
                  },
                  {
                    key: 'grade',
                    header: 'Grade',
                    render: (r: any) => (r.isWithheld ? 'Withheld' : r.grade ?? '—'),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (r: any) => <StatusBadge value={r.resultStatus} />,
                  },
                ]}
                rows={results}
                rowKey={(r: any) => r.id}
                emptyTitle="No published subject results yet"
                emptyDescription="Results appear only after official department approval and Principal publication."
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

// =========================================================
// 3. TEACHER DASHBOARD
// =========================================================
export function TeacherDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offerings, setOfferings] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [activeQr, setActiveQr] = useState<{
    sessionId: string;
    qrToken: string;
    sequenceNo: number;
    expiresAt: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [offRes, sessRes, asgRes, batchRes] = await Promise.all([
        scaamsApi.get<{ items: any[] }>('/api/v1/subject-offerings?limit=20'),
        scaamsApi.get<{ items: any[] }>('/api/v1/attendance/sessions?limit=10'),
        scaamsApi.get<{ items: any[] }>('/api/v1/assignments?limit=8'),
        scaamsApi.get<{ items: any[] }>('/api/v1/results/batches?limit=8'),
      ]);
      setOfferings(offRes.data.items ?? []);
      setSessions(sessRes.data.items ?? []);
      setAssignments(asgRes.data.items ?? []);
      setBatches(batchRes.data.items ?? []);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Failed to load teaching workspace.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function startSession(sessionId: string) {
    setActionError(null);
    try {
      const res = await scaamsApi.post<any>(
        `/api/v1/attendance/sessions/${sessionId}/start`,
        { qrRotationSeconds: 20 },
      );
      if (res.data.qrToken) {
        setActiveQr({
          sessionId,
          qrToken: res.data.qrToken,
          sequenceNo: res.data.sequenceNo,
          expiresAt: res.data.expiresAt,
        });
      }
      await load();
    } catch (err) {
      setActionError(
        err instanceof ScaamsApiError ? err.message : 'Unable to start session.',
      );
    }
  }

  if (loading) return <LoadingRows rows={5} />;
  if (error) return <ErrorAlert message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Assigned offerings"
          value={offerings.length}
          detail="Active teaching scope"
          accent="primary"
        />
        <StatTile
          label="Recent lecture sessions"
          value={sessions.length}
          detail={`${sessions.filter((s) => s.status === 'ACTIVE').length} active now`}
          accent="teal"
        />
        <StatTile
          label="Course assignments"
          value={assignments.length}
          detail="Draft & published tasks"
        />
        <StatTile
          label="Result batches"
          value={batches.length}
          detail={`${batches.filter((b) => b.status === 'DRAFT' || b.status === 'REVISION_REQUESTED').length} editable`}
        />
      </div>

      {actionError && <ErrorAlert message={actionError} />}

      {activeQr && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/90 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F766E]">
              <QrCode className="h-4 w-4" />
              <span>Active QR challenge (sequence #{activeQr.sequenceNo})</span>
            </div>
            <p className="font-mono-code text-xs break-all text-[#0F172A] bg-white rounded-md border border-teal-200 px-3 py-2">
              {activeQr.qrToken}
            </p>
            <p className="text-xs text-[#0F766E]">
              Expires at {new Date(activeQr.expiresAt).toLocaleTimeString()}
            </p>
          </div>
          <Link href="/dashboard/attendance">
            <Button variant="accent" size="sm">
              Open QR console
            </Button>
          </Link>
        </div>
      )}

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Scheduled & recent lecture sessions
          </h2>
          <Link href="/dashboard/attendance">
            <Button variant="secondary" size="sm">
              Manage all sessions
            </Button>
          </Link>
        </div>
        <DataTable
          columns={[
            {
              key: 'subject',
              header: 'Offering',
              render: (s: any) => (
                <div>
                  <div className="font-medium">
                    {s.subjectOffering?.subject?.name ?? 'Lecture'}
                  </div>
                  <div className="font-mono-code text-xs text-[#64748B]">
                    {s.roomNumber ?? 'Room TBD'}
                  </div>
                </div>
              ),
            },
            {
              key: 'date',
              header: 'Schedule',
              render: (s: any) =>
                s.scheduledStartAt
                  ? new Date(s.scheduledStartAt).toLocaleString()
                  : s.sessionDate,
            },
            {
              key: 'status',
              header: 'Status',
              render: (s: any) => <StatusBadge value={s.status} />,
            },
            {
              key: 'action',
              header: 'Action',
              align: 'right',
              render: (s: any) =>
                s.status === 'SCHEDULED' ? (
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() => startSession(s.id)}
                  >
                    Start & issue QR
                  </Button>
                ) : (
                  <Link href="/dashboard/attendance">
                    <Button size="sm" variant="ghost">
                      Inspect
                    </Button>
                  </Link>
                ),
            },
          ]}
          rows={sessions}
          rowKey={(s: any) => s.id}
          emptyTitle="No lecture sessions yet"
          emptyDescription="Schedule an ad-hoc session or materialize timetable slots under Attendance & QR."
        />
      </section>
    </div>
  );
}

// =========================================================
// 4. HOD DASHBOARD
// =========================================================
export function HodDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [submittedBatches, setSubmittedBatches] = useState<any[]>([]);
  const [pendingAttCorr, setPendingAttCorr] = useState<any[]>([]);
  const [pendingResCorr, setPendingResCorr] = useState<any[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [deptRes, batchRes, attCorrRes, resCorrRes] = await Promise.all([
        scaamsApi.get<{ items: any[] }>('/api/v1/departments?limit=50'),
        scaamsApi.get<{ items: any[] }>('/api/v1/results/batches?limit=25'),
        scaamsApi.get<{ items: any[] }>(
          '/api/v1/attendance/corrections?status=PENDING&limit=15',
        ),
        scaamsApi.get<{ items: any[] }>(
          '/api/v1/results/corrections?status=PENDING&limit=15',
        ),
      ]);
      setDepartments(deptRes.data.items ?? []);
      setSubmittedBatches(batchRes.data.items ?? []);
      setPendingAttCorr(attCorrRes.data.items ?? []);
      setPendingResCorr(resCorrRes.data.items ?? []);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to load department approval queues.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function approveBatch(batch: any) {
    setActionError(null);
    setBusyId(batch.id);
    try {
      const endpoint =
        batch.status === 'PENDING_SECONDARY_REVIEW'
          ? `/api/v1/results/batches/${batch.id}/review-l2`
          : `/api/v1/results/batches/${batch.id}/review-l1`;
      await scaamsApi.post(endpoint, {
        decision: 'APPROVE',
        remarks: 'Department review approved',
      });
      await load();
    } catch (err) {
      setActionError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Batch approval blocked by policy or conflict-of-interest rule.',
      );
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingRows rows={5} />;
  if (error) return <ErrorAlert message={error} onRetry={load} />;

  const actionableBatches = submittedBatches.filter(
    (b) =>
      b.status === 'SUBMITTED' || b.status === 'PENDING_SECONDARY_REVIEW',
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Departments tracked"
          value={departments.length}
          detail="Institutional hierarchy"
          accent="primary"
        />
        <StatTile
          label="Batches awaiting review"
          value={actionableBatches.length}
          detail="L1 / L2 maker-checker inbox"
          accent={actionableBatches.length > 0 ? 'warning' : 'teal'}
        />
        <StatTile
          label="Attendance corrections"
          value={pendingAttCorr.length}
          detail="Post-lock requests"
          icon={<Clock className="h-4 w-4" />}
        />
        <StatTile
          label="Result corrections"
          value={pendingResCorr.length}
          detail="Revaluation & mark fixes"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </div>

      {actionError && <ErrorAlert message={actionError} />}

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Pending department result approvals
            </h2>
            <p className="text-xs text-[#64748B]">
              Self-submitted batches escalate automatically to Principal and cannot be approved by the submitter.
            </p>
          </div>
          <Link href="/dashboard/results">
            <Button variant="secondary" size="sm">
              Open results ledger
            </Button>
          </Link>
        </div>

        <DataTable
          columns={[
            {
              key: 'subject',
              header: 'Subject / Exam',
              render: (b: any) => (
                <div>
                  <div className="font-medium">
                    {b.subjectOffering?.subject?.name ?? 'Subject'} (v{b.version})
                  </div>
                  <div className="font-mono-code text-xs text-[#64748B]">
                    {b.examCycle?.name ?? b.examCycleId}
                  </div>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Stage',
              render: (b: any) => (
                <div className="flex items-center gap-2">
                  <StatusBadge value={b.status} />
                  {b.escalatedToPrincipal && (
                    <StatusBadge value="ESCALATED" tone="warning" />
                  )}
                </div>
              ),
            },
            {
              key: 'action',
              header: 'Review',
              align: 'right',
              render: (b: any) => (
                <Button
                  size="sm"
                  variant="primary"
                  loading={busyId === b.id}
                  onClick={() => approveBatch(b)}
                  disabled={b.escalatedToPrincipal}
                >
                  {b.escalatedToPrincipal ? 'Principal only' : 'Approve'}
                </Button>
              ),
            },
          ]}
          rows={actionableBatches}
          rowKey={(b: any) => b.id}
          emptyTitle="All department result batches reviewed"
          emptyDescription="New faculty result submissions will queue here for L1/L2 approval."
        />
      </section>
    </div>
  );
}

// =========================================================
// 5. PRINCIPAL DASHBOARD
// =========================================================
export function PrincipalDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [institution, setInstitution] = useState<any>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [schemes, setSchemes] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [instRes, deptRes, schemeRes, batchRes, auditRes, anRes] =
        await Promise.all([
          scaamsApi.get<any>('/api/v1/institution'),
          scaamsApi.get<{ items: any[] }>('/api/v1/departments?limit=50'),
          scaamsApi.get<{ items: any[] }>('/api/v1/grading-schemes?limit=20'),
          scaamsApi.get<{ items: any[] }>('/api/v1/results/batches?limit=25'),
          scaamsApi.get<{ items: any[] }>('/api/v1/audit-logs?limit=8'),
          scaamsApi
            .get<any>('/api/v1/analytics/institution/overview')
            .catch(() => null),
        ]);
      setInstitution(instRes.data);
      setDepartments(deptRes.data.items ?? []);
      setSchemes(schemeRes.data.items ?? []);
      setBatches(batchRes.data.items ?? []);
      setAuditLogs(auditRes.data.items ?? []);
      if (anRes) setAnalytics(anRes.data);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to load executive institution dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function validateScheme(schemeId: string) {
    setActionError(null);
    setBusyId(schemeId);
    try {
      await scaamsApi.post(`/api/v1/grading-schemes/${schemeId}/validate-formula`, {
        notes: 'Signed off via Principal Dashboard',
      });
      await load();
    } catch (err) {
      setActionError(
        err instanceof ScaamsApiError ? err.message : 'Unable to validate formula.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function publishBatch(batchId: string) {
    setActionError(null);
    setBusyId(batchId);
    try {
      await scaamsApi.post(`/api/v1/results/batches/${batchId}/publish`, {});
      await load();
    } catch (err) {
      setActionError(
        err instanceof ScaamsApiError ? err.message : 'Unable to publish batch.',
      );
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingRows rows={5} />;
  if (error) return <ErrorAlert message={error} onRetry={load} />;

  const unvalidatedSchemes = schemes.filter(
    (s) => s.isActive && !s.isFormulaValidated,
  );
  const readyToPublish = batches.filter((b) => b.status === 'APPROVED');

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#1E3A8A]" />
            <span className="text-base font-semibold text-[#0F172A]">
              {institution?.name ?? 'Institution Overview'}
            </span>
            <StatusBadge value={institution?.status ?? 'ACTIVE'} />
          </div>
          <p className="text-xs text-[#64748B]">
            Subdomain: <span className="font-mono-code">{institution?.subdomain}</span> | Timezone: {institution?.timezone ?? 'Asia/Kolkata'}
          </p>
        </div>
        <Link href="/dashboard/structure">
          <Button variant="secondary" size="sm">
            Academic governance
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Students / Staff"
          value={`${analytics?.totalStudents ?? 0} / ${analytics?.totalStaff ?? 0}`}
          detail={`${departments.length} active departments`}
          accent="primary"
        />
        <StatTile
          label="Campus attendance rate"
          value={analytics ? `${analytics.avgAttendancePct}%` : '—'}
          detail={`${analytics?.defaulterCount ?? 0} defaulters (<75%)`}
          accent="teal"
        />
        <StatTile
          label="Unvalidated grading formulas"
          value={unvalidatedSchemes.length}
          detail="Required before SGPA computation"
          accent={unvalidatedSchemes.length > 0 ? 'warning' : 'teal'}
        />
        <StatTile
          label="Batches ready to publish"
          value={readyToPublish.length}
          detail={`${analytics?.publishedBatchesPct ?? 0}% institutional batches live`}
          accent="teal"
        />
      </div>

      {actionError && <ErrorAlert message={actionError} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Executive sign-off & publication queue
          </h2>
          {unvalidatedSchemes.length === 0 && readyToPublish.length === 0 ? (
            <EmptyState
              title="No pending Principal sign-offs"
              description="Active grading schemes are validated and no approved result batches are waiting for publication."
            />
          ) : (
            <div className="space-y-3">
              {unvalidatedSchemes.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm"
                >
                  <div>
                    <div className="font-medium text-[#0F172A]">
                      {s.name} ({s.code} v{s.version})
                    </div>
                    <div className="text-xs text-[#92400E]">
                      Grading formula awaiting Principal validation
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busyId === s.id}
                    onClick={() => validateScheme(s.id)}
                  >
                    Validate formula
                  </Button>
                </div>
              ))}
              {readyToPublish.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm"
                >
                  <div>
                    <div className="font-medium text-[#0F172A]">
                      {b.subjectOffering?.subject?.name ?? 'Subject Batch'}
                    </div>
                    <div className="text-xs text-[#475569]">
                      {b.examCycle?.name} — Approved
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="accent"
                    loading={busyId === b.id}
                    onClick={() => publishBatch(b.id)}
                  >
                    Publish
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Recent institutional audit trail
          </h2>
          <DataTable
            columns={[
              {
                key: 'action',
                header: 'Event',
                render: (a: any) => (
                  <div>
                    <div className="font-mono-code text-xs font-medium">
                      {a.action}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {a.entityType}
                    </div>
                  </div>
                ),
              },
              {
                key: 'time',
                header: 'Timestamp',
                align: 'right',
                render: (a: any) =>
                  new Date(a.createdAt).toLocaleString(),
              },
            ]}
            rows={auditLogs}
            rowKey={(a: any) => a.id}
            emptyTitle="No audit events recorded yet"
            emptyDescription="Institutional actions appear chronologically here."
          />
        </section>
      </div>
    </div>
  );
}

// =========================================================
// 6. PLATFORM SUPER ADMIN DASHBOARD
// =========================================================
export function PlatformAdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [health, setHealth] = useState<any>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [subdomain, setSubdomain] = useState('');
  const [principalEmail, setPrincipalEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState<string | null>(null);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [instRes, plansRes, healthRes] = await Promise.all([
        scaamsApi.get<{ items: any[] }>('/api/v1/platform/institutions?limit=50'),
        scaamsApi.get<any[]>('/api/v1/platform/plans'),
        scaamsApi.healthReady(),
      ]);
      setInstitutions(instRes.data.items ?? []);
      setPlans(Array.isArray(plansRes.data) ? plansRes.data : []);
      setHealth(healthRes.data);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Failed to load platform control plane.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleProvision(e: FormEvent) {
    e.preventDefault();
    setCreateErr(null);
    setCreateMsg(null);
    setCreating(true);
    try {
      const queryParams = buildQueryString({});
      const res = await scaamsApi.post<any>(
        `/api/v1/platform/institutions${queryParams}`,
        {
          code: code.trim().toUpperCase(),
          name: name.trim(),
          subdomain: subdomain.trim().toLowerCase(),
          principalEmail: principalEmail.trim().toLowerCase(),
          planCode: plans[0]?.code ?? 'FREE_TRIAL',
        },
      );
      setCreateMsg(
        `Provisioned ${res.data.institution?.name ?? code} and dispatched Principal onboarding invite.`,
      );
      setCode('');
      setName('');
      setSubdomain('');
      setPrincipalEmail('');
      await load();
    } catch (err) {
      setCreateErr(
        err instanceof ScaamsApiError
          ? err.message
          : 'Failed to provision institution.',
      );
    } finally {
      setCreating(false);
    }
  }

  if (loading) return <LoadingRows rows={5} />;
  if (error) return <ErrorAlert message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Tenant institutions"
          value={institutions.length}
          detail="Isolated SaaS campuses"
          accent="primary"
        />
        <StatTile
          label="Subscription plans"
          value={plans.length}
          detail="Active commercial tiers"
        />
        <StatTile
          label="PostgreSQL"
          value={health?.dependencies?.postgres?.status?.toUpperCase() ?? 'UNKNOWN'}
          accent={health?.dependencies?.postgres?.status === 'up' ? 'teal' : 'danger'}
        />
        <StatTile
          label="Redis & MinIO"
          value={`${health?.dependencies?.redis?.status ?? '?'} / ${health?.dependencies?.storage?.status ?? '?'}`}
          accent="teal"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Provisioned institutions (metadata only)
          </h2>
          <DataTable
            columns={[
              {
                key: 'inst',
                header: 'Institution',
                render: (i: any) => (
                  <div>
                    <div className="font-medium">{i.name}</div>
                    <div className="font-mono-code text-xs text-[#64748B]">
                      {i.code} · {i.subdomain}
                    </div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (i: any) => <StatusBadge value={i.status} />,
              },
            ]}
            rows={institutions}
            rowKey={(i: any) => i.id}
          />
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Onboard new campus tenant
          </h2>
          <form onSubmit={handleProvision} className="space-y-3">
            {createErr && <ErrorAlert message={createErr} />}
            {createMsg && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#15803D]">
                {createMsg}
              </p>
            )}
            <TextInput
              label="Institution code"
              placeholder="EDITO_TECH"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              monospace
              required
            />
            <TextInput
              label="Institution name"
              placeholder="Edito Institute of Technology"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <TextInput
              label="Subdomain"
              placeholder="edito-tech"
              value={subdomain}
              onChange={(e) => setSubdomain(e.target.value)}
              monospace
              required
            />
            <TextInput
              label="Bootstrap Principal email"
              type="email"
              placeholder="principal@edito.edu"
              value={principalEmail}
              onChange={(e) => setPrincipalEmail(e.target.value)}
              required
            />
            <Button type="submit" variant="primary" loading={creating} className="w-full">
              Provision tenant & send Principal invite
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
