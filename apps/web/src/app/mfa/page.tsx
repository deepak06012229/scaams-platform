'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { mfaChallengeFormSchema } from '@scaams/validation';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { useAuth } from '@/context/auth-context';
import { ScaamsApiError } from '@/lib/api';

const MFA_PENDING_KEY = 'scaams.mfa_pending';

interface PendingMfaState {
  mfaChallengeToken: string;
  expiresAt: string;
  email?: string;
}

export default function MfaChallengePage() {
  const router = useRouter();
  const { completeMfaChallenge } = useAuth();

  const [pending, setPending] = useState<PendingMfaState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<'totp' | 'backup'>('totp');
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [apiError, setApiError] = useState<{
    message: string;
    code?: string;
    requestId?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = window.sessionStorage.getItem(MFA_PENDING_KEY);
    if (raw) {
      try {
        setPending(JSON.parse(raw) as PendingMfaState);
      } catch {
        window.sessionStorage.removeItem(MFA_PENDING_KEY);
      }
    }
    setLoaded(true);
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!pending) return;

    setApiError(null);
    const parsed = mfaChallengeFormSchema.safeParse({
      mfaChallengeToken: pending.mfaChallengeToken,
      mode,
      code,
    });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Enter a valid code');
      return;
    }

    if (mode === 'totp' && !/^\d{6}$/.test(parsed.data.code)) {
      setFieldError('Enter the 6-digit code from your authenticator app');
      return;
    }

    setFieldError(undefined);
    setSubmitting(true);
    try {
      const res = await completeMfaChallenge({
        mfaChallengeToken: pending.mfaChallengeToken,
        totpCode: mode === 'totp' ? parsed.data.code : undefined,
        backupCode: mode === 'backup' ? parsed.data.code : undefined,
      });
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(MFA_PENDING_KEY);
      }
      if (!res.mfaRequired && res.user.mustChangePassword) {
        router.replace('/dashboard/security');
        return;
      }
      router.replace('/dashboard');
    } catch (err) {
      if (err instanceof ScaamsApiError) {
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
              : 'Failed to verify MFA challenge.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      title="Two-factor verification"
      subtitle={
        pending?.email
          ? `Confirm sign-in for ${pending.email} using your authenticator app or a recovery backup code.`
          : 'Complete two-factor verification to activate your session.'
      }
    >
      {!loaded ? (
        <p className="text-sm text-[#475569]">Checking pending verification…</p>
      ) : !pending ? (
        <div className="space-y-4">
          <ErrorAlert message="No active two-factor challenge was found. Start from the sign-in screen." />
          <Link href="/login">
            <Button variant="primary" className="w-full">
              Return to sign in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {apiError && (
            <ErrorAlert
              message={apiError.message}
              code={apiError.code}
              requestId={apiError.requestId}
            />
          )}

          <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F1F5F9] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('totp');
                setCode('');
                setFieldError(undefined);
              }}
              className={`h-8 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === 'totp'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Authenticator code
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('backup');
                setCode('');
                setFieldError(undefined);
              }}
              className={`h-8 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === 'backup'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Backup recovery code
            </button>
          </div>

          <TextInput
            label={
              mode === 'totp' ? '6-digit verification code' : 'Single-use backup code'
            }
            placeholder={mode === 'totp' ? '123456' : 'ABCD-1234'}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={fieldError}
            monospace
            autoFocus
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            icon={
              mode === 'totp' ? (
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              ) : (
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              )
            }
            className="w-full"
          >
            Verify and continue
          </Button>

          <div className="text-center text-xs">
            <Link
              href="/login"
              onClick={() => window.sessionStorage.removeItem(MFA_PENDING_KEY)}
              className="text-[#475569] hover:text-[#0F172A] hover:underline"
            >
              Use a different account
            </Link>
          </div>
        </form>
      )}
    </AuthSplitLayout>
  );
}
