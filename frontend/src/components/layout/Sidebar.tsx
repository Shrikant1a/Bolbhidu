'use client';

import React from 'react';
import {
  Clapperboard,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Plus,
  Scissors,
  Settings,
  Sparkles,
  UploadCloud,
  Download,
  Cpu,
} from 'lucide-react';
import { NavSection } from '@/types/studio';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onCreateNewReel: () => void;
  userName?: string;
  userEmail?: string;
  onOpenProfile?: () => void;
  onSignOut?: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'editor', label: 'Video Editor', icon: Scissors },
  { id: 'uploads', label: 'Media & Uploads', icon: UploadCloud },
  { id: 'projects', label: 'Recent Projects', icon: FolderKanban },
  { id: 'exports', label: 'Export History', icon: Download },
  { id: 'settings', label: 'AI & Studio Settings', icon: Settings },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  onCreateNewReel,
  userName,
  userEmail,
  onOpenProfile,
  onSignOut,
}: SidebarProps) {
  return (
    <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-zinc-800/80 bg-zinc-950/95 backdrop-blur-xl">
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 px-6 border-b border-zinc-800/80">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 shadow-lg shadow-violet-500/20">
          <Clapperboard className="h-5 w-5 text-white" />
        </div>
        <div>
          <span className="block text-sm font-semibold tracking-tight text-white">
            Viral Reel Studio
          </span>
          <span className="block text-[11px] font-medium text-zinc-400">
            AI Video SaaS v1.0
          </span>
        </div>
      </div>

      {/* Primary CTA */}
      <div className="p-4">
        <button
          type="button"
          onClick={onCreateNewReel}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-indigo-500 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create New Reel
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-2">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                isActive
                  ? 'bg-zinc-900 text-white border border-zinc-800 shadow-sm'
                  : 'text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Icon
                className={`h-4 w-4 ${
                  isActive ? 'text-violet-400' : 'text-zinc-500'
                }`}
              />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* AI Engine Status */}
      <div className="p-4 border-t border-zinc-800/80 space-y-3">
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <Cpu className="h-3.5 w-3.5 text-cyan-400" />
              AI Pipeline Ready
            </span>
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['Whisper', 'XTTS v2', 'FFmpeg'].map((engine) => (
              <span
                key={engine}
                className="rounded-md bg-zinc-800/90 px-2 py-0.5 text-[10px] font-medium text-zinc-300"
              >
                {engine}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 px-1">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left transition hover:bg-zinc-900 cursor-pointer"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-500/20 border border-violet-500/30 text-xs font-semibold text-violet-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-zinc-200">
                {userName || 'Creator Pro Plan'}
              </p>
              <p className="truncate text-[11px] text-zinc-500">
                {userEmail || 'Supabase Auth Ready'}
              </p>
            </div>
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-rose-400 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
