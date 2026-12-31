'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { ErrorAlert } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { scaamsApi, ScaamsApiError } from '@/lib/api';

export default function ResultsAndGradingPage() {
  const { user, activeRole } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [schemes, setSchemes] = useState<any[]>([]);
  const [examCycles, setExamCycles] = useState<any[]>([]);
  const [studentResults, setStudentResults] = useState<any[]>([]);
  const [termSummaries, setTermSummaries] = useState<any[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeRole === 'STUDENT' && user?.studentProfileId) {
        const [res, sum] = await Promise.all([
          scaamsApi.get<{ items: any[] }>(
            `/api/v1/results/students/${user.studentProfileId}`,
          ),
          scaamsApi.get<{ items: any[] }>('/api/v1/results/term-summaries'),
        ]);
        setStudentResults(res.data.items ?? []);
        setTermSummaries(sum.data.items ?? []);
      } else {
        const [bRes, sRes, eRes] = await Promise.allSettled([
          scaamsApi.get<{ items: any[] }>('/api/v1/results/batches?limit=25'),
          scaamsApi.get<{ items: any[] }>('/api/v1/grading-schemes?limit=20'),
          scaamsApi.get<{ items: any[] }>('/api/v1/exam-cycles?limit=20'),
        ]);
        if (bRes.status === 'fulfilled') setBatches(bRes.value.data.items ?? []);
        if (sRes.status === 'fulfilled') setSchemes(sRes.value.data.items ?? []);
        if (eRes.status === 'fulfilled') setExamCycles(eRes.value.data.items ?? []);
      }
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to load examination and results data.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeRole, user?.studentProfileId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runBatchTransition(
    batch: any,
    endpointSuffix: string,
    payload: Record<string, unknown> = {},
  ) {
    setActionErr(null);
    setActionMsg(null);
    setBusyId(batch.id);
    try {
      await scaamsApi.post(
        `/api/v1/results/batches/${batch.id}/${endpointSuffix}`,
        payload,
      );
      setActionMsg(`Batch updated via ${endpointSuffix}.`);
      await load();
    } catch (err) {
      setActionErr(
        err instanceof ScaamsApiError ? err.message : 'Batch transition failed.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function validateFormula(schemeId: string) {
    setActionErr(null);
    setActionMsg(null);
    setBusyId(schemeId);
    try {
      await scaamsApi.post(`/api/v1/grading-schemes/${schemeId}/validate-formula`, {
        notes: 'Validated by Principal',
      });
      setActionMsg('Grading scheme formula marked validated.');
      await load();
    } catch (err) {
      setActionErr(
        err instanceof ScaamsApiError ? err.message : 'Formula validation denied.',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell
      title="Examinations, Grading & Verified Results"
      description="Exam cycle eligibility, Principal-validated grading schemes, L1/L2 batch governance, and official transcripts."
    >
      {error && <ErrorAlert message={error} onRetry={load} />}
      {actionErr && <ErrorAlert message={actionErr} />}
      {actionMsg && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{actionMsg}</span>
        </p>
      )}

      {activeRole === 'STUDENT' ? (
        <div className="space-y-6">
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Published term SGPA / CGPA summaries
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'term',
                  header: 'Academic Term / Sem',
                  render: (t: any) =>
                    `${t.academicTerm?.name ?? 'Term'} · ${t.curriculumSemester?.code ?? ''}`,
                },
                {
                  key: 'credits',
                  header: 'Credits Earned',
                  align: 'right',
                  render: (t: any) =>
                    `${t.totalCreditsEarned} / ${t.totalCreditsAttempted}`,
                },
                {
                  key: 'sgpa',
                  header: 'SGPA',
                  align: 'right',
                  render: (t: any) => t.sgpa ?? '—',
                },
                {
                  key: 'cgpa',
                  header: 'CGPA',
                  align: 'right',
                  render: (t: any) => t.cgpa ?? '—',
                },
                {
                  key: 'status',
                  header: 'Outcome',
                  render: (t: any) => <StatusBadge value={t.overallStatus} />,
                },
              ]}
              rows={termSummaries}
              rowKey={(t: any) => t.id}
            />
          </section>

          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Subject examination results
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'sub',
                  header: 'Subject / Cycle',
                  render: (r: any) => (
                    <div>
                      <div className="font-medium">
                        {r.resultBatch?.subjectOffering?.subject?.name ?? 'Subject'}
                      </div>
                      <div className="font-mono-code text-xs text-[#64748B]">
                        {r.resultBatch?.examCycle?.name} (v{r.resultBatch?.version})
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'marks',
                  header: 'Score',
                  align: 'right',
                  render: (r: any) =>
                    r.isWithheld
                      ? 'Masked'
                      : r.totalMarksObtained !== null
                        ? `${r.totalMarksObtained} / ${r.totalMaxMarks}`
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
              rows={studentResults}
              rowKey={(r: any) => r.id}
            />
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Result batches & maker-checker workflow ({examCycles.length} exam cycles active)
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'subj',
                  header: 'Offering & Exam Cycle',
                  render: (b: any) => (
                    <div>
                      <div className="font-medium">
                        {b.subjectOffering?.subject?.name ?? 'Subject'} (v{b.version})
                      </div>
                      <div className="font-mono-code text-xs text-[#64748B]">
                        {b.examCycle?.name}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Workflow Status',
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
                  key: 'actions',
                  header: 'Governance Action',
                  align: 'right',
                  render: (b: any) => (
                    <div className="flex justify-end gap-2">
                      {(b.status === 'DRAFT' ||
                        b.status === 'REVISION_REQUESTED') && (
                        <Button
                          size="sm"
                          variant="primary"
                          loading={busyId === b.id}
                          onClick={() => runBatchTransition(b, 'submit')}
                        >
                          Submit
                        </Button>
                      )}
                      {b.status === 'SUBMITTED' &&
                        (activeRole === 'HOD' || activeRole === 'PRINCIPAL') && (
                          <Button
                            size="sm"
                            variant="primary"
                            loading={busyId === b.id}
                            onClick={() =>
                              runBatchTransition(b, 'review-l1', {
                                decision: 'APPROVE',
                              })
                            }
                          >
                            Approve L1
                          </Button>
                        )}
                      {b.status === 'PENDING_SECONDARY_REVIEW' &&
                        (activeRole === 'HOD' || activeRole === 'PRINCIPAL') && (
                          <Button
                            size="sm"
                            variant="primary"
                            loading={busyId === b.id}
                            onClick={() =>
                              runBatchTransition(b, 'review-l2', {
                                decision: 'APPROVE',
                              })
                            }
                          >
                            Approve L2
                          </Button>
                        )}
                      {b.status === 'APPROVED' && activeRole === 'PRINCIPAL' && (
                        <Button
                          size="sm"
                          variant="accent"
                          loading={busyId === b.id}
                          onClick={() => runBatchTransition(b, 'publish')}
                        >
                          Publish
                        </Button>
                      )}
                      {b.status === 'PUBLISHED' && activeRole === 'PRINCIPAL' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyId === b.id}
                          onClick={() => runBatchTransition(b, 'lock')}
                          icon={<Lock className="h-3.5 w-3.5" />}
                        >
                          Lock
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
              rows={batches}
              rowKey={(b: any) => b.id}
            />
          </section>

          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Institutional grading schemes
            </h2>
            <DataTable
              loading={loading}
              columns={[
                {
                  key: 'name',
                  header: 'Scheme & Version',
                  render: (s: any) => (
                    <div>
                      <div className="font-medium">
                        {s.name} (v{s.version})
                      </div>
                      <div className="font-mono-code text-xs text-[#64748B]">
                        {s.code} · {s.scaleType}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'formula',
                  header: 'Formula Validation',
                  render: (s: any) => (
                    <StatusBadge
                      value={s.isFormulaValidated ? 'VALIDATED' : 'UNVALIDATED'}
                      tone={s.isFormulaValidated ? 'teal' : 'warning'}
                    />
                  ),
                },
                {
                  key: 'action',
                  header: 'Principal Sign-Off',
                  align: 'right',
                  render: (s: any) =>
                    !s.isFormulaValidated && activeRole === 'PRINCIPAL' ? (
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busyId === s.id}
                        onClick={() => validateFormula(s.id)}
                        icon={<ShieldCheck className="h-3.5 w-3.5" />}
                      >
                        Validate formula
                      </Button>
                    ) : null,
                },
              ]}
              rows={schemes}
              rowKey={(s: any) => s.id}
            />
          </section>
        </div>
      )}
    </AppShell>
  );
}
