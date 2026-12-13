'use client';

import React from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import { formatDuration } from '@/lib/mediaMetadata';
import { getAssetMediaUrl } from '@/lib/uploadApi';
import { UploadedAsset } from '@/types/studio';

interface AssetPreviewModalProps {
  asset: UploadedAsset | null;
  onClose: () => void;
  onDelete: (asset: UploadedAsset) => void;
}

export function AssetPreviewModal({
  asset,
  onClose,
  onDelete,
}: AssetPreviewModalProps) {
  if (!asset) return null;

  const mediaUrl = getAssetMediaUrl(asset.url);
  const isImage = asset.category === 'style-reference-image';
  const isAudio = asset.category === 'audio';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-white">
              {asset.name}
            </h2>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
              <span>{asset.format}</span>
              <span>·</span>
              <span>Project: {asset.projectId}</span>
              {asset.durationSeconds !== null &&
                asset.durationSeconds !== undefined && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDuration(asset.durationSeconds)}
                    </span>
                  </>
                )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onDelete(asset);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center rounded-xl bg-black/70 p-3 border border-zinc-800/80">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mediaUrl}
              alt={asset.name}
              className="max-h-[65vh] w-auto rounded-lg object-contain"
            />
          ) : isAudio ? (
            <div className="w-full py-8 px-4 space-y-3 text-center">
              <p className="text-xs text-zinc-400">Audio Track Preview</p>
              <audio src={mediaUrl} controls autoPlay className="w-full" />
            </div>
          ) : (
            <video
              src={mediaUrl}
              controls
              autoPlay
              className="max-h-[65vh] w-full rounded-lg bg-black"
            />
          )}
        </div>
      </div>
    </div>
  );
}
