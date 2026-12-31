'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BookOpenCheck,
  Building2,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { scaamsApi } from '@/lib/api';

export default function HomePage() {
  const { user, loading } = useAuth();
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>(
    'checking',
  );

  useEffect(() => {
    scaamsApi
      .healthLive()
      .then(() => setApiStatus('online'))
      .catch(() => setApiStatus('offline'));
  }, []);

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A8A] text-white text-sm font-semibold">
              SC
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight">
                SCAAMS 2.0
              </span>
              <span className="ml-2 text-xs text-[#64748B]">by EditoLabs</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusBadge
              value={apiStatus === 'online' ? 'API LIVE' : apiStatus === 'checking' ? 'CHECKING API' : 'API OFFLINE'}
              tone={apiStatus === 'online' ? 'teal' : apiStatus === 'checking' ? 'neutral' : 'danger'}
            />
            {!loading && user ? (
              <Link href="/dashboard">
                <Button variant="primary" size="sm">
                  Open workspace
                </Button>
              </Link>
            ) : (
              <Link href="/login">
                <Button variant="primary" size="sm">
                  Sign in
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.25fr_0.9fr] lg:items-start">
          <section className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#1E3A8A]">
              <Building2 className="h-3.5 w-3.5 text-[#0D9488]" />
              <span>Multi-Tenant Academic Governance SaaS</span>
            </div>

            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              One verifiable ledger for campus attendance, coursework, and examination results.
            </h1>

            <p className="max-w-[60ch] text-base leading-relaxed text-[#475569]">
              Built for engineering colleges and autonomous institutions. Role-scoped access connects students, parents, faculty, HODs, Principals, and platform operators on a single `/api/v1` contract.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {!loading && user ? (
                <Link href="/dashboard">
                  <Button variant="primary" size="lg">
                    Continue to workspace ({user.firstName})
                  </Button>
                </Link>
              ) : (
                <Link href="/login">
                  <Button variant="primary" size="lg">
                    Sign in to institution portal
                  </Button>
                </Link>
              )}
              <Link href="/invitations/accept">
                <Button variant="secondary" size="lg">
                  Accept onboarding invite
                </Button>
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <span className="text-sm font-semibold text-[#0F172A]">
                Verified capabilities live on API v1
              </span>
              <span className="font-mono-code text-xs text-[#64748B]">
                Phase 0–3 Ready
              </span>
            </div>

            <ul className="space-y-3 text-sm text-[#475569]">
              <li className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 text-[#1E3A8A] shrink-0" />
                <span>
                  Cookie + CSRF authentication, optional TOTP MFA, session management, and tenant switching
                </span>
              </li>
              <li className="flex items-start gap-3">
                <ClipboardCheck className="mt-0.5 h-4 w-4 text-[#0D9488] shrink-0" />
                <span>
                  Dynamic HMAC-signed QR lecture attendance with device, GPS, Wi-Fi risk signals & G4 corrections
                </span>
              </li>
              <li className="flex items-start gap-3">
                <BookOpenCheck className="mt-0.5 h-4 w-4 text-[#1E3A8A] shrink-0" />
                <span>
                  Versioned assignments, MinIO malware-scanned files, and syllabus completion tracking
                </span>
              </li>
              <li className="flex items-start gap-3">
                <GraduationCap className="mt-0.5 h-4 w-4 text-[#0D9488] shrink-0" />
                <span>
                  Maker-checker result approvals, Principal-signed grading formulas, and parent visibility controls
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Activity className="mt-0.5 h-4 w-4 text-[#475569] shrink-0" />
                <span>
                  Role-isolated operational dashboards tailored for Student, Parent, Teacher, HOD, and Principal
                </span>
              </li>
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
