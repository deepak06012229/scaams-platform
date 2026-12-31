'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { changePasswordFormSchema } from '@scaams/validation';
import { KeyRound, Laptop, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { TextInput } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/state-panel';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { scaamsApi, ScaamsApiError } from '@/lib/api';

export default function SecurityPage() {
  const { user, refreshUser } = useAuth();
  const [sessions, setSessions] = useState<any[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdErr, setPwdErr] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  const [mfaSetupData, setMfaSetupData] = useState<{
    otpauthUri: string;
    manualSecret?: string;
    backupCodes: string[];
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disablePwd, setDisablePwd] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);
  const [mfaErr, setMfaErr] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await scaamsApi.get<any[]>('/api/v1/auth/sessions');
      setSessions(Array.isArray(res.data) ? res.data : []);
    } catch {
      setSessions([]);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwdMsg(null);
    setPwdErr(null);
    const parsed = changePasswordFormSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setPwdErr(parsed.error.issues[0]?.message ?? 'Invalid password details');
      return;
    }
    setSavingPwd(true);
    try {
      await scaamsApi.post('/api/v1/auth/change-password', {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      });
      setPwdMsg('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refreshUser();
      await loadSessions();
    } catch (err) {
      setPwdErr(
        err instanceof ScaamsApiError ? err.message : 'Unable to change password.',
      );
    } finally {
      setSavingPwd(false);
    }
  }

  async function startMfaSetup() {
    setMfaErr(null);
    setMfaMsg(null);
    setMfaBusy(true);
    try {
      const res = await scaamsApi.post<any>('/api/v1/auth/mfa/setup', {});
      setMfaSetupData(res.data);
    } catch (err) {
      setMfaErr(
        err instanceof ScaamsApiError ? err.message : 'Unable to start MFA setup.',
      );
    } finally {
      setMfaBusy(false);
    }
  }

  async function confirmMfaSetup(e: FormEvent) {
    e.preventDefault();
    setMfaErr(null);
    setMfaBusy(true);
    try {
      await scaamsApi.post('/api/v1/auth/mfa/verify-setup', {
        code: totpCode.trim(),
      });
      setMfaMsg('Two-factor authentication is now enabled.');
      setMfaSetupData(null);
      setTotpCode('');
      await refreshUser();
    } catch (err) {
      setMfaErr(
        err instanceof ScaamsApiError ? err.message : 'Invalid TOTP verification code.',
      );
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleDisableMfa(e: FormEvent) {
    e.preventDefault();
    setMfaErr(null);
    setMfaBusy(true);
    try {
      await scaamsApi.post('/api/v1/auth/mfa/disable', {
        currentPassword: disablePwd,
        totpCode: disableCode.trim(),
      });
      setMfaMsg('Two-factor authentication disabled.');
      setDisablePwd('');
      setDisableCode('');
      await refreshUser();
    } catch (err) {
      setMfaErr(
        err instanceof ScaamsApiError ? err.message : 'Unable to disable MFA.',
      );
    } finally {
      setMfaBusy(false);
    }
  }

  async function revokeRemoteSession(id: string) {
    try {
      await scaamsApi.del(`/api/v1/auth/sessions/${id}`);
      await loadSessions();
    } catch {
      // Ignore already revoked
    }
  }

  return (
    <AppShell
      title="Security, MFA & Active Sessions"
      description="Manage credentials, TOTP two-factor enrollment, backup codes, and active devices."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Password Change */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#1E3A8A]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Change password
            </h2>
          </div>
          <form onSubmit={handleChangePassword} className="space-y-3">
            {pwdErr && <ErrorAlert message={pwdErr} />}
            {pwdMsg && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#15803D]">
                {pwdMsg}
              </p>
            )}
            <TextInput
              label="Current password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <TextInput
              label="New password"
              type="password"
              hint="10–128 chars with upper, lower, digit, and symbol."
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <TextInput
              label="Confirm new password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <Button type="submit" variant="primary" loading={savingPwd}>
              Save password
            </Button>
          </form>
        </section>

        {/* TOTP MFA Management */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Two-factor authentication (TOTP)
              </h2>
            </div>
            <StatusBadge
              value={user?.mfaEnabled ? 'ENABLED' : 'NOT ENABLED'}
              tone={user?.mfaEnabled ? 'teal' : 'neutral'}
            />
          </div>

          {mfaErr && <ErrorAlert message={mfaErr} />}
          {mfaMsg && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#15803D]">
              {mfaMsg}
            </p>
          )}

          {!user?.mfaEnabled ? (
            !mfaSetupData ? (
              <div className="space-y-3">
                <p className="text-xs text-[#475569]">
                  Add an authenticator app (Google Authenticator, 1Password, Authy) to protect privileged approvals and sessions.
                </p>
                <Button
                  variant="accent"
                  loading={mfaBusy}
                  onClick={startMfaSetup}
                  icon={<KeyRound className="h-4 w-4" />}
                >
                  Begin MFA enrollment
                </Button>
              </div>
            ) : (
              <form onSubmit={confirmMfaSetup} className="space-y-3">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2 text-xs">
                  <p className="font-medium text-[#0F172A]">
                    1. Add this URI to your authenticator app:
                  </p>
                  <p className="font-mono-code break-all text-[11px] bg-white border border-[#E2E8F0] p-2 rounded">
                    {mfaSetupData.otpauthUri}
                  </p>
                  <p className="font-medium text-[#0F172A] pt-1">
                    2. Save single-use backup recovery codes:
                  </p>
                  <div className="grid grid-cols-2 gap-1 font-mono-code text-[11px]">
                    {mfaSetupData.backupCodes.map((c) => (
                      <span
                        key={c}
                        className="rounded bg-white border border-[#E2E8F0] px-2 py-1"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                <TextInput
                  label="Confirm 6-digit authenticator code"
                  placeholder="123456"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  monospace
                  required
                />
                <Button type="submit" variant="primary" loading={mfaBusy}>
                  Verify and activate MFA
                </Button>
              </form>
            )
          ) : (
            <form onSubmit={handleDisableMfa} className="space-y-3">
              <p className="text-xs text-[#475569]">
                MFA is protecting your account. Confirm your password and a current 6-digit code to disable it.
              </p>
              <TextInput
                label="Current password"
                type="password"
                value={disablePwd}
                onChange={(e) => setDisablePwd(e.target.value)}
                required
              />
              <TextInput
                label="6-digit authenticator code"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                monospace
                required
              />
              <Button type="submit" variant="danger" loading={mfaBusy}>
                Disable MFA
              </Button>
            </form>
          )}
        </section>
      </div>

      {/* Sessions Table */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Laptop className="h-4 w-4 text-[#1E3A8A]" />
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Active login sessions
          </h2>
        </div>
        <DataTable
          loading={loadingSessions}
          columns={[
            {
              key: 'platform',
              header: 'Platform & Client',
              render: (s: any) => (
                <div>
                  <div className="font-medium">{s.platform}</div>
                  <div className="text-xs text-[#64748B] truncate max-w-[320px]">
                    {s.userAgent ?? 'Browser session'}
                  </div>
                </div>
              ),
            },
            {
              key: 'ip',
              header: 'IP Address',
              render: (s: any) => (
                <span className="font-mono-code text-xs">{s.ipAddress ?? '—'}</span>
              ),
            },
            {
              key: 'expires',
              header: 'Expires',
              render: (s: any) =>
                s.expiresAt ? new Date(s.expiresAt).toLocaleString() : '—',
            },
            {
              key: 'action',
              header: 'Revoke',
              align: 'right',
              render: (s: any) => (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => revokeRemoteSession(s.id)}
                  icon={<Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" />}
                >
                  Revoke
                </Button>
              ),
            },
          ]}
          rows={sessions}
          rowKey={(s: any) => s.id}
        />
      </section>
    </AppShell>
  );
}
