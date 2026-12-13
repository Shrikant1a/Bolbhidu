'use client';

import React from 'react';
import {
  CheckCircle2,
  Clapperboard,
  Loader2,
  Redo2,
  Scissors,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
  AlertCircle,
} from 'lucide-react';
import { AspectRatioOption, ReelProject } from '@/types/studio';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

interface EditorToolbarProps {
  projects: ReelProject[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  aspectRatio: AspectRatioOption;
  onChangeAspectRatio: (ratio: AspectRatioOption) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  canSplit: boolean;
  onSplitAtPlayhead: () => void;
  canDelete: boolean;
  onDeleteSelected: () => void;
  zoom: number;
  onChangeZoom: (zoom: number) => void;
  saveStatus: SaveStatus;
  isRendering: boolean;
  onTriggerRender: () => void;
}

const ASPECT_OPTIONS: AspectRatioOption[] = ['9:16', '1:1', '4:5', '16:9'];

export function EditorToolbar({
  projects,
  selectedProjectId,
  onSelectProject,
  aspectRatio,
  onChangeAspectRatio,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  canSplit,
  onSplitAtPlayhead,
  canDelete,
  onDeleteSelected,
  zoom,
  onChangeZoom,
  saveStatus,
  isRendering,
  onTriggerRender,
}: EditorToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/80 px-4 py-2.5 backdrop-blur-md">
      {/* Left: Project Switcher + Aspect Ratio */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Active Project"
          value={selectedProjectId}
          onChange={(e) => onSelectProject(e.target.value)}
          className="max-w-[200px] truncate rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-100 focus:border-violet-500 focus:outline-none"
        >
          {projects.length === 0 ? (
            <option value="">No Projects</option>
          ) : (
            projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))
          )}
        </select>

        <div className="flex items-center rounded-xl border border-zinc-800 bg-zinc-950 p-0.5">
          {ASPECT_OPTIONS.map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => onChangeAspectRatio(ratio)}
              className={`rounded-lg px-2 py-1 text-[11px] font-mono transition cursor-pointer ${
                aspectRatio === ratio
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {ratio}
            </button>
          ))}
        </div>
      </div>

      {/* Center: Editing Actions (Undo, Redo, Split, Delete, Zoom) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Undo</span>
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <Redo2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Redo</span>
        </button>

        <div className="mx-1 h-5 w-px bg-zinc-800" />

        <button
          type="button"
          onClick={onSplitAtPlayhead}
          disabled={!canSplit}
          title="Split selected or active clip at playhead"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <Scissors className="h-3.5 w-3.5" />
          <span>Split</span>
        </button>

        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={!canDelete}
          title="Delete selected item (Del)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Delete</span>
        </button>

        <div className="mx-1 h-5 w-px bg-zinc-800" />

        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1">
          <button
            type="button"
            onClick={() => onChangeZoom(Math.max(24, zoom - 16))}
            aria-label="Zoom out"
            className="text-zinc-400 hover:text-white cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={24}
            max={160}
            step={4}
            value={zoom}
            onChange={(e) => onChangeZoom(Number(e.target.value))}
            aria-label="Timeline zoom"
            className="w-16 accent-violet-500 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => onChangeZoom(Math.min(160, zoom + 16))}
            aria-label="Zoom in"
            className="text-zinc-400 hover:text-white cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Auto-Save Indicator + Export */}
      <div className="flex items-center gap-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
            saveStatus === 'saved'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : saveStatus === 'saving'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              : saveStatus === 'error'
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              : 'border-zinc-700 bg-zinc-800/70 text-zinc-300'
          }`}
        >
          {saveStatus === 'saving' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : saveStatus === 'error' ? (
            <AlertCircle className="h-3 w-3" />
          ) : (
            <CheckCircle2 className="h-3 w-3" />
          )}
          {saveStatus === 'saved'
            ? 'Auto-saved'
            : saveStatus === 'saving'
            ? 'Saving...'
            : saveStatus === 'error'
            ? 'Save failed'
            : 'Unsaved'}
        </span>

        <button
          type="button"
          onClick={onTriggerRender}
          disabled={isRendering || !selectedProjectId}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg shadow-violet-600/20 transition hover:from-violet-500 hover:to-indigo-500 disabled:opacity-45 cursor-pointer"
        >
          {isRendering ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Clapperboard className="h-3.5 w-3.5" />
          )}
          {isRendering ? 'Rendering...' : 'Render Reel'}
        </button>
      </div>
    </div>
  );
}
