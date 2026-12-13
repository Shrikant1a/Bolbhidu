'use client';

import React from 'react';
import { CheckCircle2, Download, Eye, FileVideo, Trash2 } from 'lucide-react';
import { getAssetMediaUrl } from '@/lib/uploadApi';
import { ExportRecord } from '@/types/studio';

interface ExportHistoryProps {
  exportsList: ExportRecord[];
  onPreviewExport: (item: ExportRecord) => void;
  onDeleteExport: (item: ExportRecord) => void;
}

function formatSize(record: ExportRecord): string {
  if (record.fileSize) return record.fileSize;
  if (record.sizeBytes) {
    return `${(record.sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return 'MP4';
}

export function ExportHistory({
  exportsList,
  onPreviewExport,
  onDeleteExport,
}: ExportHistoryProps) {
  return (
    <section
      aria-label="Export History"
      className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-white">Export History</h2>
          <p className="text-xs text-zinc-400">
            Rendered MP4 files saved to{' '}
            <span className="font-mono text-zinc-300">/export</span>
          </p>
        </div>
        <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-400">
          {exportsList.length} file{exportsList.length === 1 ? '' : 's'}
        </span>
      </div>

      {exportsList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 py-10 text-center text-xs text-zinc-500">
          No exported reels yet. Run the AI Reel workflow to render your first MP4.
        </div>
      ) : (
        <div className="space-y-3">
          {exportsList.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5 transition hover:border-zinc-700"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                  <FileVideo className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">
                    {item.fileName}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span>{item.platform}</span>
                    <span>·</span>
                    <span>{item.resolution}</span>
                    <span>·</span>
                    <span>{formatSize(item)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    <span>
                      {new Date(item.exportedAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onPreviewExport(item)}
                  aria-label={`Preview ${item.fileName}`}
                  className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:border-violet-500/50 hover:text-white cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>

                <a
                  href={getAssetMediaUrl(item.exportUrl)}
                  download={item.fileName}
                  aria-label={`Download ${item.fileName}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/50 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Download</span>
                </a>

                <button
                  type="button"
                  onClick={() => onDeleteExport(item)}
                  aria-label={`Delete ${item.fileName}`}
                  className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 hover:border-rose-500/50 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
