import { UploadCategory } from '@/types/studio';

interface ValidationRule {
  label: string;
  extensions: string[];
  maxSizeBytes: number;
}

const VALIDATION_RULES: Record<UploadCategory, ValidationRule> = {
  'raw-footage': {
    label: 'Raw Video',
    extensions: ['.mp4', '.mov', '.webm'],
    maxSizeBytes: 500 * 1024 * 1024,
  },
  'style-reference-video': {
    label: 'Reference Video',
    extensions: ['.mp4', '.mov', '.webm'],
    maxSizeBytes: 250 * 1024 * 1024,
  },
  'style-reference-image': {
    label: 'Reference Image',
    extensions: ['.png', '.jpg', '.jpeg', '.webp'],
    maxSizeBytes: 25 * 1024 * 1024,
  },
  audio: {
    label: 'Audio Track',
    extensions: ['.mp3', '.wav'],
    maxSizeBytes: 100 * 1024 * 1024,
  },
};

export function validateUploadFile(
  file: File,
  category: UploadCategory
): string | null {
  const rule = VALIDATION_RULES[category];
  const ext = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
  if (!rule.extensions.includes(ext)) {
    return `"${file.name}" is not a valid ${rule.label}. Allowed: ${rule.extensions.join(', ')}`;
  }
  if (file.size > rule.maxSizeBytes) {
    const maxMb = Math.round(rule.maxSizeBytes / (1024 * 1024));
    return `"${file.name}" exceeds the ${maxMb} MB size limit.`;
  }
  if (file.size === 0) {
    return `"${file.name}" is empty (0 bytes).`;
  }
  return null;
}

export function formatDuration(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '--:--';
  }
  const rounded = Math.max(0, Math.round(seconds));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export async function extractMediaMetadata(
  file: File,
  category: UploadCategory
): Promise<{ durationSeconds: number | null; thumbnailDataUrl: string | null }> {
  if (category === 'style-reference-image') {
    const dataUrl = await readImageAsThumbnail(file);
    return { durationSeconds: null, thumbnailDataUrl: dataUrl };
  }

  if (category === 'audio') {
    const duration = await readAudioDuration(file);
    return { durationSeconds: duration, thumbnailDataUrl: null };
  }

  return readVideoMetadata(file);
}

function readImageAsThumbnail(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : null;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    audio.src = url;
  });
}

function readVideoMetadata(
  file: File
): Promise<{ durationSeconds: number | null; thumbnailDataUrl: string | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (
      durationSeconds: number | null,
      thumbnailDataUrl: string | null
    ) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve({ durationSeconds, thumbnailDataUrl });
    };

    const timeout = setTimeout(() => finish(null, null), 5000);

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      const seekTime = duration && duration > 0.5 ? Math.min(0.5, duration / 2) : 0;
      video.currentTime = seekTime;
    };

    video.onseeked = () => {
      clearTimeout(timeout);
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      try {
        const canvas = document.createElement('canvas');
        const targetWidth = 320;
        const ratio =
          video.videoWidth > 0 ? video.videoHeight / video.videoWidth : 16 / 9;
        canvas.width = targetWidth;
        canvas.height = Math.max(180, Math.round(targetWidth * ratio));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          finish(duration, dataUrl);
          return;
        }
      } catch {
        // Ignore canvas taint/decode issues and still return duration
      }
      finish(duration, null);
    };

    video.onerror = () => {
      clearTimeout(timeout);
      finish(null, null);
    };

    video.src = url;
  });
}
