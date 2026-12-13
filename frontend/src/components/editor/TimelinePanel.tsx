'use client';

import React, { useRef, useState } from 'react';
import { Captions, Film, Music2, Type, VolumeX } from 'lucide-react';
import { getClipDuration } from '@/lib/waveform';
import {
  TextOverlayItem,
  TimelineAudioClip,
  TimelineEditorState,
  TimelineSubtitleItem,
  TimelineVideoClip,
  UploadedAsset,
} from '@/types/studio';
import { AudioWaveformCanvas } from '@/components/editor/AudioWaveformCanvas';
import { SelectedItemRef } from '@/components/editor/InspectorPanel';

interface TimelinePanelProps {
  editorState: TimelineEditorState;
  playhead: number;
  totalDuration: number;
  zoom: number; // px per second
  selectedItem: SelectedItemRef;
  onSelectItem: (item: SelectedItemRef) => void;
  onSeek: (time: number) => void;
  onDropAssetToVideo: (asset: UploadedAsset) => void;
  onDropAssetToAudio: (asset: UploadedAsset) => void;
  onReorderClips: (fromIndex: number, toIndex: number) => void;
  onBeginDrag: () => TimelineEditorState;
  onEndDrag: (snapshotBeforeDrag: TimelineEditorState) => void;
  onTransientUpdateClip: (id: string, patch: Partial<TimelineVideoClip>) => void;
  onTransientUpdateAudio: (id: string, patch: Partial<TimelineAudioClip>) => void;
  onTransientUpdateSubtitle: (
    id: string,
    patch: Partial<TimelineSubtitleItem>
  ) => void;
  onTransientUpdateOverlay: (
    id: string,
    patch: Partial<TextOverlayItem>
  ) => void;
}

const TRACK_LABEL_WIDTH = 136;

