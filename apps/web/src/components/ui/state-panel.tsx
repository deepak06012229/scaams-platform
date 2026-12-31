'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { Button } from './button';

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-12 w-full rounded-lg border border-[#E2E8F0] bg-[#EEF2F7]/70 animate-pulse"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white p-6 sm:p-8">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#EEF2F7] text-[#475569]">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
      <p className="mt-1 max-w-[60ch] text-sm text-[#475569]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorAlert({
  message,
  code,
  requestId,
  onRetry,
}: {
  message: string;
  code?: string;
  requestId?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-[#991B1B] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium text-[#7F1D1D]">{message}</p>
          {(code || requestId) && (
            <p className="font-mono-code text-xs text-[#991B1B]/80">
              {code ? `Code: ${code}` : ''}
              {code && requestId ? ' | ' : ''}
              {requestId ? `Ref: ${requestId}` : ''}
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Retry
        </Button>
      )}
    </div>
  );
}
