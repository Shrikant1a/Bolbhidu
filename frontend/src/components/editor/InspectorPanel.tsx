'use client';

import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  Film,
  Music2,
  Plus,
  Scissors,
  Trash2,
  Type,
  Volume2,
} from 'lucide-react';
import { getClipDuration } from '@/lib/waveform';
import {
  MotionEffectOption,
  SubtitleStyleConfig,
  TextOverlayItem,
  TimelineAudioClip,
  TimelineSubtitleItem,
  TimelineVideoClip,
  TransitionOption,
} from '@/types/studio';

export type SelectedItemRef =
  | { type: 'video'; id: string }
  | { type: 'audio'; id: string }
  | { type: 'subtitle'; id: string }
  | { type: 'overlay'; id: string }
  | null;

interface InspectorPanelProps {
  selectedItem: SelectedItemRef;
  videoClip: TimelineVideoClip | null;
  audioClip: TimelineAudioClip | null;
  subtitleItem: TimelineSubtitleItem | null;
  overlayItem: TextOverlayItem | null;
  subtitleStyle: SubtitleStyleConfig;
  onUpdateVideoClip: (id: string, patch: Partial<TimelineVideoClip>) => void;
  onReorderVideoClip: (id: string, direction: -1 | 1) => void;
  onSplitAtPlayhead: () => void;
  onDeleteSelected: () => void;
  onUpdateAudioClip: (id: string, patch: Partial<TimelineAudioClip>) => void;
  onUpdateSubtitle: (id: string, patch: Partial<TimelineSubtitleItem>) => void;
  onAddSubtitle: () => void;
  onUpdateSubtitleStyle: (patch: Partial<SubtitleStyleConfig>) => void;
  onUpdateOverlay: (id: string, patch: Partial<TextOverlayItem>) => void;
  onAddOverlay: () => void;
}

const TRANSITIONS: TransitionOption[] = [
  'cut',
  'fade',
  'dissolve',
  'zoomin',
  'slideleft',
  'slideright',
  'wipeleft',
];

const MOTIONS: MotionEffectOption[] = [
  'dynamic_auto',
  'ken_burns_in',
  'ken_burns_out',
  'punch_in',
  'pan_left',
  'pan_right',
  'none',
];

