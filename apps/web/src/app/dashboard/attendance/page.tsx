'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Lock, QrCode, RefreshCw } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { scaamsApi, ScaamsApiError } from '@/lib/api';

export default function AttendancePage() {
  const { user, activeRole } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [corrections, setCorrections] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [activeQr, setActiveQr] = useState<{
    sessionId: string;
    qrToken: string;
    sequenceNo: number;
    expiresAt: string;
  } | null>(null);

  const [qrInput, setQrInput] = useState('');
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeRole === 'STUDENT' && user?.studentProfileId) {
        const res = await scaamsApi.get<any>(
          `/api/v1/attendance/students/${user.studentProfileId}/summary`,
        );
        setSummary(res.data);
      } else {
        const [sessRes, corrRes] = await Promise.allSettled([
          scaamsApi.get<{ items: any[] }>('/api/v1/attendance/sessions?limit=25'),
          activeRole === 'HOD' || activeRole === 'PRINCIPAL' || activeRole === 'TEACHER'
            ? scaamsApi.get<{ items: any[] }>(
                '/api/v1/attendance/corrections?limit=20',
              )
            : Promise.resolve(null),
        ]);
        if (sessRes.status === 'fulfilled') setSessions(sessRes.value.data.items ?? []);
        if (corrRes.status === 'fulfilled' && corrRes.value) {
          setCorrections(corrRes.value.data.items ?? []);
        }
      }
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to load attendance workspace.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeRole, user?.studentProfileId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleStudentScan(e: FormEvent) {
    e.preventDefault();
    setScanMsg(null);
    setActionErr(null);
    try {
      const res = await scaamsApi.post<any>('/api/v1/attendance/scan', {
        qrToken: qrInput.trim(),
        deviceIdentifier: `web-browser-${user?.id.slice(0, 8)}`,
      });
      setScanMsg(`Scan accepted (${res.data.record?.status ?? 'PRESENT'}).`);
      setQrInput('');
      await load();
    } catch (err) {
      setActionErr(
        err instanceof ScaamsApiError ? err.message : 'Scan rejected.',
      );
    }
  }

  async function handleSessionAction(
    sessionId: string,
    action: 'start' | 'rotate' | 'lock',
  ) {
    setActionErr(null);
    setBusyId(sessionId);
    try {
      if (action === 'start') {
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
      } else if (action === 'rotate') {
        const res = await scaamsApi.post<any>(
          `/api/v1/attendance/sessions/${sessionId}/qr/rotate`,
          {},
        );
        setActiveQr({
          sessionId,
          qrToken: res.data.qrToken,
          sequenceNo: res.data.sequenceNo,
          expiresAt: res.data.expiresAt,
        });
      } else {
        await scaamsApi.post(`/api/v1/attendance/sessions/${sessionId}/lock`, {});
        if (activeQr?.sessionId === sessionId) setActiveQr(null);
      }
      await load();
    } catch (err) {
      setActionErr(
        err instanceof ScaamsApiError ? err.message : 'Session action failed.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function reviewCorrection(corrId: string, decision: 'APPROVE' | 'REJECT') {
    setActionErr(null);
    setBusyId(corrId);
    try {
      await scaamsApi.post(`/api/v1/attendance/corrections/${corrId}/review`, {
        decision,
        remarks: `Reviewed via Web (${decision})`,
      });
      await load();
    } catch (err) {
      setActionErr(
        err instanceof ScaamsApiError
          ? err.message
          : 'Correction review rejected by maker-checker or scope policy.',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell
      title="Attendance & Dynamic QR Control"
      description="Live lecture QR issuance, attendance check-in, session locking, and post-lock G4 maker-checker corrections."
    >
      {error && <ErrorAlert message={error} onRetry={load} />}
      {actionErr && <ErrorAlert message={actionErr} />}

      {activeRole === 'STUDENT' ? (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Subject attendance breakdown ({summary?.overallPercentage ?? 100}% overall)
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'sub',
                  header: 'Subject',
                  render: (r: any) => (
                    <div>
                      <div className="font-medium">{r.subjectName}</div>
                      <div className="font-mono-code text-xs text-[#64748B]">
                        {r.subjectCode}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'counts',
                  header: 'Present / Late / Absent',
                  align: 'right',
                  render: (r: any) => `${r.present} / ${r.late} / ${r.absent}`,
                },
                {
                  key: 'pct',
                  header: 'Rate',
                  align: 'right',
                  render: (r: any) => (
                    <StatusBadge
                      value={`${r.percentage}%`}
                      tone={r.isBelowThreshold ? 'danger' : 'success'}
                    />
                  ),
                },
              ]}
              rows={summary?.subjects ?? []}
              rowKey={(r: any) => r.subjectOfferingId}
            />
          </section>

          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Submit QR scan token
            </h2>
            <form onSubmit={handleStudentScan} className="space-y-3">
              {scanMsg && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#15803D]">
                  {scanMsg}
                </p>
              )}
              <TextInput
                label="Signed QR payload"
                placeholder="Paste live session QR payload"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                monospace
                required
              />
              <Button type="submit" variant="accent" className="w-full">
                Mark attendance
              </Button>
            </form>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {activeQr && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F766E]">
                  <QrCode className="h-4 w-4" />
                  <span>Live rotating token (seq #{activeQr.sequenceNo})</span>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleSessionAction(activeQr.sessionId, 'rotate')}
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Rotate token
                </Button>
              </div>
              <p className="font-mono-code text-xs break-all bg-white border border-teal-200 rounded p-3 text-[#0F172A]">
                {activeQr.qrToken}
              </p>
              <p className="text-xs text-[#0F766E]">
                Valid until {new Date(activeQr.expiresAt).toLocaleTimeString()}
              </p>
            </div>
          )}

          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Lecture sessions
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'offering',
                  header: 'Subject / Room',
                  render: (s: any) => (
                    <div>
                      <div className="font-medium">
                        {s.subjectOffering?.subject?.name ?? 'Lecture'}
                      </div>
                      <div className="font-mono-code text-xs text-[#64748B]">
                        {s.roomNumber ?? 'Room unassigned'}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (s: any) => <StatusBadge value={s.status} />,
                },
                {
                  key: 'actions',
                  header: 'Controls',
                  align: 'right',
                  render: (s: any) => (
                    <div className="flex justify-end gap-2">
                      {s.status === 'SCHEDULED' && (
                        <Button
                          size="sm"
                          variant="accent"
                          loading={busyId === s.id}
                          onClick={() => handleSessionAction(s.id, 'start')}
                        >
                          Start & QR
                        </Button>
                      )}
                      {s.status === 'ACTIVE' && (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyId === s.id}
                            onClick={() => handleSessionAction(s.id, 'rotate')}
                          >
                            Rotate QR
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            loading={busyId === s.id}
                            onClick={() => handleSessionAction(s.id, 'lock')}
                            icon={<Lock className="h-3.5 w-3.5" />}
                          >
                            Lock
                          </Button>
                        </>
                      )}
                    </div>
                  ),
                },
              ]}
              rows={sessions}
              rowKey={(s: any) => s.id}
            />
          </section>

          {corrections.length > 0 && (
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Post-lock attendance correction requests
              </h2>
              <DataTable
                columns={[
                  {
                    key: 'cat',
                    header: 'Category & Reason',
                    render: (c: any) => (
                      <div>
                        <div className="font-medium">{c.correctionCategory}</div>
                        <div className="text-xs text-[#64748B]">{c.reason}</div>
                      </div>
                    ),
                  },
                  {
                    key: 'change',
                    header: 'Proposed Status',
                    render: (c: any) => <StatusBadge value={c.proposedStatus} />,
                  },
                  {
                    key: 'status',
                    header: 'Approval Status',
                    render: (c: any) => (
                      <div className="flex items-center gap-2">
                        <StatusBadge value={c.status} />
                        {c.escalatedToPrincipal && (
                          <StatusBadge value="PRINCIPAL ESCALATED" tone="warning" />
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'action',
                    header: 'Decision',
                    align: 'right',
                    render: (c: any) =>
                      c.status === 'PENDING' &&
                      (activeRole === 'HOD' || activeRole === 'PRINCIPAL') ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="primary"
                            loading={busyId === c.id}
                            onClick={() => reviewCorrection(c.id, 'APPROVE')}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyId === c.id}
                            onClick={() => reviewCorrection(c.id, 'REJECT')}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : null,
                  },
                ]}
                rows={corrections}
                rowKey={(c: any) => c.id}
              />
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
