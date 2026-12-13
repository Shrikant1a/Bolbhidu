'use client';

import React from 'react';
import { Bell, Plus, Search, Sparkles } from 'lucide-react';
import { NavSection } from '@/types/studio';

interface HeaderProps {
  activeSection: NavSection;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onCreateNewReel: () => void;
}

const SECTION_TITLES: Record<NavSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Studio Dashboard',
    subtitle: 'Turn raw footage and audio into viral 9:16 Reels & Shorts',
  },
  editor: {
    title: 'Video Editing Workspace',
    subtitle: 'Multi-track timeline, audio waveforms, subtitles & real-time preview',
  },
  uploads: {
    title: 'Media & Asset Uploads',
    subtitle: 'Upload raw footage, style references, and audio tracks',
  },
  projects: {
    title: 'Recent Projects',
    subtitle: 'Track Whisper transcription, XTTS voiceovers, and FFmpeg renders',
  },
  exports: {
    title: 'Export History',
    subtitle: 'Download completed 1080×1920 Instagram Reels & YouTube Shorts',
  },
  settings: {
    title: 'AI & Studio Settings',
    subtitle: 'Configure Supabase, Whisper model size, and XTTS voice presets',
  },
};

export function Header({
  activeSection,
  searchQuery,
  onSearchChange,
  onCreateNewReel,
}: HeaderProps) {
  const meta = SECTION_TITLES[activeSection];

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-zinc-800/80 bg-zinc-950/85 px-4 sm:px-6 lg:px-8 backdrop-blur-xl">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="truncate text-base sm:text-lg font-semibold text-white">
            {meta.title}
          </h1>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300">
            <Sparkles className="h-3 w-3" />
            AI Studio
          </span>
        </div>
        <p className="hidden sm:block truncate text-xs text-zinc-400">
          {meta.subtitle}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative hidden md:block w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects or exports..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 py-1.5 pl-9 pr-3 text-sm text-zinc-200 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <button
          type="button"
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/70 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 cursor-pointer"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-violet-400" />
        </button>

        <button
          type="button"
          onClick={onCreateNewReel}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-lg shadow-violet-600/20 transition hover:from-violet-500 hover:to-indigo-500 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Create New Reel</span>
        </button>
      </div>
    </header>
  );
}
