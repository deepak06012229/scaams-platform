'use client';

import type { ReactNode } from 'react';

export function StatTile({
  label,
  value,
  detail,
  accent = 'default',
  icon,
}: {
  label: string;
  value: string | number;
  detail?: string;
  accent?: 'default' | 'primary' | 'teal' | 'warning' | 'danger';
  icon?: ReactNode;
}) {
  const borderAccent = {
    default: 'border-[#E2E8F0]',
    primary: 'border-[#CBD5E1] border-t-2 border-t-[#1E3A8A]',
    teal: 'border-[#CBD5E1] border-t-2 border-t-[#0D9488]',
    warning: 'border-[#CBD5E1] border-t-2 border-t-[#B45309]',
    danger: 'border-[#CBD5E1] border-t-2 border-t-[#B91C1C]',
  }[accent];

  return (
    <div
      className={`rounded-xl border bg-white p-4 sm:p-5 flex flex-col justify-between gap-2 ${borderAccent}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#475569]">{label}</span>
        {icon ? <span className="text-[#64748B]">{icon}</span> : null}
      </div>
      <div className="text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
        {value}
      </div>
      {detail ? <p className="text-xs text-[#64748B]">{detail}</p> : null}
    </div>
  );
}
