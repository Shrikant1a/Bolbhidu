'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditorHistory } from '@/hooks/useEditorHistory';
import { saveProjectEditorState, startVideoRenderJob } from '@/lib/aiApi';
import { getAssetMediaUrl } from '@/lib/uploadApi';
import {
  buildInitialEditorState,
  getClipDuration,
  getTimelineTotalDuration,
} from '@/lib/waveform';
import {
  AnalyzedScene,
  AspectRatioOption,
  ReelProject,
  SubtitleStyleConfig,
  TextOverlayItem,
  TimelineAudioClip,
  TimelineEditorState,
  TimelineSubtitleItem,
  TimelineVideoClip,
  UploadedAsset,
} from '@/types/studio';
import { EditorToolbar, SaveStatus } from '@/components/editor/EditorToolbar';
import {
  InspectorPanel,
  SelectedItemRef,
} from '@/components/editor/InspectorPanel';
import { MediaBinPanel } from '@/components/editor/MediaBinPanel';
import { RealtimePreviewPlayer } from '@/components/editor/RealtimePreviewPlayer';
import { TimelinePanel } from '@/components/editor/TimelinePanel';

interface VideoEditorWorkspaceProps {
  projects: ReelProject[];
  selectedProject: ReelProject | null;
  assets: UploadedAsset[];
  onSelectProject: (projectId: string) => void;
  onGoToUploads: () => void;
  onProjectSaved: () => void;
}

