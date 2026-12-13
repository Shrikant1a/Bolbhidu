'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Eye,
  FileAudio,
  FileVideo,
  Image as ImageIcon,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatDuration } from '@/lib/mediaMetadata';
import { getAssetMediaUrl } from '@/lib/uploadApi';
import {
  UploadCategory,
  UploadProgressItem,
  UploadedAsset,
} from '@/types/studio';

interface UploadDropzoneProps {
  title: string;
  description: string;
  targetFolder: string;
  accept: string;
  category: UploadCategory;
  accentClass: string;
  icon: React.ReactNode;
  files: UploadedAsset[];
  uploadingItems: UploadProgressItem[];
  errorMessage: string | null;
  onDismissError: () => void;
  onFilesAdded: (category: UploadCategory, fileList: FileList) => void;
  onPreviewFile: (asset: UploadedAsset) => void;
  onRemoveFile: (asset: UploadedAsset) => void;
  footerSlot?: React.ReactNode;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UploadDropzone({
  title,
  description,
  targetFolder,
  accept,
  category,
  accentClass,
  icon,
  files,
  uploadingItems,
  errorMessage,
  onDismissError,
  onFilesAdded,
  onPreviewFile,
  onRemoveFile,
  footerSlot,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesAdded(category, e.dataTransfer.files);
    }
  };

  return (
    <div className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl border ${accentClass}`}
          >
            {icon}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">{title}</h3>
            <p className="text-xs text-zinc-400">{description}</p>
          </div>
        </div>
        <span className="rounded-md bg-zinc-800/80 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
          /{targetFolder}
        </span>
      </div>

      {errorMessage && (
        <div className="mb-3 flex items-start justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Drop area */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition cursor-pointer ${
          isDragging
            ? 'border-violet-400 bg-violet-500/10'
            : 'border-zinc-700/80 bg-zinc-950/50 hover:border-zinc-600 hover:bg-zinc-950/80'
        }`}
      >
        <UploadCloud className="h-6 w-6 text-zinc-400 mb-1.5" />
        <p className="text-xs font-medium text-zinc-200">
          Drop files here or <span className="text-violet-400">browse</span>
        </p>
        <p className="mt-1 text-[11px] text-zinc-500">{accept}</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFilesAdded(category, e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
      </div>

      {/* Active upload progress bars */}
      {uploadingItems.length > 0 && (
        <ul className="mt-3 space-y-2">
          {uploadingItems.map((item) => (
            <li
              key={item.tempId}
              className="rounded-lg border border-violet-500/30 bg-violet-500/5 px-3 py-2"
            >
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="truncate font-medium text-zinc-200">
                  {item.fileName}
                </span>
                <span className="font-mono text-[11px] text-violet-300">
                  {item.progress}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-150"
                  style={{ width: `${item.progress}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Uploaded file list with thumbnails, duration, preview, and delete */}
      {files.length > 0 && (
        <ul className="mt-3 space-y-2 max-h-56 overflow-y-auto pr-1">
          {files.map((file) => {
            const isImage = file.category === 'style-reference-image';
            const isAudio = file.category === 'audio';
            const thumbSrc =
              file.thumbnailDataUrl ||
              (isImage ? getAssetMediaUrl(file.url) : null);

            return (
              <li
                key={file.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onPreviewFile(file)}
                    title="Preview file"
                    className="relative flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 cursor-pointer group"
                  >
                    {thumbSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt={file.name}
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    ) : isAudio ? (
                      <FileAudio className="h-5 w-5 text-fuchsia-400" />
                    ) : isImage ? (
                      <ImageIcon className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <FileVideo className="h-5 w-5 text-violet-400" />
                    )}
                    {file.durationSeconds !== null &&
                      file.durationSeconds !== undefined && (
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 py-0.2 font-mono text-[9px] text-zinc-100">
                          {formatDuration(file.durationSeconds)}
                        </span>
                      )}
                  </button>

                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {file.name}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                      <span>{file.format}</span>
                      <span>·</span>
                      <span>{formatBytes(file.sizeBytes)}</span>
                      {file.durationSeconds !== null &&
                        file.durationSeconds !== undefined && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 text-zinc-400">
                              <Clock className="h-2.5 w-2.5" />
                              {formatDuration(file.durationSeconds)}
                            </span>
                          </>
                        )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreviewFile(file)}
                    aria-label={`Preview ${file.name}`}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-violet-500/50 hover:text-white transition cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFile(file)}
                    aria-label={`Delete ${file.name}`}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-rose-500/50 hover:text-rose-400 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {footerSlot && (
        <div className="mt-4 pt-3 border-t border-zinc-800/80">{footerSlot}</div>
      )}
    </div>
  );
}