export function InspectorPanel({
  selectedItem,
  videoClip,
  audioClip,
  subtitleItem,
  overlayItem,
  subtitleStyle,
  onUpdateVideoClip,
  onReorderVideoClip,
  onSplitAtPlayhead,
  onDeleteSelected,
  onUpdateAudioClip,
  onUpdateSubtitle,
  onAddSubtitle,
  onUpdateSubtitleStyle,
  onUpdateOverlay,
  onAddOverlay,
}: InspectorPanelProps) {
  return (
    <aside className="flex flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/60 overflow-hidden h-full">
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
          Inspector
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onAddOverlay}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-amber-300 hover:border-amber-500/50 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Text
          </button>
          <button
            type="button"
            onClick={onAddSubtitle}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-emerald-300 hover:border-emerald-500/50 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Sub
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 max-h-[420px] text-xs">
        {/* 1. Video Clip Inspector */}
        {selectedItem?.type === 'video' && videoClip && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium text-violet-300">
                <Film className="h-3.5 w-3.5" />
                Video Clip
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onReorderVideoClip(videoClip.id, -1)}
                  title="Move clip earlier"
                  className="rounded-md border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onReorderVideoClip(videoClip.id, 1)}
                  title="Move clip later"
                  className="rounded-md border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white cursor-pointer"
                >
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            <p className="truncate rounded-lg bg-zinc-950/80 px-2.5 py-1.5 font-medium text-zinc-200 border border-zinc-800">
              {videoClip.title}
            </p>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Trim In (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={Math.max(0, videoClip.sourceEnd - 0.2)}
                  value={videoClip.sourceStart}
                  onChange={(e) => {
                    const val = Math.max(
                      0,
                      Math.min(
                        videoClip.sourceEnd - 0.2,
                        Number(e.target.value) || 0
                      )
                    );
                    onUpdateVideoClip(videoClip.id, {
                      sourceStart: Number(val.toFixed(2)),
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Trim Out (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={videoClip.sourceStart + 0.2}
                  max={videoClip.maxSourceDuration}
                  value={videoClip.sourceEnd}
                  onChange={(e) => {
                    const val = Math.min(
                      videoClip.maxSourceDuration,
                      Math.max(
                        videoClip.sourceStart + 0.2,
                        Number(e.target.value) || 0.2
                      )
                    );
                    onUpdateVideoClip(videoClip.id, {
                      sourceEnd: Number(val.toFixed(2)),
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Duration (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0.2}
                  max={Math.max(
                    0.2,
                    videoClip.maxSourceDuration - videoClip.sourceStart
                  )}
                  value={getClipDuration(videoClip)}
                  onChange={(e) => {
                    const nextDur = Math.max(0.2, Number(e.target.value) || 0.2);
                    const nextEnd = Math.min(
                      videoClip.maxSourceDuration,
                      videoClip.sourceStart + nextDur
                    );
                    onUpdateVideoClip(videoClip.id, {
                      sourceEnd: Number(nextEnd.toFixed(2)),
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-violet-300"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 text-zinc-400">
                  <Volume2 className="h-3.5 w-3.5" />
                  Clip Audio Volume
                </span>
                <span className="font-mono text-zinc-200">
                  {Math.round(videoClip.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={videoClip.volume}
                onChange={(e) =>
                  onUpdateVideoClip(videoClip.id, {
                    volume: Number(e.target.value),
                    muted: Number(e.target.value) === 0,
                  })
                }
                className="w-full accent-violet-500 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Transition</span>
                <select
                  value={videoClip.transition}
                  onChange={(e) =>
                    onUpdateVideoClip(videoClip.id, {
                      transition: e.target.value as TransitionOption,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-zinc-200"
                >
                  {TRANSITIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Motion</span>
                <select
                  value={videoClip.motionEffect}
                  onChange={(e) =>
                    onUpdateVideoClip(videoClip.id, {
                      motionEffect: e.target.value as MotionEffectOption,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-zinc-200"
                >
                  {MOTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onSplitAtPlayhead}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 py-1.5 text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
              >
                <Scissors className="h-3.5 w-3.5" />
                Split Clip
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 py-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        )}

        {/* 2. Audio Clip Inspector */}
        {selectedItem?.type === 'audio' && audioClip && (
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-cyan-300">
              <Music2 className="h-3.5 w-3.5" />
              Audio Track ({audioClip.kind})
            </span>

            <p className="truncate rounded-lg bg-zinc-950/80 px-2.5 py-1.5 font-medium text-zinc-200 border border-zinc-800">
              {audioClip.title}
            </p>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400">Volume</span>
                <span className="font-mono text-cyan-300">
                  {Math.round(audioClip.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={audioClip.volume}
                onChange={(e) =>
                  onUpdateAudioClip(audioClip.id, {
                    volume: Number(e.target.value),
                    muted: Number(e.target.value) === 0,
                  })
                }
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Start (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={audioClip.start}
                  onChange={(e) =>
                    onUpdateAudioClip(audioClip.id, {
                      start: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Duration (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0.5}
                  max={audioClip.maxSourceDuration}
                  value={getClipDuration(audioClip)}
                  onChange={(e) => {
                    const dur = Math.max(0.5, Number(e.target.value) || 0.5);
                    onUpdateAudioClip(audioClip.id, {
                      sourceEnd: Math.min(
                        audioClip.maxSourceDuration,
                        audioClip.sourceStart + dur
                      ),
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-cyan-300"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateAudioClip(audioClip.id, { muted: !audioClip.muted })
                }
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 text-zinc-200 hover:border-zinc-700 cursor-pointer"
              >
                {audioClip.muted ? 'Unmute' : 'Mute'}
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="flex-1 rounded-lg border border-rose-500/40 bg-rose-500/10 py-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {/* 3. Text Overlay Inspector */}
        {selectedItem?.type === 'overlay' && overlayItem && (
          <div className="space-y-3.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
              <Type className="h-3.5 w-3.5" />
              Text Overlay
            </span>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">Overlay Text</span>
              <input
                type="text"
                value={overlayItem.text}
                onChange={(e) =>
                  onUpdateOverlay(overlayItem.id, { text: e.target.value })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Start (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={overlayItem.start}
                  onChange={(e) =>
                    onUpdateOverlay(overlayItem.id, {
                      start: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">End (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={overlayItem.start + 0.2}
                  value={overlayItem.end}
                  onChange={(e) =>
                    onUpdateOverlay(overlayItem.id, {
                      end: Math.max(
                        overlayItem.start + 0.2,
                        Number(e.target.value) || 0.2
                      ),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">
                  X Position ({overlayItem.x}%)
                </span>
                <input
                  type="range"
                  min={10}
                  max={90}
                  value={overlayItem.x}
                  onChange={(e) =>
                    onUpdateOverlay(overlayItem.id, {
                      x: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">
                  Y Position ({overlayItem.y}%)
                </span>
                <input
                  type="range"
                  min={10}
                  max={90}
                  value={overlayItem.y}
                  onChange={(e) =>
                    onUpdateOverlay(overlayItem.id, {
                      y: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Size</span>
                <input
                  type="number"
                  min={18}
                  max={96}
                  value={overlayItem.fontSize}
                  onChange={(e) =>
                    onUpdateOverlay(overlayItem.id, {
                      fontSize: Number(e.target.value) || 36,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Color</span>
                <input
                  type="color"
                  value={overlayItem.color}
                  onChange={(e) =>
                    onUpdateOverlay(overlayItem.id, { color: e.target.value })
                  }
                  className="h-8 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Bg Pill</span>
                <input
                  type="color"
                  value={
                    overlayItem.backgroundColor.startsWith('#')
                      ? overlayItem.backgroundColor
                      : '#000000'
                  }
                  onChange={(e) =>
                    onUpdateOverlay(overlayItem.id, {
                      backgroundColor: e.target.value,
                    })
                  }
                  className="h-8 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 cursor-pointer"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full rounded-lg border border-rose-500/40 bg-rose-500/10 py-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              Delete Overlay
            </button>
          </div>
        )}

        {/* 4. Subtitle Segment Inspector */}
        {selectedItem?.type === 'subtitle' && subtitleItem && (
          <div className="space-y-3.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
              <Captions className="h-3.5 w-3.5" />
              Subtitle Segment
            </span>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">Caption Text</span>
              <textarea
                rows={2}
                value={subtitleItem.text}
                onChange={(e) =>
                  onUpdateSubtitle(subtitleItem.id, { text: e.target.value })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Start (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={subtitleItem.start}
                  onChange={(e) =>
                    onUpdateSubtitle(subtitleItem.id, {
                      start: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">End (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={subtitleItem.start + 0.2}
                  value={subtitleItem.end}
                  onChange={(e) =>
                    onUpdateSubtitle(subtitleItem.id, {
                      end: Math.max(
                        subtitleItem.start + 0.2,
                        Number(e.target.value) || 0.2
                      ),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-100"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full rounded-lg border border-rose-500/40 bg-rose-500/10 py-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              Delete Subtitle
            </button>
          </div>
        )}

        {/* Global Subtitle Position & Style (always accessible) */}
        <div className="border-t border-zinc-800/80 pt-4 space-y-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Subtitle Position &amp; Style
          </span>

          <div className="grid grid-cols-3 gap-1.5">
            {(['top', 'center', 'bottom'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => onUpdateSubtitleStyle({ position: pos })}
                className={`rounded-lg border py-1.5 text-[11px] font-medium capitalize transition cursor-pointer ${
                  (subtitleStyle.position || 'bottom') === pos
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {pos}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-zinc-400">Font Size</span>
              <input
                type="number"
                min={24}
                max={96}
                value={subtitleStyle.size}
                onChange={(e) =>
                  onUpdateSubtitleStyle({ size: Number(e.target.value) || 48 })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-zinc-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-zinc-400">Text</span>
              <input
                type="color"
                value={subtitleStyle.color}
                onChange={(e) =>
                  onUpdateSubtitleStyle({ color: e.target.value })
                }
                className="h-8 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-zinc-400">Highlight</span>
              <input
                type="color"
                value={subtitleStyle.highlightColor}
                onChange={(e) =>
                  onUpdateSubtitleStyle({ highlightColor: e.target.value })
                }
                className="h-8 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 cursor-pointer"
              />
            </label>
          </div>
        </div>
      </div>
    </aside>
  );
}