export function TimelinePanel({
  editorState,
  playhead,
  totalDuration,
  zoom,
  selectedItem,
  onSelectItem,
  onSeek,
  onDropAssetToVideo,
  onDropAssetToAudio,
  onReorderClips,
  onBeginDrag,
  onEndDrag,
  onTransientUpdateClip,
  onTransientUpdateAudio,
  onTransientUpdateSubtitle,
  onTransientUpdateOverlay,
}: TimelinePanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [draggedClipIndex, setDraggedClipIndex] = useState<number | null>(null);
  const [videoDropActive, setVideoDropActive] = useState(false);
  const [audioDropActive, setAudioDropActive] = useState(false);

  const timelineWidth = Math.max(760, Math.ceil((totalDuration + 4) * zoom));
  const tickStep = zoom >= 80 ? 1 : zoom >= 45 ? 2 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= Math.ceil(totalDuration + 3); t += tickStep) {
    ticks.push(t);
  }

  const seekFromClientX = (clientX: number, targetEl: HTMLElement) => {
    const rect = targetEl.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    const time = Math.min(totalDuration, Math.max(0, x / zoom));
    onSeek(Number(time.toFixed(2)));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    seekFromClientX(e.clientX, el);

    const onMove = (moveEvt: PointerEvent) => seekFromClientX(moveEvt.clientX, el);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startTrimDrag = (
    e: React.PointerEvent,
    clip: TimelineVideoClip,
    edge: 'left' | 'right'
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    const origStart = clip.sourceStart;
    const origEnd = clip.sourceEnd;
    const snapshot = onBeginDrag();

    const onMove = (moveEvt: PointerEvent) => {
      const deltaSec = (moveEvt.clientX - startX) / zoom;
      if (edge === 'left') {
        const nextStart = Math.max(
          0,
          Math.min(origEnd - 0.3, origStart + deltaSec)
        );
        onTransientUpdateClip(clip.id, {
          sourceStart: Number(nextStart.toFixed(2)),
        });
      } else {
        const nextEnd = Math.min(
          clip.maxSourceDuration,
          Math.max(origStart + 0.3, origEnd + deltaSec)
        );
        onTransientUpdateClip(clip.id, {
          sourceEnd: Number(nextEnd.toFixed(2)),
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onEndDrag(snapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startTimeBlockDrag = <T extends { id: string; start: number }>(
    e: React.PointerEvent,
    item: T,
    mode: 'move' | 'resize-end',
    currentEnd: number,
    onUpdate: (id: string, patch: Partial<T & { end: number }>) => void
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    const origStart = item.start;
    const origDur = Math.max(0.3, currentEnd - origStart);
    const snapshot = onBeginDrag();

    const onMove = (moveEvt: PointerEvent) => {
      const deltaSec = (moveEvt.clientX - startX) / zoom;
      if (mode === 'move') {
        const nextStart = Math.max(0, origStart + deltaSec);
        onUpdate(item.id, {
          start: Number(nextStart.toFixed(2)),
          end: Number((nextStart + origDur).toFixed(2)),
        } as Partial<T & { end: number }>);
      } else {
        const nextEnd = Math.max(origStart + 0.3, currentEnd + deltaSec);
        onUpdate(item.id, {
          end: Number(nextEnd.toFixed(2)),
        } as Partial<T & { end: number }>);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onEndDrag(snapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startAudioOffsetDrag = (
    e: React.PointerEvent,
    track: TimelineAudioClip
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    const origStart = track.start;
    const snapshot = onBeginDrag();

    const onMove = (moveEvt: PointerEvent) => {
      const deltaSec = (moveEvt.clientX - startX) / zoom;
      const nextStart = Math.max(0, origStart + deltaSec);
      onTransientUpdateAudio(track.id, {
        start: Number(nextStart.toFixed(2)),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onEndDrag(snapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const parseDroppedAsset = (
    e: React.DragEvent
  ): UploadedAsset | null => {
    const raw = e.dataTransfer.getData('application/x-vrs-asset');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UploadedAsset;
    } catch {
      return null;
    }
  };

  return (
    <section
      aria-label="Multi-Track Video Timeline"
      className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 overflow-hidden"
    >
      <div className="flex overflow-x-auto" ref={scrollRef}>
        {/* Sticky Left Track Headers */}
        <div
          style={{ width: `${TRACK_LABEL_WIDTH}px`, minWidth: `${TRACK_LABEL_WIDTH}px` }}
          className="sticky left-0 z-20 flex flex-col border-r border-zinc-800 bg-zinc-950/95 backdrop-blur-md"
        >
          <div className="h-8 border-b border-zinc-800 px-3 flex items-center text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Tracks
          </div>
          <div className="h-16 border-b border-zinc-800/80 px-3 flex items-center gap-2 text-xs font-medium text-violet-300">
            <Film className="h-3.5 w-3.5 shrink-0" />
            <span>Video V1</span>
          </div>
          <div className="h-14 border-b border-zinc-800/80 px-3 flex items-center gap-2 text-xs font-medium text-cyan-300">
            <Music2 className="h-3.5 w-3.5 shrink-0" />
            <span>Audio A1</span>
          </div>
          <div className="h-11 border-b border-zinc-800/80 px-3 flex items-center gap-2 text-xs font-medium text-emerald-300">
            <Captions className="h-3.5 w-3.5 shrink-0" />
            <span>Subtitles</span>
          </div>
          <div className="h-11 px-3 flex items-center gap-2 text-xs font-medium text-amber-300">
            <Type className="h-3.5 w-3.5 shrink-0" />
            <span>Text FX</span>
          </div>
        </div>

        {/* Scrollable Track Lanes */}
        <div
          style={{ width: `${timelineWidth}px`, minWidth: `${timelineWidth}px` }}
          className="relative flex flex-col bg-zinc-950/60 select-none"
        >
          {/* Time Ruler */}
          <div
            onPointerDown={handleRulerPointerDown}
            className="relative h-8 border-b border-zinc-800 bg-zinc-900/60 cursor-pointer"
          >
            {ticks.map((t) => (
              <div
                key={t}
                style={{ left: `${t * zoom}px` }}
                className="absolute top-0 bottom-0 border-l border-zinc-700/70 pl-1 text-[10px] font-mono text-zinc-500 flex items-center"
              >
                {t}s
              </div>
            ))}
          </div>

          {/* Playhead Vertical Line */}
          <div
            style={{ left: `${playhead * zoom}px` }}
            className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]"
          >
            <div className=" -ml-1.5 h-3 w-3.5 rounded-b-sm bg-rose-500" />
          </div>

          {/* Track 1: Video Track (Sequential Clips with Drag-Drop & Trim) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setVideoDropActive(true);
            }}
            onDragLeave={() => setVideoDropActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setVideoDropActive(false);
              const asset = parseDroppedAsset(e);
              if (asset && asset.category === 'raw-footage') {
                onDropAssetToVideo(asset);
              }
            }}
            className={`relative h-16 border-b border-zinc-800/80 flex items-center px-1 gap-0.5 transition ${
              videoDropActive ? 'bg-violet-500/10' : ''
            }`}
          >
            {editorState.clips.length === 0 ? (
              <div className="px-4 text-[11px] text-zinc-600">
                Drop video clips here from Media Bin
              </div>
            ) : (
              editorState.clips.map((clip, idx) => {
                const dur = getClipDuration(clip);
                const widthPx = Math.max(36, dur * zoom);
                const isSelected =
                  selectedItem?.type === 'video' && selectedItem.id === clip.id;

                return (
                  <div
                    key={clip.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedClipIndex(idx);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (draggedClipIndex !== null) {
                        e.preventDefault();
                      }
                    }}
                    onDrop={(e) => {
                      if (
                        draggedClipIndex !== null &&
                        draggedClipIndex !== idx
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        onReorderClips(draggedClipIndex, idx);
                        setDraggedClipIndex(null);
                      }
                    }}
                    onDragEnd={() => setDraggedClipIndex(null)}
                    onClick={() => onSelectItem({ type: 'video', id: clip.id })}
                    style={{ width: `${widthPx}px`, minWidth: `${widthPx}px` }}
                    className={`group relative h-12 rounded-lg border overflow-hidden flex items-center px-2 transition cursor-pointer ${
                      isSelected
                        ? 'border-violet-400 bg-violet-600/25 ring-1 ring-violet-400/60'
                        : 'border-violet-500/40 bg-violet-950/60 hover:border-violet-400/70'
                    }`}
                  >
                    {/* Left Trim Handle */}
                    <div
                      onPointerDown={(e) => startTrimDrag(e, clip, 'left')}
                      title="Drag to trim clip start"
                      className="absolute left-0 top-0 bottom-0 w-2 bg-violet-400/40 hover:bg-violet-300 cursor-ew-resize z-10"
                    />

                    {clip.thumbnailDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={clip.thumbnailDataUrl}
                        alt=""
                        className="mr-2 h-8 w-8 shrink-0 rounded object-cover opacity-80 pointer-events-none"
                      />
                    )}

                    <div className="min-w-0 flex-1 pointer-events-none">
                      <p className="truncate text-[11px] font-medium text-zinc-100">
                        {clip.title}
                      </p>
                      <p className="text-[10px] font-mono text-violet-300">
                        {dur.toFixed(1)}s
                      </p>
                    </div>

                    {/* Right Trim Handle */}
                    <div
                      onPointerDown={(e) => startTrimDrag(e, clip, 'right')}
                      title="Drag to trim clip end / duration"
                      className="absolute right-0 top-0 bottom-0 w-2 bg-violet-400/40 hover:bg-violet-300 cursor-ew-resize z-10"
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* Track 2: Audio Track with Real Waveform */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setAudioDropActive(true);
            }}
            onDragLeave={() => setAudioDropActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setAudioDropActive(false);
              const asset = parseDroppedAsset(e);
              if (asset && asset.category === 'audio') {
                onDropAssetToAudio(asset);
              }
            }}
            className={`relative h-14 border-b border-zinc-800/80 transition ${
              audioDropActive ? 'bg-cyan-500/10' : ''
            }`}
          >
            {editorState.audioTracks.length === 0 ? (
              <div className="flex h-full items-center px-4 text-[11px] text-zinc-600">
                Drop audio tracks here from Media Bin
              </div>
            ) : (
              editorState.audioTracks.map((track) => {
                const dur = getClipDuration(track);
                const widthPx = Math.max(48, dur * zoom);
                const leftPx = track.start * zoom;
                const isSelected =
                  selectedItem?.type === 'audio' &&
                  selectedItem.id === track.id;

                return (
                  <div
                    key={track.id}
                    onClick={() =>
                      onSelectItem({ type: 'audio', id: track.id })
                    }
                    onPointerDown={(e) => startAudioOffsetDrag(e, track)}
                    style={{
                      left: `${leftPx}px`,
                      width: `${widthPx}px`,
                    }}
                    className={`absolute top-1.5 bottom-1.5 rounded-lg border overflow-hidden flex items-center px-2 cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-950/70 ring-1 ring-cyan-400/60'
                        : 'border-cyan-500/40 bg-cyan-950/40 hover:border-cyan-400/70'
                    }`}
                  >
                    <AudioWaveformCanvas
                      url={track.url}
                      volume={track.volume}
                      muted={track.muted}
                      widthPx={widthPx - 16}
                      heightPx={34}
                    />
                    <div className="absolute left-2 top-0.5 flex items-center gap-1 rounded bg-zinc-950/75 px-1.5 py-0.2 text-[10px] text-cyan-200 pointer-events-none">
                      {track.muted && (
                        <VolumeX className="h-2.5 w-2.5 text-rose-400" />
                      )}
                      <span className="truncate max-w-[120px]">
                        {track.title}
                      </span>
                      <span className="font-mono text-cyan-400">
                        {Math.round(track.volume * 100)}%
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Track 3: Subtitle Track */}
          <div className="relative h-11 border-b border-zinc-800/80">
            {editorState.subtitles.map((sub) => {
              const dur = Math.max(0.3, sub.end - sub.start);
              const widthPx = Math.max(32, dur * zoom);
              const leftPx = sub.start * zoom;
              const isSelected =
                selectedItem?.type === 'subtitle' && selectedItem.id === sub.id;

              return (
                <div
                  key={sub.id}
                  onClick={() =>
                    onSelectItem({ type: 'subtitle', id: sub.id })
                  }
                  onPointerDown={(e) =>
                    startTimeBlockDrag(
                      e,
                      sub,
                      'move',
                      sub.end,
                      onTransientUpdateSubtitle
                    )
                  }
                  style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                  className={`absolute top-1.5 bottom-1.5 rounded-md border px-2 flex items-center cursor-grab active:cursor-grabbing ${
                    isSelected
                      ? 'border-emerald-400 bg-emerald-500/25 ring-1 ring-emerald-400/60'
                      : 'border-emerald-500/40 bg-emerald-950/50 hover:border-emerald-400/70'
                  }`}
                >
                  <span className="truncate text-[11px] text-emerald-100 pointer-events-none">
                    {sub.text}
                  </span>
                  <div
                    onPointerDown={(e) =>
                      startTimeBlockDrag(
                        e,
                        sub,
                        'resize-end',
                        sub.end,
                        onTransientUpdateSubtitle
                      )
                    }
                    className="absolute right-0 top-0 bottom-0 w-1.5 bg-emerald-400/50 hover:bg-emerald-300 cursor-ew-resize"
                  />
                </div>
              );
            })}
          </div>

          {/* Track 4: Text Overlays Track */}
          <div className="relative h-11">
            {editorState.textOverlays.map((overlay) => {
              const dur = Math.max(0.3, overlay.end - overlay.start);
              const widthPx = Math.max(32, dur * zoom);
              const leftPx = overlay.start * zoom;
              const isSelected =
                selectedItem?.type === 'overlay' &&
                selectedItem.id === overlay.id;

              return (
                <div
                  key={overlay.id}
                  onClick={() =>
                    onSelectItem({ type: 'overlay', id: overlay.id })
                  }
                  onPointerDown={(e) =>
                    startTimeBlockDrag(
                      e,
                      overlay,
                      'move',
                      overlay.end,
                      onTransientUpdateOverlay
                    )
                  }
                  style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                  className={`absolute top-1.5 bottom-1.5 rounded-md border px-2 flex items-center cursor-grab active:cursor-grabbing ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/25 ring-1 ring-amber-400/60'
                      : 'border-amber-500/40 bg-amber-950/50 hover:border-amber-400/70'
                  }`}
                >
                  <span className="truncate text-[11px] text-amber-100 pointer-events-none">
                    {overlay.text}
                  </span>
                  <div
                    onPointerDown={(e) =>
                      startTimeBlockDrag(
                        e,
                        overlay,
                        'resize-end',
                        overlay.end,
                        onTransientUpdateOverlay
                      )
                    }
                    className="absolute right-0 top-0 bottom-0 w-1.5 bg-amber-400/50 hover:bg-amber-300 cursor-ew-resize"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
