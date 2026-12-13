'use client';

import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { STYLE_PRESETS } from '@/data/mockStudioData';
import { CreateReelInput, PlatformTarget } from '@/types/studio';

interface CreateReelModalProps {
  isOpen: boolean;
  defaultStylePreset: string;
  defaultXttsEnabled: boolean;
  stagedAssetsCount: number;
  onClose: () => void;
  onCreate: (input: CreateReelInput) => void;
}

export function CreateReelModal({
  isOpen,
  defaultStylePreset,
  defaultXttsEnabled,
  stagedAssetsCount,
  onClose,
  onCreate,
}: CreateReelModalProps) {
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<PlatformTarget>('Instagram Reels');
  const [enableWhisper, setEnableWhisper] = useState(true);
  const [enableXtts, setEnableXtts] = useState(defaultXttsEnabled);
  const [stylePreset, setStylePreset] = useState(defaultStylePreset);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate({
      title: title.trim() || 'Untitled Viral Reel',
      platform,
      enableWhisper,
      enableXtts,
      stylePreset,
    });
    setTitle('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/20 text-violet-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Create New Reel
              </h2>
              <p className="text-xs text-zinc-400">
                {stagedAssetsCount} uploaded asset
                {stagedAssetsCount === 1 ? '' : 's'} ready for pipeline
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Project Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 3 AI Tools That Save 10 Hours/Week"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Target Platform
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as PlatformTarget)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="Instagram Reels">Instagram Reels</option>
                <option value="YouTube Shorts">YouTube Shorts</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Style Preset
              </label>
              <select
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                {STYLE_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
            <label className="flex items-center justify-between text-xs text-zinc-200 cursor-pointer">
              <span>Whisper Auto-Transcription &amp; Dynamic Captions</span>
              <input
                type="checkbox"
                checked={enableWhisper}
                onChange={(e) => setEnableWhisper(e.target.checked)}
                className="h-4 w-4 accent-violet-500"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-zinc-200 cursor-pointer">
              <span>XTTS v2 AI Voiceover Generation</span>
              <input
                type="checkbox"
                checked={enableXtts}
                onChange={(e) => setEnableXtts(e.target.checked)}
                className="h-4 w-4 accent-violet-500"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-indigo-500 cursor-pointer"
            >
              Launch AI Pipeline
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
