import { Platform } from 'react-native';
import { ENV } from '../constants/config';

export type BackendServiceKind = 'db' | 'media';

const DEFAULT_PROD_BACKEND = 'https://monitoring.empresasdelvalle.com.ve';
const NEGATIVE_CACHE_TTL_MS = 12000;

const cachedServiceBase: Record<BackendServiceKind, string | null> = {
  db: null,
  media: null,
};

const lastProbeFailedAt: Record<BackendServiceKind, number> = {
  db: 0,
  media: 0,
};

const inflightProbe: Record<BackendServiceKind, Promise<string | null> | null> = {
  db: null,
  media: null,
};

export function isLocalExpoMetroDev(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const { hostname, port } = window.location;
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
  return Boolean(__DEV__ && isLocalHost && (port === '8081' || port === '8082'));
}

export function getDefaultDevServerBase(): string {
  if (ENV.MEDIA_UPLOAD_URL) {
    return ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location) {
    return `http://${window.location.hostname}:8085`;
  }
  return 'http://localhost:8085';
}

export function getBackendCandidates(): string[] {
  const candidates: string[] = [];
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const sameOrigin = window.location.origin.replace(/\/+$/, '');
    if (isLocalExpoMetroDev()) {
      candidates.push(getDefaultDevServerBase(), sameOrigin);
    } else {
      candidates.push(sameOrigin);
      if (ENV.MEDIA_UPLOAD_URL) {
        candidates.push(ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, ''));
      }
    }
  } else if (ENV.MEDIA_UPLOAD_URL) {
    candidates.push(ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, ''));
  } else {
    candidates.push(DEFAULT_PROD_BACKEND);
  }
  return Array.from(new Set(candidates.filter(Boolean)));
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = 12000
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(input, init);
  }

  const controller = new AbortController();
  const externalSignal = init?.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function probeServiceHealth(baseUrl: string, kind: BackendServiceKind): Promise<boolean> {
  const path = kind === 'db' ? '/api/db/health' : '/api/uploads/health';
  const expectedService = kind === 'db' ? 'edv-postgres-bridge' : 'edv-local-media-storage';

  try {
    const res = await fetchWithTimeout(`${baseUrl}${path}`, { method: 'GET' }, 2500);
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return false;
    const data = await res.json();
    return Boolean(data && data.ok && data.service === expectedService);
  } catch {
    return false;
  }
}

export async function resolveBackendBase(kind: BackendServiceKind): Promise<string | null> {
  if (Platform.OS === 'web' && typeof window === 'undefined') {
    return null;
  }
  if (cachedServiceBase[kind]) {
    return cachedServiceBase[kind];
  }
  if (Date.now() - lastProbeFailedAt[kind] < NEGATIVE_CACHE_TTL_MS) {
    return null;
  }
  if (inflightProbe[kind]) {
    return inflightProbe[kind];
  }

  inflightProbe[kind] = (async () => {
    try {
      const candidates = getBackendCandidates();
      for (const base of candidates) {
        if (await probeServiceHealth(base, kind)) {
          cachedServiceBase[kind] = base;
          return base;
        }
      }
      lastProbeFailedAt[kind] = Date.now();
      return null;
    } finally {
      inflightProbe[kind] = null;
    }
  })();

  return inflightProbe[kind];
}

export function getCachedBackendBase(kind: BackendServiceKind): string | null {
  return cachedServiceBase[kind];
}

export async function fetchDbSyncBundle(): Promise<{
  ok: boolean;
  source?: string;
  tables?: Record<string, any[]>;
} | null> {
  const baseUrl = await resolveBackendBase('db');
  if (!baseUrl) return null;

  try {
    const res = await fetchWithTimeout(`${baseUrl}/api/db/sync`, { method: 'GET' }, 15000);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.ok && data.tables && typeof data.tables === 'object') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}
