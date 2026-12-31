'use client';

type BadgeTone = 'success' | 'warning' | 'danger' | 'primary' | 'teal' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  warning: 'bg-amber-50 text-[#B45309] border-amber-200',
  danger: 'bg-rose-50 text-[#B91C1C] border-rose-200',
  primary: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
  teal: 'bg-teal-50 text-[#0F766E] border-teal-200',
  neutral: 'bg-slate-100 text-[#475569] border-slate-200',
};

const AUTO_STATUS_TONES: Record<string, BadgeTone> = {
  ACTIVE: 'success',
  VERIFIED: 'success',
  PASS: 'success',
  PRESENT: 'success',
  CLEAN: 'success',
  PUBLISHED: 'success',
  GRADED: 'success',
  APPROVED: 'success',
  LIVE: 'teal',
  OPEN_FOR_SUBMISSION: 'teal',
  COMPLETED: 'teal',
  PENDING: 'warning',
  SUBMITTED: 'warning',
  LATE: 'warning',
  TRIAL: 'warning',
  ATKT: 'warning',
  REVISION_REQUESTED: 'warning',
  PENDING_SECONDARY_REVIEW: 'warning',
  DRAFT: 'neutral',
  SCHEDULED: 'neutral',
  LOCKED: 'primary',
  RESUBMITTED: 'primary',
  ABSENT: 'danger',
  FAIL: 'danger',
  WITHHELD: 'danger',
  SUSPENDED: 'danger',
  REVOKED: 'danger',
  INFECTED: 'danger',
  REJECTED: 'danger',
  CANCELLED: 'danger',
};

export function StatusBadge({
  value,
  tone,
  label,
}: {
  value?: string | null;
  tone?: BadgeTone;
  label?: string;
}) {
  const normalized = (value ?? '').trim().toUpperCase();
  const resolvedTone = tone ?? AUTO_STATUS_TONES[normalized] ?? 'neutral';
  const display = label ?? (value ? value.replace(/_/g, ' ') : 'Unknown');

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${TONE_CLASSES[resolvedTone]}`}
    >
      {display}
    </span>
  );
}
