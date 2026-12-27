import 'dotenv/config';
import crypto from 'node:crypto';
import * as argon2 from '@node-rs/argon2';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client';

function uuidV7(): string {
  const bytes = crypto.randomBytes(16);
  const nowMs = BigInt(Date.now());
  bytes[0] = Number((nowMs >> 40n) & 0xffn);
  bytes[1] = Number((nowMs >> 32n) & 0xffn);
  bytes[2] = Number((nowMs >> 24n) & 0xffn);
  bytes[3] = Number((nowMs >> 16n) & 0xffn);
  bytes[4] = Number((nowMs >> 8n) & 0xffn);
  bytes[5] = Number(nowMs & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = bytes.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

async function seedSubscriptionPlans(prisma: PrismaClient): Promise<void> {
  const plans = [
    {
      code: 'FREE_TRIAL',
      name: '30-Day Institutional Trial',
      description: 'Full core SCAAMS evaluation plan for onboarding one campus.',
      tier: 'FREE_TRIAL' as const,
      maxStudents: 300,
      maxStaff: 40,
      maxStorageMb: 2048,
      entitlements: {
        qrAttendance: true,
        parentPortal: true,
        analyticsAdvanced: false,
        customDomain: false,
      },
    },
    {
      code: 'STARTER',
      name: 'Department / Small College Starter',
      description: 'Core attendance, assignments, resources, and parent monitoring.',
      tier: 'STARTER' as const,
      maxStudents: 750,
      maxStaff: 80,
      maxStorageMb: 10240,
      entitlements: {
        qrAttendance: true,
        parentPortal: true,
        analyticsAdvanced: false,
        customDomain: false,
      },
    },
    {
      code: 'STANDARD',
      name: 'Full Engineering Campus',
      description: 'Complete multi-department governance, exams, results, and analytics.',
      tier: 'STANDARD' as const,
      maxStudents: 3000,
      maxStaff: 300,
      maxStorageMb: 51200,
      entitlements: {
        qrAttendance: true,
        parentPortal: true,
        analyticsAdvanced: true,
        customDomain: true,
      },
    },
    {
      code: 'ENTERPRISE',
      name: 'University / Autonomous Group',
      description: 'Multi-campus deployment with dedicated SLA, retention, and custom SSO.',
      tier: 'ENTERPRISE' as const,
      maxStudents: 25000,
      maxStaff: 2500,
      maxStorageMb: 512000,
      entitlements: {
        qrAttendance: true,
        parentPortal: true,
        analyticsAdvanced: true,
        customDomain: true,
        sso: true,
      },
    },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        description: plan.description,
        tier: plan.tier,
        maxStudents: plan.maxStudents,
        maxStaff: plan.maxStaff,
        maxStorageMb: plan.maxStorageMb,
        entitlements: plan.entitlements,
        isActive: true,
      },
      create: {
        id: uuidV7(),
        ...plan,
        isActive: true,
      },
    });
  }
}

async function seedOptionalPlatformAdmin(prisma: PrismaClient): Promise<boolean> {
  const emailRaw = process.env.SEED_PLATFORM_ADMIN_EMAIL?.trim();
  const password = process.env.SEED_PLATFORM_ADMIN_PASSWORD;
  if (!emailRaw || !password) {
    return false;
  }

  const email = emailRaw.toLowerCase();
  const existing = await prisma.user.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
      deletedAt: null,
    },
  });

  const passwordHash = await argon2.hash(password, {
    algorithm: argon2.Algorithm.Argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  if (!existing) {
    const userId = uuidV7();
    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          id: userId,
          email,
          emailVerifiedAt: new Date(),
          passwordHash,
          firstName: 'Platform',
          lastName: 'Administrator',
          accountStatus: 'ACTIVE',
        },
      });
      await tx.platformRoleAssignment.create({
        data: {
          id: uuidV7(),
          userId,
          role: 'PLATFORM_ADMIN',
          isActive: true,
        },
      });
      await tx.auditLog.create({
        data: {
          id: uuidV7(),
          actorUserId: userId,
          actorType: 'SYSTEM_JOB',
          action: 'SEED_PLATFORM_ADMIN_BOOTSTRAPPED',
          entityType: 'User',
          entityId: userId,
          newValues: { email, role: 'PLATFORM_ADMIN' },
        },
      });
    });
    return true;
  }

  const existingRole = await prisma.platformRoleAssignment.findFirst({
    where: { userId: existing.id, role: 'PLATFORM_ADMIN' },
  });
  if (!existingRole) {
    await prisma.platformRoleAssignment.create({
      data: {
        id: uuidV7(),
        userId: existing.id,
        role: 'PLATFORM_ADMIN',
        isActive: true,
      },
    });
  }
  return true;
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run seed');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    await seedSubscriptionPlans(prisma);
    const adminSeeded = await seedOptionalPlatformAdmin(prisma);
    console.log(
      JSON.stringify({
        seededPlans: 4,
        platformAdminBootstrapped: adminSeeded,
      }),
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void main();
