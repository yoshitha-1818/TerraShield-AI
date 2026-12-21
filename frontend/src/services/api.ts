import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import type {
  AssessmentGeoJson,
  AssessmentListResponse,
  AssessmentRecord,
  BenchmarkResponse,
  HealthResponse,
  InferenceResponse,
  ModelsStatusResponse,
  OpenApiRouteItem,
  OpenApiSummary,
} from '../types/api';

export const DEFAULT_API_BASE = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

const STORAGE_KEY = 'terrashield_api_url';
let useSameOriginProxy = false;

export function isUsingSameOriginProxy(): boolean {
  return useSameOriginProxy;
}

export function getApiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved.trim()) {
      const normalized = saved.trim().replace(/\/+$/, '');
      // Avoid Windows IPv6 ::1 stall when localhost:8000 was cached previously
      if (normalized === 'http://localhost:8000') {
        localStorage.setItem(STORAGE_KEY, DEFAULT_API_BASE);
        return DEFAULT_API_BASE;
      }
      return normalized;
    }
  } catch {
    // Ignore storage read restrictions
  }
  return DEFAULT_API_BASE;
}

export function setApiBaseUrl(url: string): string {
  useSameOriginProxy = false;
  const clean = url.trim().replace(/\/+$/, '') || DEFAULT_API_BASE;
  try {
    localStorage.setItem(STORAGE_KEY, clean);
  } catch {
    // Ignore storage write restrictions
  }
  return clean;
}

export function resolveApiUrl(pathOrUrl: string, baseUrl?: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  if (baseUrl === '' || (baseUrl === undefined && useSameOriginProxy)) {
    return cleanPath;
  }
  const effectiveBase = baseUrl !== undefined ? baseUrl.replace(/\/+$/, '') : getApiBaseUrl();
  return `${effectiveBase}${cleanPath}`;
}

function extractErrorDetail(payload: unknown): string | null {
  if (!payload) return null;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (trimmed && !trimmed.startsWith('<')) return trimmed.slice(0, 280);
    return null;
  }
  if (typeof payload === 'object' && 'detail' in payload) {
    const detail = (payload as { detail: unknown }).detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail.trim();
    }
    if (Array.isArray(detail)) {
      const msgs = detail
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') {
            const loc = Array.isArray((item as { loc?: unknown }).loc)
              ? (item as { loc: unknown[] }).loc.slice(1).join('.')
              : '';
            const msg = 'msg' in item ? String((item as { msg: unknown }).msg) : JSON.stringify(item);
            return loc ? `${loc}: ${msg}` : msg;
          }
          return String(item);
        })
        .filter(Boolean);
      if (msgs.length > 0) return msgs.join('; ');
    }
    if (detail && typeof detail === 'object' && 'message' in detail) {
      return String((detail as { message: unknown }).message);
    }
  }
  if (typeof payload === 'object' && 'message' in payload) {
    return String((payload as { message: unknown }).message);
  }
  return null;
}

export function formatAxiosError(err: unknown, targetBase: string): Error {
  if (axios.isAxiosError(err)) {
    const axErr = err as AxiosError;
    if (axErr.code === 'ECONNABORTED' || axErr.message.toLowerCase().includes('timeout')) {
      return new Error(`Request timed out while waiting for ${targetBase}.`);
    }
    if (axErr.response) {
      const status = axErr.response.status;
      const detail = extractErrorDetail(axErr.response.data);
      if (!detail && (status === 502 || status === 504)) {
        return new Error(
          `HTTP ${status}: Backend proxy could not reach the FastAPI server (${targetBase}). Ensure uvicorn is running.`
        );
      }
      return new Error(
        detail ? `HTTP ${status}: ${detail}` : `Request failed with HTTP ${status}.`
      );
    }
    return new Error(
      `Failed to fetch from ${targetBase}. Verify the FastAPI server is running on http://127.0.0.1:8000.`
    );
  }
  if (err instanceof Error) return err;
  return new Error('Unexpected backend communication error.');
}

const apiClient = axios.create({
  timeout: 15000,
  withCredentials: true,
});

const CSRF_COOKIE_NAME = 'terrashield_csrf_token';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const OTP_SESSION_HEADER_NAME = 'X-OTP-Session';

let inMemoryAccessToken: string | null = null;
let inMemoryOtpSessionToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setSessionAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function setOtpSessionToken(token: string | null): void {
  inMemoryOtpSessionToken = token;
}

