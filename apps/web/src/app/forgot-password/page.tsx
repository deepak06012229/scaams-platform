'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { forgotPasswordFormSchema } from '@scaams/validation';
import { CheckCircle2, Send } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { ScaamsApiError, scaamsApi } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setApiError(null);

    const parsed = forgotPasswordFormSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }

    setFieldError(undefined);
    setSubmitting(true);
    try {
      await scaamsApi.forgotPassword(parsed.data.email);
      setSubmittedEmail(parsed.data.email);
    } catch (err) {
      setApiError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Unable to submit password reset request.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      title="Reset your password"
      subtitle="Enter your registered account email. Single-use reset tokens are dispatched through the institutional mail queue."
    >
      {submittedEmail ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#14532D] flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#15803D] shrink-0" />
            <div className="space-y-1">
              <p className="font-medium">Reset instructions queued</p>
              <p className="text-xs leading-relaxed">
                If an active account matches{' '}
                <span className="font-mono-code font-medium">{submittedEmail}</span>, a reset link will arrive shortly. In local development, inspect Mailpit on port 8025.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/reset-password" className="flex-1">
              <Button variant="primary" className="w-full">
                Enter reset token
              </Button>
            </Link>
            <Link href="/login" className="flex-1">
              <Button variant="secondary" className="w-full">
                Back to sign in
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {apiError && <ErrorAlert message={apiError} />}

          <TextInput
            label="Registered email"
            type="email"
            placeholder="name@college.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldError}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            icon={<Send className="h-4 w-4" aria-hidden="true" />}
            className="w-full"
          >
            Send reset instructions
          </Button>

          <div className="text-center text-xs">
            <Link href="/login" className="text-[#1E3A8A] font-medium hover:underline">
              Return to sign in
            </Link>
          </div>
        </form>
      )}
    </AuthSplitLayout>
  );
}
