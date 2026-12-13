'use client';

import React from 'react';
import {
  FolderKanban,
  Image as ImageIcon,
  Mic,
  Palette,
  Video,
} from 'lucide-react';
import { STYLE_PRESETS } from '@/data/mockStudioData';
import {
  ReelProject,
  UploadCategory,
  UploadProgressItem,
  UploadedAsset,
} from '@/types/studio';
import { UploadDropzone } from './UploadDropzone';

interface MediaUploadGridProps {
  projects: ReelProject[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  assets: UploadedAsset[];
  uploadingItems: UploadProgressItem[];
  errorsByCategory: Partial<Record<UploadCategory, string | null>>;
  onDismissError: (category: UploadCategory) => void;
  selectedStylePreset: string;
  xttsEnabled: boolean;
  onSelectStylePreset: (preset: string) => void;
  onToggleXtts: (enabled: boolean) => void;
  onFilesAdded: (category: UploadCategory, files: FileList) => void;
  onPreviewFile: (asset: UploadedAsset) => void;
  onRemoveFile: (asset: UploadedAsset) => void;
}

export function MediaUploadGrid({
  projects,
  selectedProjectId,
  onSelectProject,
  assets,
  uploadingItems,
  errorsByCategory,
  onDismissError,
  selectedStylePreset,
  xttsEnabled,
  onSelectStylePreset,
  onToggleXtts,
  onFilesAdded,
  onPreviewFile,
  onRemoveFile,
}: MediaUploadGridProps) {
  const byCategory = (cat: UploadCategory) =>
    assets.filter((a) => a.category === cat);
  const progressFor = (cat: UploadCategory) =>
    uploadingItems.filter((u) => u.category === cat);

  return (
    <section aria-label="Media Upload Sections" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <FolderKanban className="h-4 w-4 text-violet-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">
              AI Production Inputs
            </h2>
            <p className="text-xs text-zinc-400">
              Uploaded files are organized by project on the backend
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label
            htmlFor="upload-project-select"
            className="text-xs font-medium text-zinc-400 shrink-0"
          >
            Active Project:
          </label>
          <select
            id="upload-project-select"
            value={selectedProjectId}
            onChange={(e) => onSelectProject(e.target.value)}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-100 focus:border-violet-500 focus:outline-none"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.id})
              </option>
            ))}
          </select>
          <span className="hidden sm:inline text-xs text-zinc-500">
            {assets.length} file{assets.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* 1. Upload Raw Videos (MP4, MOV, WEBM) */}
        <UploadDropzone
          title="Upload Raw Footage"
          description="Raw videos (MP4, MOV, WEBM) up to 500 MB"
          targetFolder={`raw-footage/${selectedProjectId}`}
          accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
          category="raw-footage"
          accentClass="border-violet-500/30 bg-violet-500/10 text-violet-400"
          icon={<Video className="h-5 w-5" />}
          files={byCategory('raw-footage')}
          uploadingItems={progressFor('raw-footage')}
          errorMessage={errorsByCategory['raw-footage'] ?? null}
          onDismissError={() => onDismissError('raw-footage')}
          onFilesAdded={onFilesAdded}
          onPreviewFile={onPreviewFile}
          onRemoveFile={onRemoveFile}
        />

        {/* 2. Upload Reference Videos */}
        <UploadDropzone
          title="Upload Style Reference Video"
          description="Reference reels (MP4, MOV, WEBM) for pacing & cuts"
          targetFolder={`style-reference/${selectedProjectId}/videos`}
          accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
          category="style-reference-video"
          accentClass="border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
          icon={<Palette className="h-5 w-5" />}
          files={byCategory('style-reference-video')}
          uploadingItems={progressFor('style-reference-video')}
          errorMessage={errorsByCategory['style-reference-video'] ?? null}
          onDismissError={() => onDismissError('style-reference-video')}
          onFilesAdded={onFilesAdded}
          onPreviewFile={onPreviewFile}
          onRemoveFile={onRemoveFile}
          footerSlot={
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-zinc-400">
                Or choose a viral style preset
              </label>
              <select
                value={selectedStylePreset}
                onChange={(e) => onSelectStylePreset(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-cyan-500 focus:outline-none"
              >
                {STYLE_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </div>
          }
        />

        {/* 3. Upload Reference Images */}
        <UploadDropzone
          title="Upload Reference Images"
          description="Color grading, thumbnails & framing (PNG, JPG, WEBP)"
          targetFolder={`style-reference/${selectedProjectId}/images`}
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          category="style-reference-image"
          accentClass="border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
          icon={<ImageIcon className="h-5 w-5" />}
          files={byCategory('style-reference-image')}
          uploadingItems={progressFor('style-reference-image')}
          errorMessage={errorsByCategory['style-reference-image'] ?? null}
          onDismissError={() => onDismissError('style-reference-image')}
          onFilesAdded={onFilesAdded}
          onPreviewFile={onPreviewFile}
          onRemoveFile={onRemoveFile}
        />

        {/* 4. Upload MP3 and WAV Audio */}
        <UploadDropzone
          title="Audio Upload"
          description="Voiceovers, music & XTTS samples (MP3, WAV)"
          targetFolder={`raw-footage/${selectedProjectId}/audio`}
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          category="audio"
          accentClass="border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-400"
          icon={<Mic className="h-5 w-5" />}
          files={byCategory('audio')}
          uploadingItems={progressFor('audio')}
          errorMessage={errorsByCategory.audio ?? null}
          onDismissError={() => onDismissError('audio')}
          onFilesAdded={onFilesAdded}
          onPreviewFile={onPreviewFile}
          onRemoveFile={onRemoveFile}
          footerSlot={
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <span className="block text-xs font-medium text-zinc-200">
                  XTTS AI Voice Cloning
                </span>
                <span className="block text-[11px] text-zinc-500">
                  Synthesize voiceover from uploaded audio sample
                </span>
              </div>
              <input
                type="checkbox"
                checked={xttsEnabled}
                onChange={(e) => onToggleXtts(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-violet-500"
              />
            </label>
          }
        />
      </div>
    </section>
  );
}
