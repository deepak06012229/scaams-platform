'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { STRONG_PASSWORD_REGEX } from '@scaams/validation';
import { CheckCircle2, UserPlus } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { ScaamsApiError, scaamsApi } from '@/lib/api';

interface InvitationPreview {
  email: string;
  intendedRole: string;
  institution?: { name: string; code: string };
  expiresAt: string;
}

function AcceptInvitationContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [token, setToken] = useState(initialToken);
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function inspectInvitation(tok: string) {
    if (tok.trim().length < 24) return;
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await scaamsApi.get<InvitationPreview>(
        `/api/v1/invitations/validate?token=${encodeURIComponent(tok.trim())}`,
        false,
      );
      setPreview(res.data);
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Invitation token could not be validated.',
      );
    } finally {
      setLoadingPreview(false);
    }
  }

  useEffect(() => {
    if (initialToken) {
      void inspectInvitation(initialToken);
    }
  }, [initialToken]);

  async function handleAccept(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!STRONG_PASSWORD_REGEX.test(password)) {
      setError(
        'Password must be 10–128 chars with uppercase, lowercase, number, and symbol.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await scaamsApi.post(
        '/api/v1/invitations/accept',
        {
          token: token.trim(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          password,
        },
        false,
      );
      setAccepted(true);
    } catch (err) {
      setError(
        err instanceof ScaamsApiError
          ? err.message
          : 'Failed to accept invitation.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (accepted) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#14532D] flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#15803D] shrink-0" />
          <div>
            <p className="font-medium">Account onboarded</p>
            <p className="text-xs mt-1">
              Your institutional membership is now active. Sign in with your email and new password.
            </p>
          </div>
        </div>
        <Link href="/login">
          <Button variant="primary" size="lg" className="w-full">
            Proceed to sign in
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleAccept} className="space-y-4">
      {error && <ErrorAlert message={error} />}

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <TextInput
            label="Invitation token"
            placeholder="Paste invitation token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            monospace
            required
          />
        </div>
        <Button
          variant="secondary"
          loading={loadingPreview}
          onClick={() => inspectInvitation(token)}
        >
          Validate
        </Button>
      </div>

      {preview && (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#0F172A]">
              {preview.institution?.name ?? 'Invited institution'}
            </span>
            <StatusBadge value={preview.intendedRole} tone="primary" />
          </div>
          <p className="text-[#475569]">Account email: {preview.email}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <TextInput
          label="First name"
          placeholder="First name"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          required
        />
        <TextInput
          label="Last name"
          placeholder="Last name"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          required
        />
      </div>

      <TextInput
        label="Set password"
        type="password"
        placeholder="At least 10 characters"
        hint="Uppercase, lowercase, digit, and symbol required."
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />

      <Button
        type="submit"
        variant="primary"
        size="lg"
        loading={submitting}
        icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
        className="w-full"
      >
        Activate membership
      </Button>

      <div className="text-center text-xs">
        <Link href="/login" className="text-[#475569] hover:text-[#0F172A] hover:underline">
          Already onboarded? Sign in
        </Link>
      </div>
    </form>
  );
}

export default function AcceptInvitationPage() {
  return (
    <AuthSplitLayout
      title="Accept institutional invitation"
      subtitle="Join your college workspace with role-scoped credentials."
    >
      <Suspense fallback={<p className="text-sm text-[#475569]">Loading onboarding…</p>}>
        <AcceptInvitationContent />
      </Suspense>
    </AuthSplitLayout>
  );
}
