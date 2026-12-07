/**
 * Android App Runtime & WebView Compatibility Utilities
 * Ensures links, file exports, share sheets, and runtime checks work reliably
 * inside Android WebView / Capacitor / Cordova / TWA APKs as well as mobile browsers.
 */

interface AndroidJsBridge {
  openExternal?: (url: string) => void;
  openUrl?: (url: string) => void;
  saveFile?: (base64Data: string, fileName: string, mimeType: string) => void;
  downloadFile?: (base64Data: string, fileName: string, mimeType: string) => void;
  exitApp?: () => void;
}

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Browser?: {
      open?: (opts: { url: string }) => Promise<void>;
    };
    App?: {
      exitApp?: () => void;
    };
  };
}

interface CordovaLike {
  InAppBrowser?: {
    open?: (url: string, target?: string, options?: string) => unknown;
  };
}

declare global {
  interface Window {
    Android?: AndroidJsBridge;
    AndroidBridge?: AndroidJsBridge;
    Capacitor?: CapacitorLike;
    cordova?: CordovaLike;
    Cordova?: CordovaLike;
    ReactNativeWebView?: unknown;
  }
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

export function isAndroidWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (!/android/i.test(ua)) return false;
  return /;\s*wv\b/i.test(ua) || /\bwebview\b/i.test(ua) || /Version\/\d+\.\d+\s+Chrome\//i.test(ua);
}

export function hasNativeAndroidWrapper(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = window.Capacitor;
  if (cap) {
    if (typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      return true;
    }
    if (cap.Plugins && (cap.Plugins.App || cap.Plugins.Browser)) {
      return true;
    }
  }
  if (window.cordova || window.Cordova) return true;
  if (window.Android || window.AndroidBridge || window.ReactNativeWebView) return true;
  if (typeof document !== 'undefined' && document.referrer.includes('android-app://')) {
    return true;
  }
  return false;
}

export function isAndroidAppRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  if (hasNativeAndroidWrapper()) return true;
  if (isAndroidWebView()) return true;
  if (isAndroidDevice()) {
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: fullscreen)').matches;
    if (isStandalone) return true;
  }
  return false;
}

export function isPrintDialogSupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (hasNativeAndroidWrapper() || isAndroidWebView()) {
    return false;
  }
  return typeof window.print === 'function';
}

function isAllowedExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  );
}

/**
 * Opens an external URL using native Android / Capacitor / Cordova bridges when present.
 * Returns true if handled natively (so callers inside <a onClick> can call e.preventDefault()).
 */
export function openExternalUrlAndroidSafe(
  url: string,
  options?: { skipFallbackAnchor?: boolean }
): boolean {
  if (typeof window === 'undefined' || !url || !isAllowedExternalUrl(url)) {
    return false;
  }

  try {
    const capBrowser = window.Capacitor?.Plugins?.Browser;
    if (capBrowser && typeof capBrowser.open === 'function') {
      void capBrowser.open({ url });
      return true;
    }
  } catch {
    // Fall through to next native bridge
  }

  try {
    const nativeBridge = window.Android || window.AndroidBridge;
    if (nativeBridge && typeof nativeBridge.openExternal === 'function') {
      nativeBridge.openExternal(url);
      return true;
    }
    if (nativeBridge && typeof nativeBridge.openUrl === 'function') {
      nativeBridge.openUrl(url);
      return true;
    }
  } catch {
    // Fall through to next native bridge
  }

  try {
    const inAppBrowser = window.cordova?.InAppBrowser || window.Cordova?.InAppBrowser;
    if (inAppBrowser && typeof inAppBrowser.open === 'function') {
      inAppBrowser.open(url, '_system');
      return true;
    }
  } catch {
    // Fall through to anchor click
  }

  if (options?.skipFallbackAnchor) {
    return false;
  }

  if (typeof document !== 'undefined') {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.position = 'fixed';
    anchor.style.left = '-9999px';
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      if (document.body.contains(anchor)) {
        document.body.removeChild(anchor);
      }
    }, 1000);
    return true;
  }

  return false;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode file'));
    reader.readAsDataURL(blob);
  });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.style.position = 'fixed';
  anchor.style.left = '-9999px';
  anchor.style.top = '-9999px';
  anchor.style.opacity = '0';
  anchor.style.pointerEvents = 'none';
  document.body.appendChild(anchor);
  anchor.click();

  // Keep ObjectURL alive for 60s so Android Download Manager finishes reading the blob
  window.setTimeout(() => {
    try {
      if (document.body.contains(anchor)) {
        document.body.removeChild(anchor);
      }
      URL.revokeObjectURL(url);
    } catch {
      // Ignore cleanup notice
    }
  }, 60_000);
}

export async function deliverFileForAndroid(
  blob: Blob,
  fileName: string,
  options?: {
    title?: string;
    preferShare?: boolean;
    fallbackText?: string;
  }
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (typeof window !== 'undefined') {
    const nativeBridge = window.Android || window.AndroidBridge;
    const bridgeSave = nativeBridge?.saveFile || nativeBridge?.downloadFile;
    if (typeof bridgeSave === 'function') {
      try {
        const base64 = await blobToBase64(blob);
        bridgeSave.call(
          nativeBridge,
          base64,
          fileName,
          blob.type || 'application/octet-stream'
        );
        return 'downloaded';
      } catch {
        // Fall back to Share Sheet or blob download
      }
    }
  }

  const shouldTryShare =
    Boolean(options?.preferShare) || isAndroidAppRuntime() || isAndroidDevice();

  if (
    shouldTryShare &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    const candidates: File[] = [];
    if (typeof File !== 'undefined') {
      candidates.push(
        new File([blob], fileName, {
          type: blob.type || 'application/octet-stream',
        })
      );
      if (fileName.toLowerCase().endsWith('.json')) {
        candidates.push(
          new File([blob], fileName.replace(/\.json$/i, '.txt'), {
            type: 'text/plain',
          })
        );
      }
    }

    for (const file of candidates) {
      try {
        if (
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            title: options?.title || fileName,
            files: [file],
          });
          return 'shared';
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }

    if (options?.preferShare && options.fallbackText) {
      try {
        await navigator.share({
          title: options?.title || fileName,
          text: options.fallbackText,
        });
        return 'shared';
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }
  }

  triggerBlobDownload(blob, fileName);
  return 'downloaded';
}
