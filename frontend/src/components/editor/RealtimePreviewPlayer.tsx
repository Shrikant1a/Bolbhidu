'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTimecode, getClipDuration } from '@/lib/waveform';
import {
  TimelineEditorState,
  TimelineVideoClip,
} from '@/types/studio';

interface RealtimePreviewPlayerProps {
  editorState: TimelineEditorState;
  playhead: number;
  totalDuration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onChangeMasterVolume: (volume: number) => void;
}

interface ActiveClipResult {
  clip: TimelineVideoClip;
  clipTimelineStart: number;
  localTime: number;
}

function findActiveClip(
  clips: TimelineVideoClip[],
  playhead: number
): ActiveClipResult | null {
  let cursor = 0;
  for (const clip of clips) {
    const dur = getClipDuration(clip);
    if (playhead >= cursor && playhead < cursor + dur) {
      return {
        clip,
        clipTimelineStart: cursor,
        localTime: clip.sourceStart + (playhead - cursor),
      };
    }
    cursor += dur;
  }
  if (clips.length > 0 && playhead >= cursor) {
    const last = clips[clips.length - 1];
    return {
      clip: last,
      clipTimelineStart: Math.max(0, cursor - getClipDuration(last)),
      localTime: last.sourceEnd,
    };
  }
  return null;
}

const ASPECT_CONTAINER_CLASS: Record<string, string> = {
  '9:16': 'aspect-[9/16] max-h-[340px]',
  '4:5': 'aspect-[4/5] max-h-[340px]',
  '1:1': 'aspect-square max-h-[320px]',
  '16:9': 'aspect-video w-full max-w-[460px]',
};

