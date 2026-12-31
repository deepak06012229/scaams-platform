'use client';

import { AppShell } from '@/components/layout/app-shell';
import { StatusBadge } from '@/components/ui/status-badge';
import { PHASE4_FEATURE_SLOTS } from '@/lib/phase4-status';

export default function CampusLifePhase4Page() {
  return (
    <AppShell
      title="Announcements, Activities, Reports & Governance (Phase 4)"
      description="Explicit integration boundary connecting Phase 4 backend modules to Next.js screens."
    >
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Phase 4 backend module integration map
          </h2>
          <p className="text-xs text-[#475569] max-w-[72ch]">
            Rather than displaying synthetic mock data as live API output, this view exposes the exact Stage 3 backend dependencies and activates live UI tables as each NestJS module lands.
          </p>
        </div>

        <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
          {PHASE4_FEATURE_SLOTS.map((slot) => (
            <div
              key={slot.key}
              className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
            >
              <div>
                <div className="font-medium text-[#0F172A]">{slot.label}</div>
                <div className="font-mono-code text-xs text-[#64748B]">
                  {slot.moduleName} · {slot.endpointPrefix}
                </div>
              </div>
              <StatusBadge
                value={slot.ready ? 'LIVE API READY' : 'AWAITING STAGE 3 API'}
                tone={slot.ready ? 'teal' : 'warning'}
              />
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
