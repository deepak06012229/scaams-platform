import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  CurrentUserMePayload,
  HealthReadinessPayload,
  WebLoginResponsePayload,
} from '@scaams/shared-types';

export interface ScaamsApiClientConfig {
  baseUrl: string;
  authMode: 'cookie' | 'bearer';
  getAccessToken?: () => string | null | Promise<string | null>;
  getInstitutionId?: () => string | null;
  getCsrfToken?: () => string | null;
  onRefreshToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export class ScaamsApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorResponse['error']['details'];
  public readonly requestId?: string;

  constructor(status: number, payload: ApiErrorResponse) {
    super(payload.error.message);
    this.name = 'ScaamsApiError';
    this.status = status;
    this.code = payload.error.code;
    this.details = payload.error.details;
    this.requestId = payload.meta?.requestId;
  }
}

export class ScaamsApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly config: ScaamsApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  public async request<T>(
    path: string,
    init: RequestInit = {},
    allowRefresh = true,
  ): Promise<ApiSuccessResponse<T>> {
    const headers = new Headers(init.headers ?? {});
    if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    const institutionId = this.config.getInstitutionId?.();
    if (institutionId && !headers.has('x-institution-id')) {
      headers.set('x-institution-id', institutionId);
    }

    if (this.config.authMode === 'bearer' && this.config.getAccessToken) {
      const token = await this.config.getAccessToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } else if (this.config.authMode === 'cookie') {
      const method = (init.method ?? 'GET').toUpperCase();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        const csrf = this.config.getCsrfToken?.();
        if (csrf) {
          headers.set('x-csrf-token', csrf);
        }
      }
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: this.config.authMode === 'cookie' ? 'include' : init.credentials,
    });

    const isAuthExchangeRoute =
      path.startsWith('/api/v1/auth/login') ||
      path.startsWith('/api/v1/auth/refresh') ||
      path.startsWith('/api/v1/auth/mfa/challenge');

    if (
      response.status === 401 &&
      allowRefresh &&
      !isAuthExchangeRoute &&
      this.config.onRefreshToken
    ) {
      const refreshed = await this.config.onRefreshToken();
      if (refreshed || this.config.authMode === 'cookie') {
        return this.request<T>(path, init, false);
      }
    }

    const body = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
    if (!response.ok || !body.success) {
      throw new ScaamsApiError(response.status, body as ApiErrorResponse);
    }
    return body;
  }

  public get<T>(path: string, allowRefresh = true): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { method: 'GET' }, allowRefresh);
  }

  public post<T>(
    path: string,
    payload?: unknown,
    allowRefresh = true,
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(
      path,
      {
        method: 'POST',
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
      },
      allowRefresh,
    );
  }

  public put<T>(
    path: string,
    payload?: unknown,
    allowRefresh = true,
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(
      path,
      {
        method: 'PUT',
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
      },
      allowRefresh,
    );
  }

  public patch<T>(
    path: string,
    payload?: unknown,
    allowRefresh = true,
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(
      path,
      {
        method: 'PATCH',
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
      },
      allowRefresh,
    );
  }

  public del<T>(path: string, allowRefresh = true): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { method: 'DELETE' }, allowRefresh);
  }

  public login(payload: {
    email: string;
    password: string;
    platform?: 'WEB' | 'ANDROID' | 'IOS';
    institutionId?: string;
    deviceIdentifier?: string;
    deviceName?: string;
  }): Promise<ApiSuccessResponse<WebLoginResponsePayload>> {
    return this.post<WebLoginResponsePayload>(
      '/api/v1/auth/login',
      { platform: 'WEB', ...payload },
      false,
    );
  }

  public completeMfaChallenge(payload: {
    mfaChallengeToken: string;
    totpCode?: string;
    backupCode?: string;
    platform?: 'WEB' | 'ANDROID' | 'IOS';
    institutionId?: string;
  }): Promise<ApiSuccessResponse<WebLoginResponsePayload>> {
    return this.post<WebLoginResponsePayload>(
      '/api/v1/auth/mfa/challenge',
      { platform: 'WEB', ...payload },
      false,
    );
  }

  public refresh(refreshToken?: string): Promise<ApiSuccessResponse<{ refreshed?: boolean; expiresAt: string; csrfToken?: string }>> {
    return this.post(
      '/api/v1/auth/refresh',
      refreshToken ? { refreshToken } : {},
      false,
    );
  }

  public logout(): Promise<ApiSuccessResponse<{ revoked: boolean }>> {
    return this.post('/api/v1/auth/logout', {});
  }

  public logoutAll(includeCurrent = true): Promise<ApiSuccessResponse<{ revokedCount: number }>> {
    return this.post('/api/v1/auth/logout-all', { includeCurrent });
  }

  public switchInstitution(institutionId: string): Promise<
    ApiSuccessResponse<{
      activeInstitutionId: string;
      roles: string[];
      permissions: string[];
      accessToken?: string;
    }>
  > {
    return this.post('/api/v1/auth/switch-institution', { institutionId });
  }

  public forgotPassword(email: string): Promise<ApiSuccessResponse<{ message: string }>> {
    return this.post('/api/v1/auth/forgot-password', { email }, false);
  }

  public resetPassword(payload: {
    token: string;
    newPassword: string;
  }): Promise<ApiSuccessResponse<{ message: string }>> {
    return this.post('/api/v1/auth/reset-password', payload, false);
  }

  public verifyEmail(token: string): Promise<ApiSuccessResponse<{ verified: boolean }>> {
    return this.post('/api/v1/auth/verify-email', { token }, false);
  }

  public getMe(): Promise<ApiSuccessResponse<CurrentUserMePayload>> {
    return this.get<CurrentUserMePayload>('/api/v1/users/me');
  }

  public healthLive(): Promise<ApiSuccessResponse<{ status: string; timestamp: string }>> {
    return this.request('/api/v1/health/live', { method: 'GET' }, false);
  }

  public healthReady(): Promise<ApiSuccessResponse<HealthReadinessPayload>> {
    return this.request('/api/v1/health/ready', { method: 'GET' }, false);
  }
}