export function RealtimePreviewPlayer({
  editorState,
  playhead,
  totalDuration,
  isPlaying,
  onTogglePlay,
  onSeek,
  onChangeMasterVolume,
}: RealtimePreviewPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});

  const activeClipInfo = useMemo(
    () => findActiveClip(editorState.clips, playhead),
    [editorState.clips, playhead]
  );

  const activeSubtitle = useMemo(
    () =>
      editorState.subtitles.find(
        (s) => playhead >= s.start && playhead <= s.end
      ) || null,
    [editorState.subtitles, playhead]
  );

  const activeOverlays = useMemo(
    () =>
      editorState.textOverlays.filter(
        (o) => playhead >= o.start && playhead <= o.end
      ),
    [editorState.textOverlays, playhead]
  );

  // Sync HTML5 video element to active clip & playhead
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeClipInfo) return;

    const { clip, localTime } = activeClipInfo;
    const effectiveVolume = clip.muted
      ? 0
      : Math.max(0, Math.min(1, clip.volume * editorState.masterVolume));
    video.volume = effectiveVolume;
    video.muted = effectiveVolume === 0;

    if (Math.abs(video.currentTime - localTime) > 0.22) {
      try {
        video.currentTime = localTime;
      } catch {
        // Ignore seek before metadata loaded
      }
    }

    if (isPlaying && video.paused) {
      void video.play().catch(() => {});
    } else if (!isPlaying && !video.paused) {
      video.pause();
    }
  }, [activeClipInfo, isPlaying, editorState.masterVolume]);

  // Sync HTML5 audio tracks to playhead & volume
  useEffect(() => {
    editorState.audioTracks.forEach((track) => {
      const audio = audioRefs.current[track.id];
      if (!audio) return;

      const trackDur = getClipDuration(track);
      const inRange =
        playhead >= track.start && playhead < track.start + trackDur;
      const effectiveVol = track.muted
        ? 0
        : Math.max(0, Math.min(1, track.volume * editorState.masterVolume));
      audio.volume = effectiveVol;
      audio.muted = effectiveVol === 0;

      if (inRange) {
        const targetTime = track.sourceStart + (playhead - track.start);
        if (Math.abs(audio.currentTime - targetTime) > 0.25) {
          try {
            audio.currentTime = targetTime;
          } catch {
            // Ignore seek before metadata loaded
          }
        }
        if (isPlaying && audio.paused) {
          void audio.play().catch(() => {});
        } else if (!isPlaying && !audio.paused) {
          audio.pause();
        }
      } else if (!audio.paused) {
        audio.pause();
      }
    });
  }, [editorState.audioTracks, editorState.masterVolume, playhead, isPlaying]);

  const subtitlePosClass =
    editorState.subtitleStyle.position === 'top'
      ? 'top-5'
      : editorState.subtitleStyle.position === 'center'
      ? 'top-1/2 -translate-y-1/2'
      : 'bottom-5';

  return (
    <section className="flex flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/60 overflow-hidden h-full">
      {/* Hidden synchronized audio elements */}
      {editorState.audioTracks.map((track) => (
        <audio
          key={track.id}
          ref={(el) => {
            audioRefs.current[track.id] = el;
          }}
          src={track.url}
          preload="auto"
        />
      ))}

      {/* Preview Stage */}
      <div className="flex-1 flex items-center justify-center bg-zinc-950/90 p-4 min-h-[320px]">
        <div
          className={`relative overflow-hidden rounded-xl border border-zinc-800 bg-black shadow-2xl flex items-center justify-center ${
            ASPECT_CONTAINER_CLASS[editorState.aspectRatio] ||
            'aspect-[9/16] max-h-[340px]'
          }`}
        >
          {activeClipInfo ? (
            <video
              key={activeClipInfo.clip.url}
              ref={videoRef}
              src={activeClipInfo.clip.url}
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (activeClipInfo) {
                  try {
                    v.currentTime = activeClipInfo.localTime;
                  } catch {
                    // noop
                  }
                }
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="px-6 text-center space-y-1.5">
              <p className="text-xs font-medium text-zinc-400">
                Timeline Preview Empty
              </p>
              <p className="text-[11px] text-zinc-600">
                Drag a video clip from the Media Bin to start editing
              </p>
            </div>
          )}

          {/* Live Text Overlays */}
          {activeOverlays.map((overlay) => (
            <div
              key={overlay.id}
              style={{
                left: `${overlay.x}%`,
                top: `${overlay.y}%`,
                transform: 'translate(-50%, -50%)',
                fontSize: `${Math.max(11, Math.round(overlay.fontSize * 0.45))}px`,
                color: overlay.color,
                backgroundColor: overlay.backgroundColor,
                fontWeight: overlay.fontWeight,
              }}
              className="pointer-events-none absolute max-w-[85%] rounded-lg px-2.5 py-1 text-center leading-tight shadow-lg"
            >
              {overlay.text}
            </div>
          ))}

          {/* Live Subtitles */}
          {activeSubtitle && (
            <div
              className={`pointer-events-none absolute inset-x-3 flex justify-center ${subtitlePosClass}`}
            >
              <span
                style={{
                  color: editorState.subtitleStyle.color || '#FFFFFF',
                  fontSize: `${Math.max(
                    11,
                    Math.round((editorState.subtitleStyle.size || 48) * 0.32)
                  )}px`,
                  fontFamily: editorState.subtitleStyle.font || 'sans-serif',
                }}
                className="rounded-lg bg-black/75 px-3 py-1 text-center font-bold tracking-tight shadow-md backdrop-blur-xs"
              >
                {activeSubtitle.text}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 bg-zinc-950/70 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeek(0)}
            aria-label="Skip to start"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-8 w-9 items-center justify-center rounded-lg bg-violet-600 text-white shadow-md shadow-violet-600/25 hover:bg-violet-500 cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSeek(totalDuration)}
            aria-label="Skip to end"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <span className="ml-2 font-mono text-xs text-zinc-300">
            {formatTimecode(playhead)}{' '}
            <span className="text-zinc-600">/</span>{' '}
            <span className="text-zinc-500">{formatTimecode(totalDuration)}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeMasterVolume(editorState.masterVolume > 0 ? 0 : 1)
            }
            aria-label="Toggle master mute"
            className="text-zinc-400 hover:text-white cursor-pointer"
          >
            {editorState.masterVolume === 0 ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={editorState.masterVolume}
            onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
            aria-label="Master volume"
            className="w-20 accent-violet-500 cursor-pointer"
          />
        </div>
      </div>
    </section>
  );
}
