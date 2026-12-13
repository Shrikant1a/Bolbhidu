'use client';

import React from 'react';
import { Film, GripVertical, Music2, Plus, UploadCloud } from 'lucide-react';
import { formatTimecode } from '@/lib/waveform';
import { UploadedAsset } from '@/types/studio';

interface MediaBinPanelProps {
  assets: UploadedAsset[];
  onAddVideoClip: (asset: UploadedAsset) => void;
  onAddAudioClip: (asset: UploadedAsset) => void;
  onGoToUploads: () => void;
}

export function MediaBinPanel({
  assets,
  onAddVideoClip,
  onAddAudioClip,
  onGoToUploads,
}: MediaBinPanelProps) {
  const videoAssets = assets.filter((a) => a.category === 'raw-footage');
  const audioAssets = assets.filter((a) => a.category === 'audio');

  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    asset: UploadedAsset
  ) => {
    e.dataTransfer.setData('application/x-vrs-asset', JSON.stringify(asset));
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/60 overflow-hidden h-full">
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
            Project Media Bin
          </h2>
          <p className="text-[11px] text-zinc-500">
            Drag clips onto timeline tracks
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToUploads}
          title="Upload more media"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300 hover:border-violet-500/50 hover:text-white cursor-pointer"
        >
          <UploadCloud className="h-3 w-3" />
          Upload
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 max-h-[420px]">
        {/* Video Clips */}
        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5 text-violet-400" />
              Video Footage ({videoAssets.length})
            </span>
          </div>

          {videoAssets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-4 text-center text-[11px] text-zinc-500">
              No raw footage uploaded for this project yet.
            </div>
          ) : (
            <div className="space-y-2">
              {videoAssets.map((asset) => (
                <div
                  key={asset.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, asset)}
                  className="group flex items-center gap-2.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 p-2 transition hover:border-violet-500/50 cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600 group-hover:text-zinc-400" />
                  <div className="relative h-10 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                    {asset.thumbnailDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={asset.thumbnailDataUrl}
                        alt={asset.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Film className="h-4 w-4 text-zinc-600" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {asset.name}
                    </p>
                    <p className="text-[10px] font-mono text-zinc-500">
                      {asset.format} ·{' '}
                      {asset.durationSeconds
                        ? formatTimecode(asset.durationSeconds)
                        : '00:08.0'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddVideoClip(asset)}
                    title="Add to video timeline"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:border-violet-500 hover:bg-violet-600 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Audio Tracks */}
        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Music2 className="h-3.5 w-3.5 text-cyan-400" />
              Audio &amp; Voiceovers ({audioAssets.length})
            </span>
          </div>

          {audioAssets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-4 text-center text-[11px] text-zinc-500">
              No audio tracks uploaded yet.
            </div>
          ) : (
            <div className="space-y-2">
              {audioAssets.map((asset) => (
                <div
                  key={asset.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, asset)}
                  className="group flex items-center gap-2.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 p-2 transition hover:border-cyan-500/50 cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600 group-hover:text-zinc-400" />
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                    <Music2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {asset.name}
                    </p>
                    <p className="text-[10px] font-mono text-zinc-500">
                      {asset.format} ·{' '}
                      {asset.durationSeconds
                        ? formatTimecode(asset.durationSeconds)
                        : '00:15.0'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddAudioClip(asset)}
                    title="Add to audio timeline"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:border-cyan-500 hover:bg-cyan-600 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