export function registerUnauthorizedHandler(handler: () => void): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

apiClient.interceptors.request.use((config) => {
  const method = (config.method || 'get').toUpperCase();
  const headers = config.headers ?? {};

  if (inMemoryAccessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  if (inMemoryOtpSessionToken && !headers[OTP_SESSION_HEADER_NAME]) {
    headers[OTP_SESSION_HEADER_NAME] = inMemoryOtpSessionToken;
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = readBrowserCookie(CSRF_COOKIE_NAME);
    if (csrf && !headers[CSRF_HEADER_NAME]) {
      headers[CSRF_HEADER_NAME] = csrf;
    }
  }

  config.headers = headers;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const reqUrl = String(error.config?.url || '');
      const isCredentialSubmission =
        reqUrl.includes('/api/auth/login') ||
        reqUrl.includes('/api/auth/send-otp') ||
        reqUrl.includes('/api/auth/register') ||
        reqUrl.includes('/api/auth/verify-otp') ||
        reqUrl.includes('/api/auth/resend-otp');
      if (!isCredentialSubmission) {
        inMemoryAccessToken = null;
        if (unauthorizedHandler) {
          unauthorizedHandler();
        }
      }
    }
    return Promise.reject(error);
  }
);

export async function requestWithProxyFallback<T>(
  path: string,
  config: AxiosRequestConfig & { baseOverride?: string } = {}
): Promise<T> {
  const { baseOverride, ...axiosCfg } = config;
  const effectiveBase =
    baseOverride !== undefined
      ? baseOverride.replace(/\/+$/, '')
      : useSameOriginProxy
        ? ''
        : getApiBaseUrl();

  const primaryUrl = resolveApiUrl(path, effectiveBase);

  try {
    const response = await apiClient.request<T>({
      ...axiosCfg,
      url: primaryUrl,
    });
    return response.data;
  } catch (err) {
    const isNetworkFailure =
      axios.isAxiosError(err) && !err.response && err.code !== 'ECONNABORTED';
    const isProxyGatewayError =
      axios.isAxiosError(err) &&
      (err.response?.status === 502 || err.response?.status === 504);

    if (
      effectiveBase === '' &&
      (isProxyGatewayError || isNetworkFailure) &&
      baseOverride === undefined &&
      typeof window !== 'undefined'
    ) {
      const directBase = getApiBaseUrl();
      if (directBase) {
        try {
          const directResponse = await apiClient.request<T>({
            ...axiosCfg,
            url: resolveApiUrl(path, directBase),
          });
          useSameOriginProxy = false;
          return directResponse.data;
        } catch (directErr) {
          throw formatAxiosError(directErr, directBase);
        }
      }
    }

    if (
      isNetworkFailure &&
      baseOverride === undefined &&
      !useSameOriginProxy &&
      effectiveBase === DEFAULT_API_BASE &&
      typeof window !== 'undefined'
    ) {
      try {
        const proxyResponse = await apiClient.request<T>({
          ...axiosCfg,
          url: resolveApiUrl(path, ''),
        });
        useSameOriginProxy = true;
        return proxyResponse.data;
      } catch {
        // Fall through and report primary error against FastAPI base URL
      }
    }
    throw formatAxiosError(err, effectiveBase || window.location.origin);
  }
}

export function fetchHealth(baseUrl?: string): Promise<HealthResponse> {
  return requestWithProxyFallback<HealthResponse>('/health', {
    method: 'GET',
    timeout: 8000,
    baseOverride: baseUrl,
  });
}

export function fetchModelsStatus(baseUrl?: string): Promise<ModelsStatusResponse> {
  return requestWithProxyFallback<ModelsStatusResponse>('/api/models/status', {
    method: 'GET',
    timeout: 8000,
    baseOverride: baseUrl,
  });
}

export function fetchBenchmark(baseUrl?: string): Promise<BenchmarkResponse> {
  return requestWithProxyFallback<BenchmarkResponse>('/api/benchmark', {
    method: 'GET',
    timeout: 12000,
    baseOverride: baseUrl,
  });
}

export function fetchAssessments(limit = 100): Promise<AssessmentListResponse> {
  return requestWithProxyFallback<AssessmentListResponse>('/api/assessments', {
    method: 'GET',
    params: { limit },
    timeout: 10000,
  });
}

