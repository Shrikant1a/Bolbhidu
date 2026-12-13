'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Eye,
  Pencil,
  Play,
  RotateCcw,
  Scissors,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { ProjectStatus, ReelProject } from '@/types/studio';

interface RecentProjectsProps {
  projects: ReelProject[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  onTriggerRender: (project: ReelProject) => void;
  onRetryProject: (project: ReelProject) => void;
  onPreviewProject: (project: ReelProject) => void;
  onEditProject?: (project: ReelProject) => void;
  onRenameProject?: (project: ReelProject, newTitle: string) => void;
  onDeleteProject: (project: ReelProject) => void;
}

const STATUS_STYLES: Record<ProjectStatus, string> = {
  Draft: 'border-zinc-700 bg-zinc-800/70 text-zinc-300',
  Ready: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  Rendering: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
  Queued: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  Failed: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
};

export function RecentProjects({
  projects,
  selectedProjectId,
  onSelectProject,
  onTriggerRender,
  onRetryProject,
  onPreviewProject,
  onEditProject,
  onRenameProject,
  onDeleteProject,
}: RecentProjectsProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const startRename = (project: ReelProject) => {
    setRenamingId(project.id);
    setRenameValue(project.title);
  };

  const commitRename = (project: ReelProject) => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== project.title && onRenameProject) {
      onRenameProject(project, trimmed);
    }
    setRenamingId(null);
  };
  return (
    <section
      aria-label="Recent Projects"
      className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-white">Project History</h2>
          <p className="text-xs text-zinc-400">
            Persisted in database with live status, progress &amp; retry support
          </p>
        </div>
        <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-400">
          {projects.length} total
        </span>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 py-10 text-center text-xs text-zinc-500">
          No projects yet. Click &ldquo;Create New Reel&rdquo; to create your first project.
        </div>
      ) : (
        <div className="space-y-3">
          {projects.map((project) => {
            const isSelected = project.id === selectedProjectId;
            const isRendering =
              project.status === 'Rendering' || project.status === 'Queued';

            return (
              <div
                key={project.id}
                className={`rounded-xl border p-4 transition ${
                  isSelected
                    ? 'border-violet-500/50 bg-zinc-950/90'
                    : 'border-zinc-800/80 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectProject(project.id)}
                    className="flex items-start gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-gradient-to-b from-zinc-800/70 to-zinc-900 text-zinc-300">
                      <Play className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {renamingId === project.id ? (
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={renameValue}
                              autoFocus
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(project);
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              className="rounded-lg border border-violet-500 bg-zinc-900 px-2 py-0.5 text-sm text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => commitRename(project)}
                              aria-label="Save project name"
                              className="rounded-md bg-emerald-600/20 p-1 text-emerald-300 hover:bg-emerald-600/40 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              aria-label="Cancel rename"
                              className="rounded-md bg-zinc-800 p-1 text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <h3 className="truncate text-sm font-medium text-white">
                              {project.title}
                            </h3>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                STATUS_STYLES[project.status]
                              }`}
                            >
                              {project.status}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        <span className="font-mono text-[10px] text-zinc-500">
                          {project.id}
                        </span>
                        <span>·</span>
                        <span>{project.platform}</span>
                        <span>·</span>
                        <span className="font-mono">{project.aspectRatio}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-zinc-500" />
                          {project.duration}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {onRenameProject && (
                      <button
                        type="button"
                        onClick={() => startRename(project)}
                        aria-label={`Rename ${project.title}`}
                        title="Rename project"
                        className="rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-violet-500/50 hover:text-violet-300 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {onEditProject && (
                      <button
                        type="button"
                        onClick={() => onEditProject(project)}
                        className="inline-flex items-center gap-1 rounded-xl border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-500/20 cursor-pointer"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    )}

                    {project.lastExportUrl && (
                      <button
                        type="button"
                        onClick={() => onPreviewProject(project)}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                    )}

                    {project.status === 'Failed' ? (
                      <button
                        type="button"
                        onClick={() => onRetryProject(project)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Retry
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isRendering}
                        onClick={() => onTriggerRender(project)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-violet-500/60 hover:bg-violet-500/10 hover:text-white disabled:opacity-50 cursor-pointer"
                      >
                        <Wand2 className="h-3.5 w-3.5 text-violet-400" />
                        Render
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteProject(project)}
                      aria-label={`Delete ${project.title}`}
                      className="rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-rose-500/50 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isRendering && (
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>{project.stage?.replace(/_/g, ' ') || 'Processing'}</span>
                      <span className="font-mono text-violet-300">
                        {project.progress ?? 0}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300"
                        style={{ width: `${project.progress ?? 10}%` }}
                      />
                    </div>
                  </div>
                )}

                {project.status === 'Failed' && project.lastError && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400 mt-0.5" />
                    <span>{project.lastError}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
