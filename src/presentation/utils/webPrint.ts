import { Platform } from 'react-native';

const cachedDataUris = new Map<string, string>();

/**
 * Escapes HTML special characters for safe template interpolation.
 */
export const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Extracts the URL from a CSS background-image value such as url("...").
 */
export const extractCssUrl = (bgValue?: string | null): string | null => {
  if (!bgValue || bgValue === 'none') return null;
  const match = bgValue.match(/url\(["']?([^"')]+)["']?\)/i);
  return match?.[1] || null;
};

/**
 * Extracts a direct URI from a bundled React Native / Expo web asset reference.
 */
export const getDirectAssetUri = (asset: any): string | null => {
  if (!asset) return null;
  if (typeof asset === 'string') return asset;
  if (typeof asset === 'object' && typeof asset.uri === 'string') return asset.uri;
  return null;
};

/**
 * Resolves relative asset paths against window.location.href so isolated iframes can load them.
 */
export const toAbsoluteUrl = (rawUrl?: string | null): string | null => {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  if (typeof window !== 'undefined' && window.location) {
    try {
      return new URL(rawUrl, window.location.href).href;
    } catch {
      return rawUrl;
    }
  }
  return rawUrl;
};

/**
 * Scans an existing DOM element for an active <img> src or computed background-image URL.
 */
export const findDomAssetUrl = (elementId: string): string | null => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const root = document.getElementById(elementId);
  if (!root) return null;

  const nodes = [root, ...Array.from(root.querySelectorAll('*'))] as HTMLElement[];
  for (const node of nodes) {
    const imgNode = node as HTMLImageElement;
    if (node.tagName === 'IMG' && (imgNode.currentSrc || imgNode.getAttribute('src'))) {
      return toAbsoluteUrl(imgNode.currentSrc || imgNode.getAttribute('src'));
    }
    const inlineUrl = extractCssUrl(node.style?.backgroundImage);
    if (inlineUrl) return toAbsoluteUrl(inlineUrl);
    if (typeof window !== 'undefined') {
      const computedUrl = extractCssUrl(window.getComputedStyle(node).backgroundImage);
      if (computedUrl) return toAbsoluteUrl(computedUrl);
    }
  }
  return null;
};

/**
 * Fetches a web asset URL and converts it into an inline base64 DataURL so print preview always displays it.
 */
export const resolveAssetAsDataUri = async (
  assetModule: any,
  fallbackDomElementIds: string[] = []
): Promise<string | null> => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;

  let srcUrl = toAbsoluteUrl(getDirectAssetUri(assetModule));
  if (!srcUrl) {
    for (const id of fallbackDomElementIds) {
      srcUrl = findDomAssetUrl(id);
      if (srcUrl) break;
    }
  }
  if (!srcUrl) return null;
  if (srcUrl.startsWith('data:')) return srcUrl;

  const cached = cachedDataUris.get(srcUrl);
  if (cached) return cached;

  try {
    const resp = await fetch(srcUrl);
    const blob = await resp.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      cachedDataUris.set(srcUrl, dataUrl);
      return dataUrl;
    }
  } catch {}

  return srcUrl;
};

/**
 * Prints a self-contained HTML document via a hidden iframe without app chrome or repeated fixed overlays.
 */
export const printStandaloneHtml = ({
  iframeId,
  html,
  documentTitle,
}: {
  iframeId: string;
  html: string;
  documentTitle?: string;
}): void => {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') return;

  const removeExisting = () => {
    const old = document.getElementById(iframeId);
    if (old) old.remove();
  };

  removeExisting();

  const iframe = document.createElement('iframe');
  iframe.id = iframeId;
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
  const frameWin = iframe.contentWindow;
  if (!frameDoc || !frameWin) {
    removeExisting();
    window.print();
    return;
  }

  const previousTitle = document.title;
  if (documentTitle) {
    document.title = documentTitle;
  }

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  const triggerPrint = () => {
    const onAfterPrint = () => {
      frameWin.removeEventListener('afterprint', onAfterPrint);
      document.title = previousTitle;
      removeExisting();
    };
    frameWin.addEventListener('afterprint', onAfterPrint);
    frameWin.focus();
    frameWin.print();
  };

  const imgEl = frameDoc.querySelector('img');
  if (imgEl && !imgEl.complete) {
    let doneFlag = false;
    const done = () => {
      if (doneFlag) return;
      doneFlag = true;
      setTimeout(triggerPrint, 60);
    };
    imgEl.onload = done;
    imgEl.onerror = done;
    setTimeout(done, 800);
  } else {
    setTimeout(triggerPrint, 60);
  }
};
