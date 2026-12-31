import { ScaamsApiClient, ScaamsApiError } from '@scaams/api-client';
import { COOKIE_NAMES } from '@scaams/constants';

export { ScaamsApiError };

let currentInstitutionId: string | null = null;
let sessionExpiredHandler: (() => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setApiInstitutionContext(institutionId: string | null): void {
  currentInstitutionId = institutionId;
}

export function setApiSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

export function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const encodedName = encodeURIComponent(name);
  const cookies = document.cookie.split(';');
  for (const part of cookies) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${encodedName}=`)) {
      return decodeURIComponent(trimmed.slice(encodedName.length + 1));
    }
  }
  return null;
}

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');

export const scaamsApi = new ScaamsApiClient({
  baseUrl: apiBaseUrl,
  authMode: 'cookie',
  getInstitutionId: () => currentInstitutionId,
  getCsrfToken: () => readBrowserCookie(COOKIE_NAMES.CSRF_TOKEN),
  onRefreshToken: async () => {
    if (typeof window === 'undefined') {
      return null;
    }
    if (!refreshPromise) {
      refreshPromise = (async () => {
        try {
          const csrf = readBrowserCookie(COOKIE_NAMES.CSRF_TOKEN);
          const response = await fetch(`${apiBaseUrl}/api/v1/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(csrf ? { 'x-csrf-token': csrf } : {}),
            },
            body: JSON.stringify({}),
          });
          if (!response.ok) {
            sessionExpiredHandler?.();
            return null;
          }
          const json = (await response.json()) as {
            success?: boolean;
            data?: { csrfToken?: string };
          };
          if (!json.success) {
            sessionExpiredHandler?.();
            return null;
          }
          return json.data?.csrfToken ?? 'refreshed';
        } catch {
          sessionExpiredHandler?.();
          return null;
        } finally {
          refreshPromise = null;
        }
      })();
    }
    return refreshPromise;
  },
});

export function buildQueryString(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}
