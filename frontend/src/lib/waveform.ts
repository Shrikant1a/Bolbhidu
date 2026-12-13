import { DEFAULT_PRESET_RULES } from '@/data/mockStudioData';
import { getAssetMediaUrl } from '@/lib/uploadApi';
import {
  ReelProject,
  TimelineAudioClip,
  TimelineEditorState,
  TimelineVideoClip,
  UploadedAsset,
} from '@/types/studio';

const waveformCache = new Map<string, number[]>();

/**
 * Generates a deterministic fallback waveform when Web Audio decoding is unavailable.
 */
function buildFallbackWaveform(seedStr: string, sampleCount: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const peaks: number[] = [];
  for (let i = 0; i < sampleCount; i += 1) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const norm = (Math.abs(hash) % 1000) / 1000;
    const envelope = 0.25 + 0.65 * Math.sin((i / sampleCount) * Math.PI);
    peaks.push(Math.max(0.12, Math.min(1, norm * 0.7 + envelope * 0.3)));
  }
  return peaks;
}

/**
 * Decodes an audio file URL via Web Audio API and returns normalized peak amplitudes [0..1].
 */
export async function extractAudioWaveform(
  url: string,
  sampleCount = 140
): Promise<number[]> {
  const cacheKey = `${url}::${sampleCount}`;
  const cached = waveformCache.get(cacheKey);
  if (cached) return cached;

  if (typeof window === 'undefined') {
    return buildFallbackWaveform(url, sampleCount);
  }

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API unavailable');
    }

    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const channelData = audioBuffer.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(channelData.length / sampleCount));
      const peaks: number[] = [];

      let maxPeak = 0.001;
      for (let i = 0; i < sampleCount; i += 1) {
        const start = i * blockSize;
        const end = Math.min(channelData.length, start + blockSize);
        let peak = 0;
        for (let j = start; j < end; j += 1) {
          const val = Math.abs(channelData[j]);
          if (val > peak) peak = val;
        }
        if (peak > maxPeak) maxPeak = peak;
        peaks.push(peak);
      }

      const normalized = peaks.map((p) => Math.max(0.08, p / maxPeak));
      waveformCache.set(cacheKey, normalized);
      return normalized;
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    const fallback = buildFallbackWaveform(url, sampleCount);
    waveformCache.set(cacheKey, fallback);
    return fallback;
  }
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(
    2,
    '0'
  )}.${tenths}`;
}

export function getClipDuration(clip: {
  sourceStart: number;
  sourceEnd: number;
}): number {
  return Math.max(0.2, Number((clip.sourceEnd - clip.sourceStart).toFixed(2)));
}

export function getTimelineTotalDuration(state: TimelineEditorState): number {
  const videoTotal = state.clips.reduce(
    (sum, c) => sum + getClipDuration(c),
    0
  );
  const audioTotal = state.audioTracks.reduce(
    (max, a) => Math.max(max, a.start + getClipDuration(a)),
    0
  );
  const subtitleTotal = state.subtitles.reduce(
    (max, s) => Math.max(max, s.end),
    0
  );
  const overlayTotal = state.textOverlays.reduce(
    (max, o) => Math.max(max, o.end),
    0
  );
  return Math.max(5, videoTotal, audioTotal, subtitleTotal, overlayTotal);
}

/**
 * Builds an initial TimelineEditorState from saved project editorState or uploaded assets.
 */
export function buildInitialEditorState(
  project: ReelProject | null,
  assets: UploadedAsset[]
): TimelineEditorState {
  if (project?.editorState) {
    return {
      ...project.editorState,
      subtitleStyle: {
        ...DEFAULT_PRESET_RULES['Viral Instagram'].subtitleStyle,
        ...project.editorState.subtitleStyle,
        position: project.editorState.subtitleStyle?.position || 'bottom',
      },
      masterVolume: project.editorState.masterVolume ?? 1,
    };
  }

  const rawVideos = assets.filter((a) => a.category === 'raw-footage');
  const audioAssets = assets.filter((a) => a.category === 'audio');

  const clips: TimelineVideoClip[] = rawVideos.map((asset, index) => {
    const dur = Math.max(1, Number(asset.durationSeconds) || 8);
    return {
      id: `clip_${asset.id}_${index}`,
      assetId: asset.id,
      sourceFileName: asset.fileName,
      title: asset.name,
      url: getAssetMediaUrl(asset.url),
      sourceStart: 0,
      sourceEnd: Number(dur.toFixed(2)),
      maxSourceDuration: Number(dur.toFixed(2)),
      volume: 1,
      muted: false,
      transition: index === 0 ? 'cut' : 'zoomin',
      motionEffect: 'dynamic_auto',
      thumbnailDataUrl: asset.thumbnailDataUrl || null,
    };
  });

  const audioTracks: TimelineAudioClip[] = audioAssets.map((asset, index) => {
    const dur = Math.max(2, Number(asset.durationSeconds) || 15);
    const isVoice =
      asset.fileName.toLowerCase().includes('voice') ||
      asset.name.toLowerCase().includes('voice');
    return {
      id: `audio_${asset.id}_${index}`,
      assetId: asset.id,
      fileName: asset.fileName,
      title: asset.name,
      url: getAssetMediaUrl(asset.url),
      start: 0,
      sourceStart: 0,
      sourceEnd: Number(dur.toFixed(2)),
      maxSourceDuration: Number(dur.toFixed(2)),
      volume: isVoice ? 1.0 : 0.45,
      muted: false,
      kind: isVoice ? 'voiceover' : 'music',
    };
  });

  return {
    aspectRatio: project?.aspectRatio || '9:16',
    clips,
    audioTracks,
    subtitles: [
      {
        id: 'sub_init_1',
        start: 0.4,
        end: 2.8,
        text: 'Stop scrolling! Watch this transformation',
      },
    ],
    subtitleStyle: {
      ...DEFAULT_PRESET_RULES['Viral Instagram'].subtitleStyle,
      position: 'bottom',
    },
    textOverlays: [],
    masterVolume: 1,
  };
}
