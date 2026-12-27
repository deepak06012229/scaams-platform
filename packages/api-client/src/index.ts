import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  HealthReadinessPayload,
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

    if (response.status === 401 && allowRefresh && this.config.onRefreshToken) {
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

  public healthLive(): Promise<ApiSuccessResponse<{ status: string; timestamp: string }>> {
    return this.request('/api/v1/health/live', { method: 'GET' }, false);
  }

  public healthReady(): Promise<ApiSuccessResponse<HealthReadinessPayload>> {
    return this.request('/api/v1/health/ready', { method: 'GET' }, false);
  }
}
