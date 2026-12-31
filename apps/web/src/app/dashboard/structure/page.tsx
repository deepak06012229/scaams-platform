'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { DataTable } from '@/components/ui/data-table';
import { ErrorAlert } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { scaamsApi, ScaamsApiError } from '@/lib/api';

export default function CampusStructurePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [offerings, setOfferings] = useState<any[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [deptRes, termRes, offRes] = await Promise.all([
        scaamsApi.get<{ items: any[] }>('/api/v1/departments?limit=50'),
        scaamsApi.get<{ items: any[] }>('/api/v1/academic-terms?limit=20'),
        scaamsApi.get<{ items: any[] }>('/api/v1/subject-offerings?limit=25'),
      ]);
      setDepartments(deptRes.data.items ?? []);
      setTerms(termRes.data.items ?? []);
      setOfferings(offRes.data.items ?? []);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to load academic structure.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppShell
      title="Campus Structure & Academic Calendar"
      description="Live institutional departments, academic terms, and active subject offerings."
    >
      {error && <ErrorAlert message={error} onRetry={load} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">Departments</h2>
          <DataTable
            loading={loading}
            columns={[
              {
                key: 'name',
                header: 'Department',
                render: (d: any) => (
                  <div>
                    <div className="font-medium">{d.name}</div>
                    <div className="font-mono-code text-xs text-[#64748B]">
                      {d.code}
                    </div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (d: any) => (
                  <StatusBadge value={d.isActive ? 'ACTIVE' : 'INACTIVE'} />
                ),
              },
            ]}
            rows={departments}
            rowKey={(d: any) => d.id}
          />
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">Academic terms</h2>
          <DataTable
            loading={loading}
            columns={[
              {
                key: 'name',
                header: 'Term',
                render: (t: any) => (
                  <div>
                    <div className="font-medium">{t.name}</div>
                    <div className="text-xs text-[#64748B]">{t.termType}</div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Lifecycle',
                render: (t: any) => (
                  <div className="flex items-center gap-2">
                    <StatusBadge value={t.status} />
                    {t.isCurrent && <StatusBadge value="CURRENT" tone="teal" />}
                  </div>
                ),
              },
            ]}
            rows={terms}
            rowKey={(t: any) => t.id}
          />
        </section>
      </div>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#0F172A]">
          Scoped subject offerings
        </h2>
        <DataTable
          loading={loading}
          columns={[
            {
              key: 'subj',
              header: 'Subject',
              render: (o: any) => (
                <div>
                  <div className="font-medium">{o.subject?.name ?? 'Subject'}</div>
                  <div className="font-mono-code text-xs text-[#64748B]">
                    {o.subject?.code} · {o.offeringScope}
                  </div>
                </div>
              ),
            },
            {
              key: 'div',
              header: 'Cohort',
              render: (o: any) =>
                o.division?.name ? `Div ${o.division.name}` : o.offeringScope,
            },
            {
              key: 'marks',
              header: 'Max Marks',
              align: 'right',
              render: (o: any) => o.maxMarks,
            },
          ]}
          rows={offerings}
          rowKey={(o: any) => o.id}
        />
      </section>
    </AppShell>
  );
}
