'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { resetPasswordFormSchema } from '@scaams/validation';
import { CheckCircle2, LockKeyhole } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { ScaamsApiError, scaamsApi } from '@/lib/api';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [apiError, setApiError] = useState<{
    message: string;
    code?: string;
    requestId?: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setApiError(null);

    const parsed = resetPasswordFormSchema.safeParse({
      token,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await scaamsApi.resetPassword({
        token: parsed.data.token,
        newPassword: parsed.data.newPassword,
      });
      setCompleted(true);
    } catch (err) {
      if (err instanceof ScaamsApiError) {
        setApiError({
          message: err.message,
          code: err.code,
          requestId: err.requestId,
        });
      } else {
        setApiError({ message: 'Unable to complete password reset.' });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (completed) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#14532D] flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#15803D] shrink-0" />
          <div>
            <p className="font-medium">Password updated</p>
            <p className="text-xs mt-1">
              All prior active sessions have been revoked. Sign in using your new password.
            </p>
          </div>
        </div>
        <Link href="/login">
          <Button variant="primary" size="lg" className="w-full">
            Continue to sign in
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {apiError && (
        <ErrorAlert
          message={apiError.message}
          code={apiError.code}
          requestId={apiError.requestId}
        />
      )}

      <TextInput
        label="Reset token"
        placeholder="Paste token from email link"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        error={fieldErrors.token}
        monospace
        required
      />

      <TextInput
        label="New password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 10 characters"
        hint="Must include uppercase, lowercase, digit, and symbol."
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        error={fieldErrors.newPassword}
        required
      />

      <TextInput
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        placeholder="Re-enter new password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={fieldErrors.confirmPassword}
        required
      />

      <Button
        type="submit"
        variant="primary"
        size="lg"
        loading={submitting}
        icon={<LockKeyhole className="h-4 w-4" aria-hidden="true" />}
        className="w-full"
      >
        Save new password
      </Button>

      <div className="text-center text-xs">
        <Link href="/login" className="text-[#475569] hover:text-[#0F172A] hover:underline">
          Back to sign in
        </Link>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthSplitLayout
      title="Choose a new password"
      subtitle="Single-use password reset verification powered by Argon2id hashing."
    >
      <Suspense fallback={<p className="text-sm text-[#475569]">Loading reset form…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
