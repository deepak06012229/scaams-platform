'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { ScaamsApiError, scaamsApi } from '@/lib/api';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [token, setToken] = useState(initialToken);
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function verify(tokenValue: string) {
    setError(null);
    setSubmitting(true);
    try {
      await scaamsApi.verifyEmail(tokenValue.trim());
      setVerified(true);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Verification token is invalid or expired.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (initialToken.trim().length >= 32) {
      void verify(initialToken);
    }
  }, [initialToken]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (token.trim().length < 32) {
      setError('Enter the full verification token from your email.');
      return;
    }
    await verify(token);
  }

  if (verified) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#14532D] flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#15803D] shrink-0" />
          <div>
            <p className="font-medium">Email verified</p>
            <p className="text-xs mt-1">
              Your account contact is verified. You can now sign in to your institutional portal.
            </p>
          </div>
        </div>
        <Link href="/login">
          <Button variant="primary" size="lg" className="w-full">
            Sign in now
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <ErrorAlert message={error} />}
      <TextInput
        label="Verification token"
        placeholder="Paste verification token"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        monospace
        required
      />
      <Button
        type="submit"
        variant="primary"
        size="lg"
        loading={submitting}
        icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
        className="w-full"
      >
        Verify email address
      </Button>
      <div className="text-center text-xs">
        <Link href="/login" className="text-[#475569] hover:text-[#0F172A] hover:underline">
          Back to sign in
        </Link>
      </div>
    </form>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthSplitLayout
      title="Email verification"
      subtitle="Activate your verified institutional email address."
    >
      <Suspense fallback={<p className="text-sm text-[#475569]">Validating token…</p>}>
        <VerifyEmailContent />
      </Suspense>
    </AuthSplitLayout>
  );
}
