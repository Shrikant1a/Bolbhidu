import { getAccessToken, getAuthHeaders } from '@/lib/authHeaders';
import { UploadCategory, UploadedAsset } from '@/types/studio';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export function getAssetMediaUrl(
  relativeOrAbsoluteUrl: string,
  accessToken?: string | null
): string {
  const base = relativeOrAbsoluteUrl.startsWith('http')
    ? relativeOrAbsoluteUrl
    : `${API_BASE_URL}${relativeOrAbsoluteUrl}`;
  if (!accessToken) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}token=${encodeURIComponent(accessToken)}`;
}

export async function fetchProjectUploads(
  projectId: string
): Promise<UploadedAsset[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `${API_BASE_URL}/api/uploads?projectId=${encodeURIComponent(projectId)}`,
    { cache: 'no-store', headers }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load uploaded files');
  }
  const data = await res.json();
  return Array.isArray(data.uploads) ? data.uploads : [];
}

export function uploadFileWithProgress(params: {
  projectId: string;
  category: UploadCategory;
  file: File;
  durationSeconds: number | null;
  thumbnailDataUrl: string | null;
  onProgress: (percent: number) => void;
}): Promise<UploadedAsset> {
  const {
    projectId,
    category,
    file,
    durationSeconds,
    thumbnailDataUrl,
    onProgress,
  } = params;

  return new Promise((resolve, reject) => {
    void getAccessToken().then((token) => {
      const xhr = new XMLHttpRequest();
      const endpoint = `${API_BASE_URL}/api/uploads/${encodeURIComponent(
        projectId
      )}/${encodeURIComponent(category)}`;

      xhr.open('POST', endpoint);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && parsed.asset) {
          onProgress(100);
          resolve(parsed.asset as UploadedAsset);
        } else {
          reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Unexpected server response (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'Cannot reach backend upload server. Make sure the backend is running on port 4000.'
        )
      );
    };

    const formData = new FormData();
    formData.append('file', file);
    if (durationSeconds !== null && Number.isFinite(durationSeconds)) {
      formData.append('durationSeconds', String(durationSeconds));
    }
    if (thumbnailDataUrl) {
      formData.append('thumbnailDataUrl', thumbnailDataUrl);
    }

      xhr.send(formData);
    });
  });
}

export async function deleteUploadedFile(
  projectId: string,
  category: UploadCategory,
  fileName: string
): Promise<void> {
  const endpoint = `${API_BASE_URL}/api/uploads/${encodeURIComponent(
    projectId
  )}/${encodeURIComponent(category)}/${encodeURIComponent(fileName)}`;

  const headers = await getAuthHeaders();
  const res = await fetch(endpoint, { method: 'DELETE', headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to delete file');
  }
}
