'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { STYLE_PRESETS } from '@/data/mockStudioData';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  extractMediaMetadata,
  validateUploadFile,
} from '@/lib/mediaMetadata';
import {
  deleteUploadedFile,
  fetchProjectUploads,
  getAssetMediaUrl,
  uploadFileWithProgress,
} from '@/lib/uploadApi';
import {
  createProjectRecord,
  deleteExportItem,
  deleteProjectRecord,
  fetchExports,
  fetchProjects,
  renameProjectRecord,
  retryProjectJob,
  startVideoRenderJob,
} from '@/lib/aiApi';
import { useAuth } from '@/contexts/AuthContext';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { ProfileModal } from '@/components/auth/ProfileModal';
import {
  CreateReelInput,
  ExportRecord,
  NavSection,
  ReelProject,
  UploadCategory,
  UploadProgressItem,
  UploadedAsset,
} from '@/types/studio';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { OverviewStats } from '@/components/dashboard/OverviewStats';
import { MediaUploadGrid } from '@/components/upload/MediaUploadGrid';
import { RecentProjects } from '@/components/projects/RecentProjects';
import { ExportHistory } from '@/components/exports/ExportHistory';
import { CreateReelModal } from '@/components/modals/CreateReelModal';
import { AssetPreviewModal } from '@/components/modals/AssetPreviewModal';
import { VoiceAndSubtitlesPanel } from '@/components/studio/VoiceAndSubtitlesPanel';
import { ReelWorkflowStudio } from '@/components/studio/ReelWorkflowStudio';
import { VideoEditorWorkspace } from '@/components/editor/VideoEditorWorkspace';

