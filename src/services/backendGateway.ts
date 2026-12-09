import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { ENV } from '../constants/config';

export type BackendServiceKind = 'db' | 'media';

export const DEFAULT_PROD_BACKEND = 'https://monitoring.empresasdelvalle.com.ve';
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
  const { port } = window.location;
  return Boolean(__DEV__ && (port === '8081' || port === '8082' || port === '19006'));
}

export function getDefaultDevServerBase(): string {
  if (ENV.MEDIA_UPLOAD_URL) {
    return ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, '');
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    return `http://${window.location.hostname}:8085`;
  }
  if (Platform.OS !== 'web' && __DEV__) {
    try {
      const hostUri =
        Constants.expoConfig?.hostUri ||
        (Constants as any)?.manifest2?.extra?.expoClient?.hostUri ||
        (Constants as any)?.manifest?.debuggerHost;
      if (typeof hostUri === 'string' && hostUri.includes(':')) {
        const host = hostUri.split(':')[0];
        if (host) return `http://${host}:8085`;
      }
    } catch {}
  }
  return 'http://localhost:8085';
}

export function getBackendCandidates(): string[] {
  const candidates: string[] = [];
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const sameOrigin = window.location.origin.replace(/\/+$/, '');
    if (isLocalExpoMetroDev()) {
      candidates.push(getDefaultDevServerBase(), sameOrigin, DEFAULT_PROD_BACKEND);
    } else {
      candidates.push(sameOrigin);
      if (ENV.MEDIA_UPLOAD_URL) {
        candidates.push(ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, ''));
      }
    }
  } else {
    if (__DEV__) {
      const nativeDevBase = getDefaultDevServerBase();
      if (nativeDevBase && !nativeDevBase.includes('localhost')) {
        candidates.push(nativeDevBase);
      }
    }
    if (ENV.MEDIA_UPLOAD_URL) {
      candidates.push(ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, ''));
    }
    candidates.push(DEFAULT_PROD_BACKEND);
  }
  return Array.from(new Set(candidates.filter(Boolean)));
}

export function getSyncMediaBase(): string {
  const cached = cachedServiceBase.media || cachedServiceBase.db;
  if (cached) return cached;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    if (isLocalExpoMetroDev()) {
      return getDefaultDevServerBase();
    }
    return window.location.origin.replace(/\/+$/, '');
  }
  if (ENV.MEDIA_UPLOAD_URL) {
    return ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, '');
  }
  return DEFAULT_PROD_BACKEND;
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
  version?: number;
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

export async function fetchDbVersion(): Promise<{
  version: number;
  table?: string | null;
  at?: string;
} | null> {
  const baseUrl = await resolveBackendBase('db');
  if (!baseUrl) return null;

  try {
    const res = await fetchWithTimeout(`${baseUrl}/api/db/version`, { method: 'GET' }, 3500);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.ok && typeof data.version === 'number') {
      return { version: data.version, table: data.table, at: data.at };
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeDbEvents(
  onChange: (payload: { version: number; table?: string | null; at?: string }) => void
): () => void {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let es: EventSource | null = null;

  resolveBackendBase('db').then((baseUrl) => {
    if (closed || !baseUrl) return;
    try {
      es = new EventSource(`${baseUrl}/api/db/events`);
      const handleMsg = (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data);
          if (typeof data?.version === 'number') {
            onChange(data);
          }
        } catch {}
      };
      es.addEventListener('db_change', handleMsg as any);
      es.addEventListener('connected', handleMsg as any);
    } catch {}
  });

  return () => {
    closed = true;
    try {
      es?.close();
    } catch {}
    es = null;
  };
}

export async function verifyDbCredentials(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  found?: boolean;
  valid?: boolean | null;
  user?: any;
} | null> {
  const baseUrl = await resolveBackendBase('db');
  if (!baseUrl) return null;

  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/api/db/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      },
      10000
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
