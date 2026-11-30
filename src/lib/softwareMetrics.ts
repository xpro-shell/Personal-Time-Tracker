export const ACCOUNT_AVATAR_STORAGE_KEY = 'ptt_account_avatar_v1';
export const ACCOUNT_AVATAR_CHANGED_EVENT = 'ptt-account-avatar-changed';

export function readAccountAvatar(): string | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_AVATAR_STORAGE_KEY);
    if (raw && raw.startsWith('data:image/')) {
      return raw;
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

export function writeAccountAvatar(dataUrl: string | null): void {
  try {
    if (dataUrl && dataUrl.startsWith('data:image/')) {
      localStorage.setItem(ACCOUNT_AVATAR_STORAGE_KEY, dataUrl);
    } else {
      localStorage.removeItem(ACCOUNT_AVATAR_STORAGE_KEY);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ACCOUNT_AVATAR_CHANGED_EVENT));
    }
  } catch {
    // ignore storage write error
  }
}

/**
 * Center-crops any uploaded image into a crisp 240x240 circular-ready square
 * (like a YouTube profile photo) so it stays lightweight in local storage.
 */
export function processProfilePhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image data.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Failed to load image preview.'));
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);

        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const webp = canvas.toDataURL('image/webp', 0.86);
        if (webp.startsWith('data:image/webp')) {
          resolve(webp);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatJoinedSince(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export async function measureLocalSoftwareSize(): Promise<{
  label: string;
  detail: string;
}> {
  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  let localPrefsBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('ptt_')) {
        const val = localStorage.getItem(key) || '';
        localPrefsBytes += encoder
          ? encoder.encode(key).length + encoder.encode(val).length
          : key.length + val.length;
      }
    }
  } catch {
    // ignore storage read error
  }

  let originStorageBytes = 0;
  let indexedDbBytes: number | null = null;
  let cacheStorageBytes: number | null = null;

  try {
    if (navigator.storage?.estimate) {
      const estimate = (await navigator.storage.estimate()) as StorageEstimate & {
        usageDetails?: {
          indexedDB?: number;
          caches?: number;
          serviceWorkerRegistrations?: number;
        };
      };
      if (typeof estimate.usage === 'number' && Number.isFinite(estimate.usage)) {
        originStorageBytes = estimate.usage;
      }
      if (estimate.usageDetails) {
        if (typeof estimate.usageDetails.indexedDB === 'number') {
          indexedDbBytes = estimate.usageDetails.indexedDB;
        }
        const swBytes = estimate.usageDetails.serviceWorkerRegistrations || 0;
        if (typeof estimate.usageDetails.caches === 'number' || swBytes > 0) {
          cacheStorageBytes = (estimate.usageDetails.caches || 0) + swBytes;
        }
      }
    }
  } catch {
    // ignore storage estimate error
  }

  if (originStorageBytes === 0 && typeof caches !== 'undefined') {
    try {
      const cacheNames = await caches.keys();
      let measuredCacheBytes = 0;
      for (const name of cacheNames) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        for (const req of requests) {
          const res = await cache.match(req);
          if (res) {
            const lenHeader = res.headers.get('content-length');
            if (lenHeader && Number.isFinite(Number(lenHeader))) {
              measuredCacheBytes += Number(lenHeader);
            } else {
              const buf = await res.clone().arrayBuffer();
              measuredCacheBytes += buf.byteLength;
            }
          }
        }
      }
      if (measuredCacheBytes > 0) {
        cacheStorageBytes = measuredCacheBytes;
        originStorageBytes = measuredCacheBytes;
      }
    } catch {
      // ignore Cache Storage inspection error
    }
  }

  const totalBytes = originStorageBytes + localPrefsBytes;
  const parts: string[] = [];
  if (indexedDbBytes !== null && indexedDbBytes > 0) {
    parts.push(`Saved logs (IndexedDB): ${formatStorageBytes(indexedDbBytes)}`);
  }
  if (cacheStorageBytes !== null && cacheStorageBytes > 0) {
    parts.push(`Offline app cache: ${formatStorageBytes(cacheStorageBytes)}`);
  }
  if (parts.length === 0 && originStorageBytes > 0) {
    parts.push(`Browser app & DB storage: ${formatStorageBytes(originStorageBytes)}`);
  }
  if (localPrefsBytes > 0) {
    parts.push(`Preferences & photo: ${formatStorageBytes(localPrefsBytes)}`);
  }

  return {
    label: formatStorageBytes(totalBytes),
    detail:
      parts.length > 0
        ? parts.join(' · ')
        : 'Actual local browser storage used on this device',
  };
}