export function DashboardClient() {
  const {
    user,
    session,
    profile,
    loading: authLoading,
    isSupabaseConfigured: authRequired,
    isPasswordRecovery,
    signOut,
  } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [projects, setProjects] = useState<ReelProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [exportsList, setExportsList] = useState<ExportRecord[]>([]);
  const [assets, setAssets] = useState<UploadedAsset[]>([]);
  const [uploadingItems, setUploadingItems] = useState<UploadProgressItem[]>([]);
  const [errorsByCategory, setErrorsByCategory] = useState<
    Partial<Record<UploadCategory, string | null>>
  >({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<UploadedAsset | null>(null);
  const [selectedStylePreset, setSelectedStylePreset] = useState<string>(
    STYLE_PRESETS[0]
  );
  const [xttsEnabled, setXttsEnabled] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const refreshProjectsAndExports = useCallback(async () => {
    if (authRequired && !user) {
      setProjects([]);
      setExportsList([]);
      setAssets([]);
      setSelectedProjectId('');
      return;
    }
    try {
      const [projList, expList] = await Promise.all([
        fetchProjects(),
        fetchExports(),
      ]);
      setProjects(projList);
      setExportsList(expList);
      setSelectedProjectId((prev) => {
        if (prev && projList.some((p) => p.id === prev)) return prev;
        return projList[0]?.id || '';
      });
    } catch {
      // Backend may still be starting
    }
  }, [authRequired, user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshProjectsAndExports();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshProjectsAndExports]);

  // Poll backend while any project is Queued or Rendering
  useEffect(() => {
    const hasActive = projects.some(
      (p) => p.status === 'Queued' || p.status === 'Rendering'
    );
    if (!hasActive) return;
    const timer = setInterval(() => {
      void refreshProjectsAndExports();
    }, 1500);
    return () => clearInterval(timer);
  }, [projects, refreshProjectsAndExports]);

  // Load uploaded files organized by active project
  useEffect(() => {
    let cancelled = false;
    if (!selectedProjectId) {
      Promise.resolve().then(() => {
        if (!cancelled) setAssets([]);
      });
      return () => {
        cancelled = true;
      };
    }
    fetchProjectUploads(selectedProjectId)
      .then((uploads) => {
        if (!cancelled) setAssets(uploads);
      })
      .catch(() => {
        if (!cancelled) setAssets([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId]);

  const setCategoryError = (category: UploadCategory, message: string | null) => {
    setErrorsByCategory((prev) => ({ ...prev, [category]: message }));
  };

  const ensureActiveProject = async (): Promise<string> => {
    if (selectedProjectId) return selectedProjectId;
    const created = await createProjectRecord({
      title: 'Untitled Viral Reel',
      platform: 'Instagram Reels',
      enableWhisper: true,
      enableXtts: xttsEnabled,
      stylePreset: selectedStylePreset,
    });
    setProjects((prev) => [created, ...prev]);
    setSelectedProjectId(created.id);
    return created.id;
  };

  const handleFilesAdded = async (
    category: UploadCategory,
    fileList: FileList
  ) => {
    setCategoryError(category, null);
    const files = Array.from(fileList);

    let targetProjectId: string;
    try {
      targetProjectId = await ensureActiveProject();
    } catch (err) {
      setCategoryError(
        category,
        err instanceof Error ? err.message : 'Could not create project.'
      );
      return;
    }

    for (const file of files) {
      const validationError = validateUploadFile(file, category);
      if (validationError) {
        setCategoryError(category, validationError);
        continue;
      }

      const tempId = `${category}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      setUploadingItems((prev) => [
        ...prev,
        { tempId, fileName: file.name, category, progress: 0 },
      ]);

      try {
        const { durationSeconds, thumbnailDataUrl } =
          await extractMediaMetadata(file, category);

        const uploadedAsset = await uploadFileWithProgress({
          projectId: targetProjectId,
          category,
          file,
          durationSeconds,
          thumbnailDataUrl,
          onProgress: (percent) => {
            setUploadingItems((prev) =>
              prev.map((item) =>
                item.tempId === tempId ? { ...item, progress: percent } : item
              )
            );
          },
        });

        setAssets((prev) => [uploadedAsset, ...prev]);
      } catch (err) {
        setCategoryError(
          category,
          err instanceof Error ? err.message : 'Failed to upload file.'
        );
      } finally {
        setUploadingItems((prev) =>
          prev.filter((item) => item.tempId !== tempId)
        );
      }
    }
  };

  const handleRemoveFile = async (asset: UploadedAsset) => {
    try {
      await deleteUploadedFile(asset.projectId, asset.category, asset.fileName);
      setAssets((prev) => prev.filter((item) => item.id !== asset.id));
    } catch (err) {
      setCategoryError(
        asset.category,
        err instanceof Error ? err.message : 'Failed to delete file.'
      );
    }
  };

  const handleCreateReel = async (input: CreateReelInput) => {
    setGlobalError(null);
    try {
      const created = await createProjectRecord(input);
      setProjects((prev) => [created, ...prev]);
      setSelectedProjectId(created.id);
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Failed to create project.'
      );
    }
  };

  const handleTriggerRender = async (project: ReelProject) => {
    setGlobalError(null);
    try {
      await startVideoRenderJob({
        projectId: project.id,
        title: project.title,
        platform: project.platform,
        scriptText: '',
        voiceId: 'xtts_aria_energetic',
        enableSubtitles: true,
        subtitleSegments: [],
        subtitleStyle: {
          font: 'Arial',
          size: 58,
          color: '#FFFFFF',
          highlightColor: '#FACC15',
          animated: true,
        },
        aspectRatio: project.aspectRatio,
        editingStyle: project.editingStyle || selectedStylePreset,
      });
      await refreshProjectsAndExports();
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Failed to start render job.'
      );
      await refreshProjectsAndExports();
    }
  };

  const handleRetryProject = async (project: ReelProject) => {
    setGlobalError(null);
    try {
      await retryProjectJob(project.id);
      await refreshProjectsAndExports();
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Failed to retry failed job.'
      );
      await refreshProjectsAndExports();
    }
  };

  const handleDeleteProject = async (project: ReelProject) => {
    try {
      await deleteProjectRecord(project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      if (selectedProjectId === project.id) {
        setSelectedProjectId('');
      }
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Failed to delete project.'
      );
    }
  };

  const handleRenameProject = async (project: ReelProject, newTitle: string) => {
    setGlobalError(null);
    try {
      const updated = await renameProjectRecord(project.id, newTitle);
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, ...updated } : p))
      );
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Failed to rename project.'
      );
    }
  };

  const handlePreviewProject = (project: ReelProject) => {
    if (!project.lastExportUrl) return;
    setPreviewAsset({
      id: project.id,
      projectId: project.id,
      name: `${project.title}.mp4`,
      fileName: `${project.title}.mp4`,
      sizeBytes: 0,
      category: 'raw-footage',
      mimeType: 'video/mp4',
      uploadedAt: project.updatedAt,
      format: 'MP4',
      url: getAssetMediaUrl(project.lastExportUrl, session?.access_token),
    });
  };

  const handlePreviewExport = (item: ExportRecord) => {
    setPreviewAsset({
      id: item.id,
      projectId: item.projectId,
      name: item.fileName,
      fileName: item.fileName,
      sizeBytes: item.sizeBytes || 0,
      category: 'raw-footage',
      mimeType: 'video/mp4',
      uploadedAt: item.exportedAt,
      format: 'MP4',
      url: getAssetMediaUrl(item.exportUrl, session?.access_token),
    });
  };

  const handleDeleteExport = async (item: ExportRecord) => {
    try {
      await deleteExportItem(item.id);
      setExportsList((prev) => prev.filter((e) => e.id !== item.id));
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Failed to delete export.'
      );
    }
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.platform.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  const filteredExports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return exportsList;
    return exportsList.filter(
      (e) =>
        e.fileName.toLowerCase().includes(q) ||
        e.projectTitle.toLowerCase().includes(q) ||
        e.platform.toLowerCase().includes(q)
    );
  }, [exportsList, searchQuery]);

  const activeJobsCount = projects.filter(
    (p) => p.status === 'Queued' || p.status === 'Rendering'
  ).length;

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) || null;
  const activeProjectTitle = activeProject?.title || 'Untitled Viral Reel';

  const handleOpenInEditor = (project: ReelProject) => {
    setSelectedProjectId(project.id);
    setActiveSection('editor');
  };

  if (authRequired && authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-300 flex items-center justify-center text-sm">
        Loading your private workspace...
      </div>
    );
  }

  if (authRequired && (!user || isPasswordRecovery)) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onCreateNewReel={() => setIsCreateModalOpen(true)}
        userName={profile?.full_name || user?.email?.split('@')[0]}
        userEmail={user?.email}
        onOpenProfile={() => setIsProfileOpen(true)}
        onSignOut={authRequired ? () => void signOut() : undefined}
      />

      <div className="lg:pl-68 flex flex-col min-h-screen">
        <Header
          activeSection={activeSection}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onCreateNewReel={() => setIsCreateModalOpen(true)}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 space-y-8 max-w-7xl w-full mx-auto">
          {globalError && (
            <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <span>{globalError}</span>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeSection === 'editor' && (
            <VideoEditorWorkspace
              projects={projects}
              selectedProject={activeProject}
              assets={assets}
              onSelectProject={setSelectedProjectId}
              onGoToUploads={() => setActiveSection('uploads')}
              onProjectSaved={() => {
                void refreshProjectsAndExports();
              }}
            />
          )}

          {(activeSection === 'overview' || activeSection === 'settings') && (
            <OverviewStats
              totalProjects={projects.length}
              activeJobs={activeJobsCount}
              totalExports={exportsList.length}
              uploadedCount={assets.length}
            />
          )}

          {(activeSection === 'overview' || activeSection === 'uploads') && (
            <MediaUploadGrid
              projects={projects}
              selectedProjectId={selectedProjectId}
              onSelectProject={setSelectedProjectId}
              assets={assets}
              uploadingItems={uploadingItems}
              errorsByCategory={errorsByCategory}
              onDismissError={(cat) => setCategoryError(cat, null)}
              selectedStylePreset={selectedStylePreset}
              xttsEnabled={xttsEnabled}
              onSelectStylePreset={setSelectedStylePreset}
              onToggleXtts={setXttsEnabled}
              onFilesAdded={handleFilesAdded}
              onPreviewFile={setPreviewAsset}
              onRemoveFile={handleRemoveFile}
            />
          )}

          {(activeSection === 'overview' || activeSection === 'uploads') && (
            <VoiceAndSubtitlesPanel
              projectId={selectedProjectId || 'default'}
              projectTitle={activeProjectTitle}
              assets={assets}
              onVoiceSaved={(asset) => setAssets((prev) => [asset, ...prev])}
              onRenderStarted={() => {
                void refreshProjectsAndExports();
              }}
            />
          )}

          {activeSection === 'overview' && (
            <ReelWorkflowStudio
              projectId={selectedProjectId || 'default'}
              projectTitle={activeProjectTitle}
              assets={assets}
              onExportCompleted={() => {
                void refreshProjectsAndExports();
              }}
            />
          )}

          {activeSection === 'overview' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <RecentProjects
                projects={filteredProjects}
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
                onTriggerRender={handleTriggerRender}
                onRetryProject={handleRetryProject}
                onPreviewProject={handlePreviewProject}
                onEditProject={handleOpenInEditor}
                onRenameProject={handleRenameProject}
                onDeleteProject={handleDeleteProject}
              />
              <ExportHistory
                exportsList={filteredExports}
                onPreviewExport={handlePreviewExport}
                onDeleteExport={handleDeleteExport}
              />
            </div>
          )}

          {activeSection === 'projects' && (
            <RecentProjects
              projects={filteredProjects}
              selectedProjectId={selectedProjectId}
              onSelectProject={setSelectedProjectId}
              onTriggerRender={handleTriggerRender}
              onRetryProject={handleRetryProject}
              onPreviewProject={handlePreviewProject}
              onEditProject={handleOpenInEditor}
              onRenameProject={handleRenameProject}
              onDeleteProject={handleDeleteProject}
            />
          )}

          {activeSection === 'exports' && (
            <ExportHistory
              exportsList={filteredExports}
              onPreviewExport={handlePreviewExport}
              onDeleteExport={handleDeleteExport}
            />
          )}

          {activeSection === 'settings' && (
            <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">
                Platform &amp; AI Configuration
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <p className="font-medium text-zinc-200">
                    Supabase Auth &amp; DB
                  </p>
                  <p className="mt-1 text-zinc-400">
                    Status:{' '}
                    <span
                      className={
                        isSupabaseConfigured
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }
                    >
                      {isSupabaseConfigured
                        ? 'Connected'
                        : 'Local DB active (.env.local optional)'}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <p className="font-medium text-zinc-200">
                    Whisper Transcription
                  </p>
                  <p className="mt-1 text-zinc-400">
                    Model: base (en/multilingual)
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <p className="font-medium text-zinc-200">XTTS &amp; FFmpeg</p>
                  <p className="mt-1 text-zinc-400">
                    Output: H.264 MP4 + AAC Audio
                  </p>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      <CreateReelModal
        isOpen={isCreateModalOpen}
        defaultStylePreset={selectedStylePreset}
        defaultXttsEnabled={xttsEnabled}
        stagedAssetsCount={assets.length}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={handleCreateReel}
      />

      <AssetPreviewModal
        asset={previewAsset}
        onClose={() => setPreviewAsset(null)}
        onDelete={handleRemoveFile}
      />

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />
    </div>
  );
}
