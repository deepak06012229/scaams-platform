'use client';

import type { ReactNode } from 'react';
import { ShieldCheck, Building2, Layers, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';

export function AuthSplitLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr] bg-[#F4F6FA]">
      {/* Left Institutional Ledger Panel */}
      <aside className="hidden lg:flex flex-col justify-between bg-[#0F172A] text-[#F8FAFC] p-10 xl:p-14 border-r border-[#1E293B]">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-3 text-white focus:outline-none"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1E3A8A] border border-blue-400/30 font-semibold tracking-tight">
              SC
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight">
                SCAAMS 2.0
              </div>
              <div className="text-xs text-slate-400">
                EditoLabs Academic Governance Platform
              </div>
            </div>
          </Link>

          <div className="mt-14 max-w-[46ch] space-y-5">
            <h2 className="text-3xl font-semibold tracking-tight leading-tight text-white">
              Structured academic operations across attendance, curriculum, and verified results.
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Every session is tenant-scoped, permission-verified server-side, and audited across institutional departments without splitting web or mobile workflows.
            </p>
          </div>

          <div className="mt-10 grid gap-4 max-w-[46ch]">
            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <Building2 className="mt-0.5 h-5 w-5 text-[#14B8A6] shrink-0" />
              <div>
                <div className="text-sm font-medium text-white">
                  Multi-institution isolation
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Switch active campus memberships seamlessly inside a single verified session.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-[#14B8A6] shrink-0" />
              <div>
                <div className="text-sm font-medium text-white">
                  Cookie + CSRF + optional MFA protection
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  HttpOnly session rotation with TOTP verification and recovery backup codes.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <Layers className="mt-0.5 h-5 w-5 text-[#14B8A6] shrink-0" />
              <div>
                <div className="text-sm font-medium text-white">
                  Maker-checker academic approvals
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Department HOD reviews and Principal sign-off enforce integrity across every grading batch.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <CheckCircle2 className="h-4 w-4 text-[#14B8A6]" />
          <span>Shared NestJS API v1 contract with Android & Web clients</span>
        </div>
      </aside>

      {/* Right Interactive Form Column */}
      <main className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-[440px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A8A] text-white text-sm font-semibold">
              SC
            </div>
            <div>
              <div className="text-sm font-semibold text-[#0F172A]">
                SCAAMS 2.0
              </div>
              <div className="text-xs text-[#64748B]">EditoLabs</div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8">
            <div className="mb-6 space-y-1.5">
              <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
                {title}
              </h1>
              <p className="text-sm text-[#475569]">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
