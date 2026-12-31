'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { InstitutionRoleName } from '@scaams/constants';
import type {
  CurrentUserMePayload,
  MfaPendingLoginPayload,
  WebLoginResponsePayload,
} from '@scaams/shared-types';
import {
  scaamsApi,
  ScaamsApiError,
  setApiInstitutionContext,
  setApiSessionExpiredHandler,
} from '@/lib/api';

const ACTIVE_ROLE_STORAGE_KEY = 'scaams.active_role';

export type ActivePersonaRole = InstitutionRoleName | 'PLATFORM_ADMIN';

interface AuthContextValue {
  user: CurrentUserMePayload | null;
  activeRole: ActivePersonaRole | null;
  loading: boolean;
  error: string | null;
  refreshUser: () => Promise<CurrentUserMePayload | null>;
  login: (input: {
    email: string;
    password: string;
    institutionId?: string;
  }) => Promise<WebLoginResponsePayload>;
  completeMfaChallenge: (input: {
    mfaChallengeToken: string;
    totpCode?: string;
    backupCode?: string;
  }) => Promise<WebLoginResponsePayload>;
  switchInstitution: (institutionId: string) => Promise<void>;
  setActiveRole: (role: ActivePersonaRole) => void;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveDefaultRole(
  me: CurrentUserMePayload,
  storedRole: string | null,
): ActivePersonaRole | null {
  const available: ActivePersonaRole[] = [...me.roles];
  if (me.platformRoles.includes('PLATFORM_ADMIN')) {
    available.push('PLATFORM_ADMIN');
  }
  if (available.length === 0) {
    return null;
  }
  if (storedRole && (available as string[]).includes(storedRole)) {
    return storedRole as ActivePersonaRole;
  }
  const priority: ActivePersonaRole[] = [
    'PRINCIPAL',
    'HOD',
    'TEACHER',
    'STUDENT',
    'PARENT',
    'PLATFORM_ADMIN',
  ];
  for (const role of priority) {
    if (available.includes(role)) {
      return role;
    }
  }
  return available[0] ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUserMePayload | null>(null);
  const [activeRole, setActiveRoleState] = useState<ActivePersonaRole | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const syncUserState = useCallback((me: CurrentUserMePayload | null) => {
    setUser(me);
    setApiInstitutionContext(me?.activeInstitutionId ?? null);
    if (!me) {
      setActiveRoleState(null);
      return;
    }
    const stored =
      typeof window !== 'undefined'
        ? window.sessionStorage.getItem(ACTIVE_ROLE_STORAGE_KEY)
        : null;
    const nextRole = resolveDefaultRole(me, stored);
    setActiveRoleState(nextRole);
  }, []);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await scaamsApi.getMe();
      syncUserState(res.data);
      return res.data;
    } catch (err) {
      if (err instanceof ScaamsApiError && err.status === 401) {
        syncUserState(null);
        return null;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach SCAAMS API server',
      );
      syncUserState(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [syncUserState]);

  useEffect(() => {
    setApiSessionExpiredHandler(() => {
      syncUserState(null);
    });
    void refreshUser();
    return () => {
      setApiSessionExpiredHandler(null);
    };
  }, [refreshUser, syncUserState]);

  const login = useCallback(
    async (input: {
      email: string;
      password: string;
      institutionId?: string;
    }) => {
      const res = await scaamsApi.login({
        email: input.email,
        password: input.password,
        platform: 'WEB',
        institutionId: input.institutionId,
      });
      if (!res.data.mfaRequired) {
        setApiInstitutionContext(res.data.activeInstitutionId ?? null);
        await refreshUser();
      }
      return res.data;
    },
    [refreshUser],
  );

  const completeMfaChallenge = useCallback(
    async (input: {
      mfaChallengeToken: string;
      totpCode?: string;
      backupCode?: string;
    }) => {
      const res = await scaamsApi.completeMfaChallenge({
        mfaChallengeToken: input.mfaChallengeToken,
        totpCode: input.totpCode,
        backupCode: input.backupCode,
        platform: 'WEB',
      });
      if (!res.data.mfaRequired) {
        setApiInstitutionContext(res.data.activeInstitutionId ?? null);
        await refreshUser();
      }
      return res.data;
    },
    [refreshUser],
  );

  const switchInstitution = useCallback(
    async (institutionId: string) => {
      await scaamsApi.switchInstitution(institutionId);
      setApiInstitutionContext(institutionId);
      await refreshUser();
    },
    [refreshUser],
  );

  const setActiveRole = useCallback((role: ActivePersonaRole) => {
    setActiveRoleState(role);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, role);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await scaamsApi.logout();
    } catch {
      // Clear local state cleanly even if session already expired server-side
    } finally {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(ACTIVE_ROLE_STORAGE_KEY);
      }
      syncUserState(null);
    }
  }, [syncUserState]);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      return (user.permissions as string[]).includes(permission);
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      activeRole,
      loading,
      error,
      refreshUser,
      login,
      completeMfaChallenge,
      switchInstitution,
      setActiveRole,
      logout,
      hasPermission,
    }),
    [
      user,
      activeRole,
      loading,
      error,
      refreshUser,
      login,
      completeMfaChallenge,
      switchInstitution,
      setActiveRole,
      logout,
      hasPermission,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

export type { MfaPendingLoginPayload };