export function VideoEditorWorkspace({
  projects,
  selectedProject,
  assets,
  onSelectProject,
  onGoToUploads,
  onProjectSaved,
}: VideoEditorWorkspaceProps) {
  const initialState = useMemo(
    () => buildInitialEditorState(selectedProject, assets),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedProject?.id]
  );

  const history = useEditorHistory<TimelineEditorState>(initialState);
  const { state: editorState } = history;

  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [zoom, setZoom] = useState(64);
  const [selectedItem, setSelectedItem] = useState<SelectedItemRef>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const hydratedKeyRef = useRef<string>('');
  const skipNextAutosaveRef = useRef<boolean>(true);
  const dragSnapshotRef = useRef<TimelineEditorState>(editorState);

  // Re-hydrate when switching projects or when assets finish loading for an unsaved project
  useEffect(() => {
    const projectId = selectedProject?.id || 'none';
    const nextKey = `${projectId}::${
      selectedProject?.editorState ? 'saved' : assets.length
    }`;
    if (hydratedKeyRef.current === nextKey) return;

    hydratedKeyRef.current = nextKey;
    skipNextAutosaveRef.current = true;
    const nextInitial = buildInitialEditorState(selectedProject, assets);
    history.reset(nextInitial);
    setPlayhead(0);
    setIsPlaying(false);
    setSelectedItem(
      nextInitial.clips[0]
        ? { type: 'video', id: nextInitial.clips[0].id }
        : null
    );
    setSaveStatus('saved');
  }, [selectedProject, assets, history]);

  const totalDuration = useMemo(
    () => getTimelineTotalDuration(editorState),
    [editorState]
  );

  // Real-time playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let lastTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      setPlayhead((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return Number(next.toFixed(3));
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  // Debounced auto-save to backend project database
  useEffect(() => {
    if (!selectedProject?.id) return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }

    setSaveStatus('unsaved');
    const timer = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        await saveProjectEditorState(selectedProject.id, editorState);
        setSaveStatus('saved');
        onProjectSaved();
      } catch {
        setSaveStatus('error');
      }
    }, 750);

    return () => clearTimeout(timer);
  }, [editorState, selectedProject?.id, onProjectSaved]);

  // Clip / Track Mutators
  const handleAddVideoClip = useCallback(
    (asset: UploadedAsset) => {
      const dur = Math.max(1, Number(asset.durationSeconds) || 8);
      const newClip: TimelineVideoClip = {
        id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        assetId: asset.id,
        sourceFileName: asset.fileName,
        title: asset.name,
        url: getAssetMediaUrl(asset.url),
        sourceStart: 0,
        sourceEnd: Number(dur.toFixed(2)),
        maxSourceDuration: Number(dur.toFixed(2)),
        volume: 1,
        muted: false,
        transition: editorState.clips.length === 0 ? 'cut' : 'zoomin',
        motionEffect: 'dynamic_auto',
        thumbnailDataUrl: asset.thumbnailDataUrl || null,
      };
      history.set((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
      setSelectedItem({ type: 'video', id: newClip.id });
    },
    [editorState.clips.length, history]
  );

  const handleAddAudioClip = useCallback(
    (asset: UploadedAsset) => {
      const dur = Math.max(2, Number(asset.durationSeconds) || 15);
      const isVoice =
        asset.fileName.toLowerCase().includes('voice') ||
        asset.name.toLowerCase().includes('voice');
      const newAudio: TimelineAudioClip = {
        id: `audio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        assetId: asset.id,
        fileName: asset.fileName,
        title: asset.name,
        url: getAssetMediaUrl(asset.url),
        start: Number(playhead.toFixed(2)),
        sourceStart: 0,
        sourceEnd: Number(dur.toFixed(2)),
        maxSourceDuration: Number(dur.toFixed(2)),
        volume: isVoice ? 1.0 : 0.5,
        muted: false,
        kind: isVoice ? 'voiceover' : 'music',
      };
      history.set((prev) => ({
        ...prev,
        audioTracks: [...prev.audioTracks, newAudio],
      }));
      setSelectedItem({ type: 'audio', id: newAudio.id });
    },
    [history, playhead]
  );

  const handleReorderClips = useCallback(
    (fromIndex: number, toIndex: number) => {
      history.set((prev) => {
        const next = [...prev.clips];
        const [moved] = next.splice(fromIndex, 1);
        if (!moved) return prev;
        next.splice(toIndex, 0, moved);
        return { ...prev, clips: next };
      });
    },
    [history]
  );

  const handleReorderClipById = useCallback(
    (id: string, direction: -1 | 1) => {
      const idx = editorState.clips.findIndex((c) => c.id === id);
      if (idx < 0) return;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= editorState.clips.length) return;
      handleReorderClips(idx, targetIdx);
    },
    [editorState.clips, handleReorderClips]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    let cursor = 0;
    for (let i = 0; i < editorState.clips.length; i += 1) {
      const clip = editorState.clips[i];
      const dur = getClipDuration(clip);
      const endCursor = cursor + dur;

      if (playhead > cursor + 0.25 && playhead < endCursor - 0.25) {
        const offset = playhead - cursor;
        const splitPoint = Number((clip.sourceStart + offset).toFixed(2));
        const firstHalf: TimelineVideoClip = {
          ...clip,
          sourceEnd: splitPoint,
        };
        const secondHalf: TimelineVideoClip = {
          ...clip,
          id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          sourceStart: splitPoint,
        };
        history.set((prev) => {
          const next = [...prev.clips];
          next.splice(i, 1, firstHalf, secondHalf);
          return { ...prev, clips: next };
        });
        setSelectedItem({ type: 'video', id: secondHalf.id });
        return;
      }
      cursor = endCursor;
    }
  }, [editorState.clips, history, playhead]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedItem) return;
    history.set((prev) => {
      if (selectedItem.type === 'video') {
        return {
          ...prev,
          clips: prev.clips.filter((c) => c.id !== selectedItem.id),
        };
      }
      if (selectedItem.type === 'audio') {
        return {
          ...prev,
          audioTracks: prev.audioTracks.filter((a) => a.id !== selectedItem.id),
        };
      }
      if (selectedItem.type === 'subtitle') {
        return {
          ...prev,
          subtitles: prev.subtitles.filter((s) => s.id !== selectedItem.id),
        };
      }
      return {
        ...prev,
        textOverlays: prev.textOverlays.filter((o) => o.id !== selectedItem.id),
      };
    });
    setSelectedItem(null);
  }, [history, selectedItem]);

  const handleAddOverlay = useCallback(() => {
    const start = Number(playhead.toFixed(2));
    const newOverlay: TextOverlayItem = {
      id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      text: 'VIRAL HOOK',
      start,
      end: Number((start + 3).toFixed(2)),
      x: 50,
      y: 24,
      fontSize: 40,
      color: '#FFFFFF',
      backgroundColor: '#7c3aed',
      fontWeight: 'extrabold',
    };
    history.set((prev) => ({
      ...prev,
      textOverlays: [...prev.textOverlays, newOverlay],
    }));
    setSelectedItem({ type: 'overlay', id: newOverlay.id });
  }, [history, playhead]);

  const handleAddSubtitle = useCallback(() => {
    const start = Number(playhead.toFixed(2));
    const newSub: TimelineSubtitleItem = {
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      start,
      end: Number((start + 2.5).toFixed(2)),
      text: 'New caption line',
    };
    history.set((prev) => ({
      ...prev,
      subtitles: [...prev.subtitles, newSub],
    }));
    setSelectedItem({ type: 'subtitle', id: newSub.id });
  }, [history, playhead]);

  // Keyboard shortcuts: Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z, Space, Delete
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          history.redo();
        } else {
          history.undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        history.redo();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedItem) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [history, selectedItem, handleDeleteSelected]);

  const canSplit = useMemo(() => {
    let cursor = 0;
    for (const clip of editorState.clips) {
      const dur = getClipDuration(clip);
      if (playhead > cursor + 0.25 && playhead < cursor + dur - 0.25) {
        return true;
      }
      cursor += dur;
    }
    return false;
  }, [editorState.clips, playhead]);

  const handleTriggerRender = async () => {
    if (!selectedProject) return;
    setRenderError(null);
    setIsRendering(true);
    try {
      await saveProjectEditorState(selectedProject.id, editorState);
      const customScenes: AnalyzedScene[] = editorState.clips.map((c, idx) => ({
        id: c.id,
        sourcePath: c.sourceFileName,
        source: c.sourceFileName,
        start: c.sourceStart,
        end: c.sourceEnd,
        duration: getClipDuration(c),
        score: 90,
        reason: `Timeline clip ${idx + 1}`,
        reasons: ['Timeline edit'],
        audioEnergyDb: -12,
        motionScore: 0.7,
        speechDensity: 0.5,
        nlpSalience: 0.5,
        isHookCandidate: idx === 0,
        motionEffect: c.motionEffect,
        transition: c.transition,
        transcriptExcerpt: '',
        selected: true,
      }));

      const musicTrack = editorState.audioTracks.find((t) => t.kind === 'music');
      const voiceTrack = editorState.audioTracks.find(
        (t) => t.kind === 'voiceover'
      );

      await startVideoRenderJob({
        projectId: selectedProject.id,
        title: selectedProject.title,
        platform: selectedProject.platform,
        scriptText: editorState.subtitles.map((s) => s.text).join(' '),
        voiceId: 'xtts_aria_energetic',
        enableSubtitles: editorState.subtitles.length > 0,
        subtitleSegments: editorState.subtitles.map(({ start, end, text }) => ({
          start,
          end,
          text,
        })),
        subtitleStyle: editorState.subtitleStyle,
        aspectRatio: editorState.aspectRatio,
        editingStyle: selectedProject.editingStyle || 'Viral Instagram',
        backgroundMusicFile: musicTrack ? musicTrack.fileName : 'none',
        voiceoverFile: voiceTrack ? voiceTrack.fileName : undefined,
        customScenes,
        textOverlays: editorState.textOverlays,
      });
      onProjectSaved();
    } catch (err) {
      setRenderError(
        err instanceof Error ? err.message : 'Failed to start render.'
      );
    } finally {
      setIsRendering(false);
    }
  };

  const selectedVideoClip =
    selectedItem?.type === 'video'
      ? editorState.clips.find((c) => c.id === selectedItem.id) || null
      : null;
  const selectedAudioClip =
    selectedItem?.type === 'audio'
      ? editorState.audioTracks.find((a) => a.id === selectedItem.id) || null
      : null;
  const selectedSubtitle =
    selectedItem?.type === 'subtitle'
      ? editorState.subtitles.find((s) => s.id === selectedItem.id) || null
      : null;
  const selectedOverlay =
    selectedItem?.type === 'overlay'
      ? editorState.textOverlays.find((o) => o.id === selectedItem.id) || null
      : null;

  return (
    <div className="space-y-4">
      <EditorToolbar
        projects={projects}
        selectedProjectId={selectedProject?.id || ''}
        onSelectProject={onSelectProject}
        aspectRatio={editorState.aspectRatio}
        onChangeAspectRatio={(ratio: AspectRatioOption) =>
          history.set((prev) => ({ ...prev, aspectRatio: ratio }))
        }
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={history.undo}
        onRedo={history.redo}
        canSplit={canSplit}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        canDelete={Boolean(selectedItem)}
        onDeleteSelected={handleDeleteSelected}
        zoom={zoom}
        onChangeZoom={setZoom}
        saveStatus={saveStatus}
        isRendering={isRendering}
        onTriggerRender={handleTriggerRender}
      />

      {renderError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
          {renderError}
        </div>
      )}

      {/* Top 3-Column Studio Layout: Media Bin | Real-time Preview | Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <MediaBinPanel
            assets={assets}
            onAddVideoClip={handleAddVideoClip}
            onAddAudioClip={handleAddAudioClip}
            onGoToUploads={onGoToUploads}
          />
        </div>

        <div className="lg:col-span-5">
          <RealtimePreviewPlayer
            editorState={editorState}
            playhead={playhead}
            totalDuration={totalDuration}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onSeek={(t) => setPlayhead(t)}
            onChangeMasterVolume={(vol) =>
              history.set((prev) => ({ ...prev, masterVolume: vol }))
            }
          />
        </div>

        <div className="lg:col-span-4">
          <InspectorPanel
            selectedItem={selectedItem}
            videoClip={selectedVideoClip}
            audioClip={selectedAudioClip}
            subtitleItem={selectedSubtitle}
            overlayItem={selectedOverlay}
            subtitleStyle={editorState.subtitleStyle}
            onUpdateVideoClip={(id, patch) =>
              history.set((prev) => ({
                ...prev,
                clips: prev.clips.map((c) =>
                  c.id === id ? { ...c, ...patch } : c
                ),
              }))
            }
            onReorderVideoClip={handleReorderClipById}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onDeleteSelected={handleDeleteSelected}
            onUpdateAudioClip={(id, patch) =>
              history.set((prev) => ({
                ...prev,
                audioTracks: prev.audioTracks.map((a) =>
                  a.id === id ? { ...a, ...patch } : a
                ),
              }))
            }
            onUpdateSubtitle={(id, patch) =>
              history.set((prev) => ({
                ...prev,
                subtitles: prev.subtitles.map((s) =>
                  s.id === id ? { ...s, ...patch } : s
                ),
              }))
            }
            onAddSubtitle={handleAddSubtitle}
            onUpdateSubtitleStyle={(patch: Partial<SubtitleStyleConfig>) =>
              history.set((prev) => ({
                ...prev,
                subtitleStyle: { ...prev.subtitleStyle, ...patch },
              }))
            }
            onUpdateOverlay={(id, patch) =>
              history.set((prev) => ({
                ...prev,
                textOverlays: prev.textOverlays.map((o) =>
                  o.id === id ? { ...o, ...patch } : o
                ),
              }))
            }
            onAddOverlay={handleAddOverlay}
          />
        </div>
      </div>

      {/* Bottom Full-Width Multi-Track Timeline */}
      <TimelinePanel
        editorState={editorState}
        playhead={playhead}
        totalDuration={totalDuration}
        zoom={zoom}
        selectedItem={selectedItem}
        onSelectItem={setSelectedItem}
        onSeek={(t) => setPlayhead(t)}
        onDropAssetToVideo={handleAddVideoClip}
        onDropAssetToAudio={handleAddAudioClip}
        onReorderClips={handleReorderClips}
        onBeginDrag={() => {
          dragSnapshotRef.current = editorState;
          return editorState;
        }}
        onEndDrag={(snap) => history.commitSnapshot(snap)}
        onTransientUpdateClip={(id, patch) =>
          history.setTransient((prev) => ({
            ...prev,
            clips: prev.clips.map((c) =>
              c.id === id ? { ...c, ...patch } : c
            ),
          }))
        }
        onTransientUpdateAudio={(id, patch) =>
          history.setTransient((prev) => ({
            ...prev,
            audioTracks: prev.audioTracks.map((a) =>
              a.id === id ? { ...a, ...patch } : a
            ),
          }))
        }
        onTransientUpdateSubtitle={(id, patch) =>
          history.setTransient((prev) => ({
            ...prev,
            subtitles: prev.subtitles.map((s) =>
              s.id === id ? { ...s, ...patch } : s
            ),
          }))
        }
        onTransientUpdateOverlay={(id, patch) =>
          history.setTransient((prev) => ({
            ...prev,
            textOverlays: prev.textOverlays.map((o) =>
              o.id === id ? { ...o, ...patch } : o
            ),
          }))
        }
      />
    </div>
  );
}
