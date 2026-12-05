import { Platform } from 'react-native';
import { ENV } from '../constants/config';

export type MediaFolder =
  | 'battery-reports'
  | 'inverters'
  | 'plants'
  | 'companies'
  | 'departments'
  | 'vehicles'
  | 'vehicle-docs'
  | 'manuals'
  | 'general';

export interface UploadMediaResult {
  relativePath: string;
  previewUrl: string;
  diskPath?: string;
  sizeBytes?: number;
}

let cachedApiBase: string | null = null;

function isLocalExpoMetroDev(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const { hostname, port } = window.location;
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
  return Boolean(__DEV__ && isLocalHost && (port === '8081' || port === '8082'));
}

function getDefaultDevMediaBase(): string {
  if (ENV.MEDIA_UPLOAD_URL) {
    return ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location) {
    return `http://${window.location.hostname}:8085`;
  }
  return 'http://localhost:8085';
}

async function probeMediaHealth(baseUrl: string): Promise<boolean> {
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 1600) : null;
    const res = await fetch(`${baseUrl}/api/uploads/health`, {
      method: 'GET',
      signal: controller ? controller.signal : undefined,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return false;
    const data = await res.json();
    return Boolean(data && data.ok && data.service === 'edv-local-media-storage');
  } catch {
    return false;
  }
}

export async function resolveMediaApiBase(): Promise<string> {
  if (cachedApiBase !== null) return cachedApiBase;

  const candidates: string[] = [];
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const sameOrigin = window.location.origin.replace(/\/+$/, '');
    if (isLocalExpoMetroDev()) {
      candidates.push(getDefaultDevMediaBase(), sameOrigin);
    } else {
      candidates.push(sameOrigin);
      if (ENV.MEDIA_UPLOAD_URL) {
        candidates.push(ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, ''));
      }
    }
  } else if (ENV.MEDIA_UPLOAD_URL) {
    candidates.push(ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, ''));
  }

  for (const base of candidates) {
    if (await probeMediaHealth(base)) {
      cachedApiBase = base;
      return base;
    }
  }

  throw new Error(
    'El servidor de archivos en ruta local (/uploads) no está disponible. Ejecuta "npm run media:server" en desarrollo o usa "npm run serve" en producción.'
  );
}

/**
 * Resolves a stored media path (e.g. "/uploads/battery-reports/2026-12-04/img.jpg")
 * into a displayable URI in both Metro dev (:8081 -> :8085) and production (same-origin).
 */
export function resolveMediaUri(rawUri?: string | null): string | undefined {
  if (!rawUri) return undefined;
  const trimmed = rawUri.trim();
  if (!trimmed) return undefined;

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('/uploads/')) {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (cachedApiBase) {
        return `${cachedApiBase}${trimmed}`;
      }
      if (isLocalExpoMetroDev()) {
        return `${getDefaultDevMediaBase()}${trimmed}`;
      }
      return `${window.location.origin}${trimmed}`;
    }
    if (ENV.MEDIA_UPLOAD_URL) {
      return `${ENV.MEDIA_UPLOAD_URL.replace(/\/+$/, '')}${trimmed}`;
    }
  }

  return trimmed;
}

export function isStoredLocalPath(uri?: string | null): boolean {
  return Boolean(uri && uri.trim().startsWith('/uploads/'));
}

export function resolveDownloadUrl(rawUri?: string | null): string | undefined {
  const base = resolveMediaUri(rawUri);
  if (!base) return undefined;
  return base.includes('?') ? `${base}&download=1` : `${base}?download=1`;
}

export async function compressWebImageDataUrl(
  dataUrl: string,
  maxWidth = 1280,
  quality = 0.8
): Promise<{ dataUrl: string; mimeType: string }> {
  const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/i);
  const originalMime = mimeMatch?.[1]?.toLowerCase() || 'image/jpeg';

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { dataUrl, mimeType: originalMime };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, mimeType: originalMime });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const targetMime = originalMime === 'image/png' && scale === 1 ? 'image/png' : 'image/jpeg';
        const outUrl =
          targetMime === 'image/png'
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', quality);
        resolve({ dataUrl: outUrl, mimeType: targetMime });
      } catch {
        resolve({ dataUrl, mimeType: originalMime });
      }
    };
    img.onerror = () => resolve({ dataUrl, mimeType: originalMime });
    img.src = dataUrl;
  });
}

/**
 * Uploads an image payload to the server's predefined /uploads/<folder>/YYYY-MM-DD/ directory
 * instead of storing base64 or binaries in Supabase.
 */
export async function uploadImageToPredefinedPath(
  dataUrl: string,
  options: {
    folder?: MediaFolder;
    fileName?: string;
    compressOnWeb?: boolean;
  } = {}
): Promise<UploadMediaResult> {
  const folder = options.folder || 'general';
  let payloadDataUrl = dataUrl;
  let mimeType = 'image/jpeg';

  if (Platform.OS === 'web' && options.compressOnWeb !== false && dataUrl.startsWith('data:image/')) {
    const compressed = await compressWebImageDataUrl(dataUrl);
    payloadDataUrl = compressed.dataUrl;
    mimeType = compressed.mimeType;
  } else {
    const m = dataUrl.match(/^data:([^;]+);base64,/i);
    if (m?.[1]) mimeType = m[1].toLowerCase();
  }

  const baseUrl = await resolveMediaApiBase();
  const response = await fetch(`${baseUrl}/api/uploads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataBase64: payloadDataUrl,
      fileName: options.fileName || folder,
      mimeType,
      folder,
    }),
  });

  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok || !json?.relativePath) {
    throw new Error(json?.error || 'Error al guardar la imagen en el directorio /uploads.');
  }

  return {
    relativePath: json.relativePath,
    previewUrl: `${baseUrl}${json.relativePath}`,
    diskPath: json.diskPath,
    sizeBytes: json.sizeBytes,
  };
}