export function fetchAssessmentDetail(
  assessmentId: string
): Promise<{ assessment: AssessmentRecord; geojson: AssessmentGeoJson | null }> {
  return requestWithProxyFallback<{ assessment: AssessmentRecord; geojson: AssessmentGeoJson | null }>(
    `/api/assessments/${encodeURIComponent(assessmentId)}`,
    {
      method: 'GET',
      timeout: 15000,
    }
  );
}

export function deleteAssessmentById(assessmentId: string): Promise<{ deleted: boolean; id: string }> {
  return requestWithProxyFallback<{ deleted: boolean; id: string }>(
    `/api/assessments/${encodeURIComponent(assessmentId)}`,
    {
      method: 'DELETE',
      timeout: 10000,
    }
  );
}

/** Read-only OpenAPI route inspector: extracts public route methods, paths, and summaries only. */
export async function fetchOpenApiSummary(baseUrl?: string): Promise<OpenApiSummary> {
  const raw = await requestWithProxyFallback<{
    info?: { title?: string; version?: string };
    paths?: Record<string, Record<string, { summary?: string }>>;
  }>('/openapi.json', {
    method: 'GET',
    timeout: 8000,
    baseOverride: baseUrl,
  });

  const routes: OpenApiRouteItem[] = [];
  const allowedMethods = new Set(['get', 'post', 'put', 'delete', 'patch']);
  for (const [path, ops] of Object.entries(raw.paths ?? {})) {
    for (const [method, details] of Object.entries(ops ?? {})) {
      if (!allowedMethods.has(method.toLowerCase())) continue;
      routes.push({
        method: method.toUpperCase(),
        path,
        summary: typeof details?.summary === 'string' ? details.summary : null,
      });
    }
  }

  return {
    title: raw.info?.title ?? 'FastAPI Service',
    version: raw.info?.version ?? '1.0.0',
    routes,
  };
}

export function runInferenceUpload(params: {
  preFile: File;
  postFile: File;
  eventName: string;
  disasterType: string;
  threshold: number;
  onUploadProgress?: (percent: number) => void;
  timeoutMs?: number;
}): Promise<InferenceResponse> {
  const {
    preFile,
    postFile,
    eventName,
    disasterType,
    threshold,
    onUploadProgress,
    timeoutMs = 300000,
  } = params;

  const form = new FormData();
  form.append('pre_image', preFile);
  form.append('post_image', postFile);
  form.append('event_name', eventName);
  form.append('disaster_type', disasterType);
  form.append('threshold', String(threshold));

  return requestWithProxyFallback<InferenceResponse>('/api/assessments/infer', {
    method: 'POST',
    data: form,
    timeout: timeoutMs,
    onUploadProgress: (evt) => {
      if (evt.total && onUploadProgress) {
        onUploadProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    },
  });
}

export async function downloadBinaryArtifact(
  path: string,
  filename: string,
  timeoutMs = 60000
): Promise<void> {
  const effectiveBase = useSameOriginProxy ? '' : getApiBaseUrl();
  const attempt = async (targetBase: string) =>
    apiClient.request<Blob>({
      method: 'GET',
      url: resolveApiUrl(path, targetBase),
      responseType: 'blob',
      timeout: timeoutMs,
    });

  let blob: Blob;
  try {
    const resp = await attempt(effectiveBase);
    blob = resp.data;
  } catch (err) {
    if (
      axios.isAxiosError(err) &&
      err.response?.data instanceof Blob
    ) {
      const text = await err.response.data.text();
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        // Use raw text
      }
      const detail = extractErrorDetail(parsed);
      throw new Error(
        detail
          ? `HTTP ${err.response.status}: ${detail}`
          : `Download failed with HTTP ${err.response.status}.`
      );
    }
    const isNetworkFailure =
      axios.isAxiosError(err) && !err.response && err.code !== 'ECONNABORTED';
    if (
      isNetworkFailure &&
      !useSameOriginProxy &&
      getApiBaseUrl() === DEFAULT_API_BASE &&
      typeof window !== 'undefined'
    ) {
      try {
        const proxyResp = await attempt('');
        useSameOriginProxy = true;
        blob = proxyResp.data;
      } catch (proxyErr) {
        throw formatAxiosError(proxyErr, window.location.origin);
      }
    } else {
      throw formatAxiosError(err, effectiveBase || window.location.origin);
    }
  }

  const objUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
}
