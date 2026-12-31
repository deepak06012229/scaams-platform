'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, Send } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { scaamsApi, ScaamsApiError } from '@/lib/api';

export default function AssignmentsAndResourcesPage() {
  const { activeRole } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [resources, setResources] = useState<any[]>([]);

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [textSubmission, setTextSubmission] = useState('');
  const [linkSubmission, setLinkSubmission] = useState('');
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [asgRes, resRes] = await Promise.all([
        scaamsApi.get<{ items: any[] }>('/api/v1/assignments?limit=25'),
        scaamsApi.get<{ items: any[] }>('/api/v1/resources?limit=25'),
      ]);
      setAssignments(asgRes.data.items ?? []);
      setResources(resRes.data.items ?? []);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to load assignments and course materials.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmitWork(e: FormEvent) {
    e.preventDefault();
    if (!selectedAssignmentId) return;
    setActionErr(null);
    setSubmitMsg(null);
    setSubmitting(true);
    try {
      const res = await scaamsApi.post<any>(
        `/api/v1/assignments/${selectedAssignmentId}/submit`,
        {
          textResponse: textSubmission.trim() || undefined,
          externalUrl: linkSubmission.trim() || undefined,
        },
      );
      setSubmitMsg(
        `Saved submission version v${res.data.currentVersionNo ?? 1} (${res.data.status}).`,
      );
      setTextSubmission('');
      setLinkSubmission('');
      setSelectedAssignmentId(null);
      await load();
    } catch (err) {
      setActionErr(
        err instanceof ScaamsApiError ? err.message : 'Submission rejected.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignedDownload(fileAssetId: string) {
    setActionErr(null);
    try {
      const res = await scaamsApi.get<{ downloadUrl: string }>(
        `/api/v1/files/${fileAssetId}/download-url`,
      );
      if (res.data.downloadUrl) {
        window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setActionErr(
        err instanceof ScaamsApiError
          ? err.message
          : 'File download unavailable or restricted.',
      );
    }
  }

  return (
    <AppShell
      title="Assignments & Course Resources"
      description="Versioned assignment submissions, grading statuses, and private MinIO course materials."
    >
      {error && <ErrorAlert message={error} onRetry={load} />}
      {actionErr && <ErrorAlert message={actionErr} />}
      {submitMsg && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#15803D]">
          {submitMsg}
        </p>
      )}

      {selectedAssignmentId && activeRole === 'STUDENT' && (
        <section className="rounded-xl border border-[#1E3A8A]/30 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Submit assignment response
            </h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedAssignmentId(null)}
            >
              Cancel
            </Button>
          </div>
          <form onSubmit={handleSubmitWork} className="space-y-3">
            <TextInput
              label="Text notes / answer summary"
              placeholder="Write your solution notes"
              value={textSubmission}
              onChange={(e) => setTextSubmission(e.target.value)}
            />
            <TextInput
              label="Repository / document URL (optional)"
              type="url"
              placeholder="https://..."
              value={linkSubmission}
              onChange={(e) => setLinkSubmission(e.target.value)}
            />
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              icon={<Send className="h-4 w-4" />}
            >
              Submit version
            </Button>
          </form>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Assignments ledger
          </h2>
          <DataTable
            loading={loading}
            columns={[
              {
                key: 'title',
                header: 'Assignment',
                render: (a: any) => (
                  <div>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-xs text-[#64748B]">
                      Due: {new Date(a.dueAt).toLocaleString()} · Max {a.maxMarks}
                    </div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (a: any) => <StatusBadge value={a.status} />,
              },
              {
                key: 'act',
                header: 'Action',
                align: 'right',
                render: (a: any) =>
                  activeRole === 'STUDENT' && a.status === 'PUBLISHED' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setSelectedAssignmentId(a.id)}
                    >
                      Submit
                    </Button>
                  ) : null,
              },
            ]}
            rows={assignments}
            rowKey={(a: any) => a.id}
          />
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Course resources (private signed downloads)
          </h2>
          <DataTable
            loading={loading}
            columns={[
              {
                key: 'title',
                header: 'Resource',
                render: (r: any) => (
                  <div>
                    <div className="font-medium">{r.title}</div>
                    <div className="font-mono-code text-xs text-[#64748B]">
                      {r.resourceType}
                    </div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Visibility',
                render: (r: any) => <StatusBadge value={r.status} />,
              },
              {
                key: 'dl',
                header: 'Files',
                align: 'right',
                render: (r: any) =>
                  Array.isArray(r.attachments) && r.attachments.length > 0 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        handleSignedDownload(r.attachments[0].fileAssetId)
                      }
                      icon={<Download className="h-3.5 w-3.5" />}
                    >
                      Download
                    </Button>
                  ) : (
                    <span className="text-xs text-[#64748B]">Link / note</span>
                  ),
              },
            ]}
            rows={resources}
            rowKey={(r: any) => r.id}
          />
        </section>
      </div>
    </AppShell>
  );
}
