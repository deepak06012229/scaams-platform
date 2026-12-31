'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loginFormSchema } from '@scaams/validation';
import { LogIn, MailWarning } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { useAuth } from '@/context/auth-context';
import { ScaamsApiError, scaamsApi } from '@/lib/api';

const MFA_PENDING_KEY = 'scaams.mfa_pending';

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: sessionLoading, login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<{
    message: string;
    code?: string;
    requestId?: string;
  } | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionLoading && user) {
      router.replace('/dashboard');
    }
  }, [sessionLoading, user, router]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setApiError(null);
    setResendNotice(null);
    setUnverifiedEmail(null);

    const parsed = loginFormSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'email') nextErrors.email = issue.message;
        if (issue.path[0] === 'password') nextErrors.password = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await login(parsed.data);
      if (res.mfaRequired) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(
            MFA_PENDING_KEY,
            JSON.stringify({
              mfaChallengeToken: res.mfaChallengeToken,
              expiresAt: res.expiresAt,
              email: parsed.data.email,
            }),
          );
        }
        router.push('/mfa');
        return;
      }
      if (res.user.mustChangePassword) {
        router.push('/dashboard/security');
        return;
      }
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ScaamsApiError) {
        if (err.code === 'EMAIL_UNVERIFIED') {
          setUnverifiedEmail(parsed.data.email);
        }
        setApiError({
          message: err.message,
          code: err.code,
          requestId: err.requestId,
        });
      } else {
        setApiError({
          message:
            err instanceof Error
              ? err.message
              : 'Unable to sign in right now. Check API connectivity.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerification() {
    if (!unverifiedEmail) return;
    try {
      await scaamsApi.post(
        '/api/v1/auth/resend-verification',
        { email: unverifiedEmail },
        false,
      );
      setResendNotice(
        `A fresh verification email has been queued for ${unverifiedEmail}.`,
      );
    } catch (err) {
      setResendNotice(
        err instanceof Error ? err.message : 'Unable to resend verification email.',
      );
    }
  }

  return (
    <AuthSplitLayout
      title="Sign in to campus workspace"
      subtitle="Use your institutional email and password. Sessions use secure HttpOnly cookies."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {apiError && (
          <ErrorAlert
            message={apiError.message}
            code={apiError.code}
            requestId={apiError.requestId}
          />
        )}

        {unverifiedEmail && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-[#92400E]">
            <span className="flex items-center gap-2">
              <MailWarning className="h-4 w-4 shrink-0" />
              Verify your email address before signing in.
            </span>
            <button
              type="button"
              onClick={handleResendVerification}
              className="font-semibold underline hover:no-underline cursor-pointer"
            >
              Resend email
            </button>
          </div>
        )}

        {resendNotice && (
          <p className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-[#0F766E]">
            {resendNotice}
          </p>
        )}

        <TextInput
          label="Institutional email"
          type="email"
          autoComplete="email"
          placeholder="principal@college.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          required
        />

        <TextInput
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          required
        />

        <div className="flex items-center justify-between text-xs pt-1">
          <Link
            href="/forgot-password"
            className="font-medium text-[#1E3A8A] hover:underline"
          >
            Forgot password?
          </Link>
          <Link
            href="/invitations/accept"
            className="font-medium text-[#475569] hover:text-[#0F172A] hover:underline"
          >
            Have an invite code?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          icon={<LogIn className="h-4 w-4" aria-hidden="true" />}
          className="w-full"
        >
          Sign in
        </Button>
      </form>
    </AuthSplitLayout>
  );
}
