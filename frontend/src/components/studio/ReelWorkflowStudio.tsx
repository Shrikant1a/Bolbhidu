'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  Clapperboard,
  Download,
  Film,
  Flame,
  Loader2,
  Music2,
  Scissors,
  Sliders,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';
import {
  DEFAULT_PRESET_RULES,
  EditingPresetName,
  STYLE_PRESETS,
} from '@/data/mockStudioData';
import {
  analyzeProjectAi,
  fetchRenderJobStatus,
  startVideoRenderJob,
} from '@/lib/aiApi';
import { getAssetMediaUrl } from '@/lib/uploadApi';
import {
  AiAnalysisResult,
  AnalyzedScene,
  AspectRatioOption,
  EditingRules,
  ExportRecord,
  HookConfig,
  MotionEffectOption,
  PlatformTarget,
  RenderJobStatus,
  SubtitleAnimationStyle,
  SubtitleSegment,
  SubtitleStyleConfig,
  TransitionOption,
  UploadedAsset,
} from '@/types/studio';

interface ReelWorkflowStudioProps {
  projectId: string;
  projectTitle: string;
  assets: UploadedAsset[];
  onExportCompleted: (record: ExportRecord) => void;
}

const WORKFLOW_STEPS = [
  '1. Upload raw footage',
  '2. Upload style reference',
  '3. Audio or script input',
  '4. Analyze video scenes',
  '5. Transcribe via Whisper',
  '6. Generate editing plan',
  '7. Select relevant clips',
  '8. Sync clips & voiceover',
  '9. Generate subtitles',
  '10. Add transitions & FX',
  '11. Generate storyboard',
  '12. Render MP4 via FFmpeg',
];

const ASPECT_RATIOS: { value: AspectRatioOption; label: string }[] = [
  { value: '9:16', label: '9:16 Vertical (Reels/Shorts)' },
  { value: '1:1', label: '1:1 Square' },
  { value: '4:5', label: '4:5 Portrait' },
  { value: '16:9', label: '16:9 Landscape' },
];

const TRANSITIONS: { value: TransitionOption; label: string }[] = [
  { value: 'fade', label: 'Smooth Fade' },
  { value: 'dissolve', label: 'Cross Dissolve' },
  { value: 'zoomin', label: 'Zoom In' },
  { value: 'slideleft', label: 'Slide Left' },
  { value: 'slideright', label: 'Slide Right' },
  { value: 'slideup', label: 'Slide Up' },
  { value: 'wipeleft', label: 'Wipe Left' },
  { value: 'wiperight', label: 'Wipe Right' },
  { value: 'circleopen', label: 'Circle Open' },
  { value: 'cut', label: 'Hard Jump Cut' },
];

const MOTION_EFFECTS: { value: MotionEffectOption; label: string }[] = [
  { value: 'dynamic_auto', label: 'AI Dynamic Auto' },
  { value: 'ken_burns_in', label: 'Ken Burns Zoom In' },
  { value: 'ken_burns_out', label: 'Ken Burns Zoom Out' },
  { value: 'punch_in', label: 'Fast Viral Punch-In' },
  { value: 'pan_left', label: 'Smooth Pan Left' },
  { value: 'pan_right', label: 'Smooth Pan Right' },
  { value: 'none', label: 'Static (No Motion)' },
];

const SUBTITLE_ANIMATIONS: { value: SubtitleAnimationStyle; label: string }[] = [
  { value: 'pop_karaoke', label: 'Pop + Karaoke Word Highlight' },
  { value: 'kinetic_bounce', label: 'Kinetic Bounce' },
  { value: 'fade_slide', label: 'Fade & Slide Up' },
  { value: 'typewriter_glow', label: 'Typewriter Glow' },
  { value: 'minimal_clean', label: 'Minimal Clean Fade' },
];

export function ReelWorkflowStudio({
  projectId,
  projectTitle,
  assets,
  onExportCompleted,
}: ReelWorkflowStudioProps) {
  const [platform, setPlatform] = useState<PlatformTarget>('Instagram Reels');
  const [maxDuration, setMaxDuration] = useState<number>(30);
  const [editingStyle, setEditingStyle] =
    useState<EditingPresetName>('Viral Instagram');
  const [editingRules, setEditingRules] = useState<EditingRules>(
    DEFAULT_PRESET_RULES['Viral Instagram']
  );
  const [showRulesPanel, setShowRulesPanel] = useState<boolean>(false);

  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('9:16');
  const [transition, setTransition] = useState<TransitionOption>('zoomin');
  const [backgroundMusicFile, setBackgroundMusicFile] = useState<string>('');
  const [scriptText, setScriptText] = useState<string>(
    'Stop scrolling! Here is how AI turns raw clips into a viral vertical reel automatically.'
  );
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyleConfig>(
    DEFAULT_PRESET_RULES['Viral Instagram'].subtitleStyle
  );

  // Interactive AI Preview & Customization state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysisResult | null>(null);
  const [customTitle, setCustomTitle] = useState<string>(projectTitle);
  const [hookConfig, setHookConfig] = useState<HookConfig>({
    enabled: true,
    headline: '',
    durationSec: 3.0,
    motionEffect: 'punch_in',
  });
  const [customScenes, setCustomScenes] = useState<AnalyzedScene[]>([]);
  const [editableSubtitles, setEditableSubtitles] = useState<SubtitleSegment[]>([]);

  const [activeJob, setActiveJob] = useState<RenderJobStatus | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const rawVideos = assets.filter((a) => a.category === 'raw-footage');
  const styleRefs = assets.filter((a) => a.category === 'style-reference-video');
  const audioAssets = assets.filter((a) => a.category === 'audio');

  const [prevProjectTitle, setPrevProjectTitle] = useState(projectTitle);
  if (projectTitle !== prevProjectTitle) {
    setPrevProjectTitle(projectTitle);
    setCustomTitle(projectTitle);
  }

  const handleSelectPreset = (presetName: EditingPresetName) => {
    setEditingStyle(presetName);
    const preset = DEFAULT_PRESET_RULES[presetName];
    setEditingRules(preset);
    setTransition(preset.defaultTransition);
    setSubtitleStyle(preset.subtitleStyle);
    setHookConfig((prev) => ({
      ...prev,
      enabled: preset.hookEnabled,
      durationSec: preset.hookDurationSec,
      motionEffect: preset.hookMotion,
    }));
  };

  useEffect(() => {
    if (
      !activeJob ||
      activeJob.status === 'completed' ||
      activeJob.status === 'failed'
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const latest = await fetchRenderJobStatus(activeJob.jobId);
        setActiveJob(latest);
        if (latest.status === 'completed' && latest.result) {
          onExportCompleted({
            id: `exp_${Date.now()}`,
            projectId: latest.projectId,
            fileName: latest.result.fileName,
            projectTitle: latest.title,
            platform: latest.platform,
            resolution: latest.result.resolution,
            sizeBytes: latest.result.sizeBytes,
            durationSeconds: latest.result.durationSeconds,
            exportUrl: latest.exportUrl,
            exportedAt: new Date().toISOString(),
            status: 'Completed',
          });
        }
      } catch {
        // Keep polling transiently
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [activeJob, onExportCompleted]);

  const handleAnalyzePreview = async () => {
    setErrorMessage(null);
    setIsAnalyzing(true);
    try {
      const res = await analyzeProjectAi({
        projectId,
        editingStyle,
        platform,
        aspectRatio,
        maxDuration,
        scriptText,
        editingRules,
      });
      setAnalysis(res);
      setCustomScenes(
        res.candidates.map((c) => ({
          ...c,
          selected: c.selected ?? true,
        }))
      );
      setEditableSubtitles(res.transcriptSegments || []);
      if (res.aiTitles?.length > 0) {
        setCustomTitle(res.aiTitles[0].title);
      }
      if (res.hook) {
        setHookConfig({
          enabled: editingRules.hookEnabled,
          headline: res.hook.headline,
          subtext: res.hook.subtext,
          durationSec: res.hook.durationSec || 3.0,
          motionEffect: editingRules.hookMotion,
        });
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to analyze project footage.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLaunchWorkflow = async () => {
    setErrorMessage(null);
    setIsLaunching(true);
    try {
      const activeSelectedScenes = customScenes.filter((s) => s.selected);
      const job = await startVideoRenderJob({
        projectId,
        title: customTitle || projectTitle,
        platform,
        scriptText,
        voiceId: 'xtts_aria_energetic',
        enableSubtitles: true,
        subtitleSegments: editableSubtitles,
        subtitleStyle,
        aspectRatio,
        editingStyle,
        transition,
        maxDuration,
        backgroundMusicFile: backgroundMusicFile || undefined,
        editingRules,
        customScenes: activeSelectedScenes.length > 0 ? activeSelectedScenes : undefined,
        hookConfig,
      });
      setActiveJob(job);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to start AI Reel workflow.'
      );
    } finally {
      setIsLaunching(false);
    }
  };

  const toggleSceneSelection = (sceneId: string) => {
    setCustomScenes((prev) =>
      prev.map((s) => (s.id === sceneId ? { ...s, selected: !s.selected } : s))
    );
  };

  const updateSceneField = <K extends keyof AnalyzedScene>(
    sceneId: string,
    field: K,
    value: AnalyzedScene[K]
  ) => {
    setCustomScenes((prev) =>
      prev.map((s) => (s.id === sceneId ? { ...s, [field]: value } : s))
    );
  };

  const promoteSceneToHook = (sceneId: string) => {
    setCustomScenes((prev) => {
      const idx = prev.findIndex((s) => s.id === sceneId);
      if (idx <= 0) return prev;
      const target = { ...prev[idx], selected: true, isHookCandidate: true };
      const rest = prev.filter((s) => s.id !== sceneId);
      return [target, ...rest];
    });
  };

  const completedStepsFloor = activeJob
    ? activeJob.currentStep
    : analysis
      ? 6
      : rawVideos.length > 0
        ? styleRefs.length > 0
          ? audioAssets.length > 0 || scriptText.trim()
            ? 3
            : 2
          : 1
        : 0;

  return (
    <section
      aria-label="Automatic AI Reel Generation Workflow"
      className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-6"
    >
      {/* Header & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
            <Clapperboard className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              AI Video Editing Studio
            </h2>
            <p className="text-xs text-zinc-400">
              Scene detection, highlight scoring, silence removal, speech cuts, 3s hooks, smart music &amp; animated captions
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRulesPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer ${
              showRulesPanel
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Editing Rules
          </button>

          <button
            type="button"
            onClick={handleAnalyzePreview}
            disabled={isAnalyzing || rawVideos.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/15 px-4 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50 cursor-pointer"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            Analyze &amp; Preview AI Edit
          </button>

          <button
            type="button"
            onClick={handleLaunchWorkflow}
            disabled={
              isLaunching ||
              activeJob?.status === 'queued' ||
              activeJob?.status === 'processing'
            }
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/20 hover:from-cyan-400 hover:to-violet-500 disabled:opacity-50 cursor-pointer"
          >
            {isLaunching || activeJob?.status === 'processing' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {analysis ? 'Render Customized Reel' : 'Generate AI Reel'}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}

      {/* 6 Editing Presets Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-200">
            Editing Preset
          </span>
          <span className="text-[11px] text-zinc-400">
            {editingRules.description}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {STYLE_PRESETS.map((preset) => {
            const active = editingStyle === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                  active
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-white shadow-sm shadow-cyan-500/10'
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                <p className="text-xs font-semibold truncate">{preset}</p>
                <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                  {DEFAULT_PRESET_RULES[preset].pacing} ·{' '}
                  {DEFAULT_PRESET_RULES[preset].subtitleAnimation.replace('_', ' ')}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Controls */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Video Duration ({maxDuration}s)
          </label>
          <select
            value={maxDuration}
            onChange={(e) => setMaxDuration(Number(e.target.value))}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          >
            <option value={15}>15 seconds (Hook Short)</option>
            <option value={30}>30 seconds (Standard Reel)</option>
            <option value={45}>45 seconds (Story Reel)</option>
            <option value={60}>60 seconds (Deep Dive)</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Aspect Ratio &amp; Platform
          </label>
          <div className="flex gap-2">
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
              className="w-1/2 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-2 text-xs text-zinc-100"
            >
              {ASPECT_RATIOS.map((ar) => (
                <option key={ar.value} value={ar.value}>
                  {ar.value}
                </option>
              ))}
            </select>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as PlatformTarget)}
              className="w-1/2 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-2 text-xs text-zinc-100"
            >
              <option value="Instagram Reels">IG Reels</option>
              <option value="YouTube Shorts">YT Shorts</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Transitions
          </label>
          <select
            value={transition}
            onChange={(e) => setTransition(e.target.value as TransitionOption)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          >
            {TRANSITIONS.map((tr) => (
              <option key={tr.value} value={tr.value}>
                {tr.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Background Music (Smart Match)
          </label>
          <select
            value={backgroundMusicFile}
            onChange={(e) => setBackgroundMusicFile(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          >
            <option value="">AI Smart Match (BPM &amp; Mood)</option>
            <option value="none">No background music</option>
            {audioAssets.map((a) => (
              <option key={a.id} value={a.fileName}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Motion &amp; Zoom Effect
          </label>
          <select
            value={editingRules.motionEffect}
            onChange={(e) =>
              setEditingRules((r) => ({
                ...r,
                motionEffect: e.target.value as MotionEffectOption,
              }))
            }
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          >
            {MOTION_EFFECTS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Subtitle Animation
          </label>
          <select
            value={subtitleStyle.animationStyle || 'pop_karaoke'}
            onChange={(e) => {
              const anim = e.target.value as SubtitleAnimationStyle;
              setSubtitleStyle((s) => ({ ...s, animationStyle: anim, animated: true }));
              setEditingRules((r) => ({ ...r, subtitleAnimation: anim }));
            }}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          >
            {SUBTITLE_ANIMATIONS.map((sa) => (
              <option key={sa.value} value={sa.value}>
                {sa.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Script / Voiceover Text (used for XTTS + Whisper Subtitles if no audio uploaded)
          </label>
          <input
            type="text"
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          />
        </div>
      </div>

      {/* Configurable Editing Rules Drawer */}
      {showRulesPanel && (
        <div className="rounded-xl border border-cyan-500/30 bg-zinc-950/80 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5" />
              Configurable AI Editing Rules ({editingStyle})
            </h3>
            <button
              type="button"
              onClick={() => handleSelectPreset(editingStyle)}
              className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
            >
              Reset to Preset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 cursor-pointer">
              <span className="text-zinc-300">Auto Silence Removal</span>
              <input
                type="checkbox"
                checked={editingRules.removeSilence}
                onChange={(e) =>
                  setEditingRules((r) => ({ ...r, removeSilence: e.target.checked }))
                }
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 cursor-pointer">
              <span className="text-zinc-300">Speech-Based Cutting</span>
              <input
                type="checkbox"
                checked={editingRules.speechBasedCutting}
                onChange={(e) =>
                  setEditingRules((r) => ({
                    ...r,
                    speechBasedCutting: e.target.checked,
                  }))
                }
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 cursor-pointer">
              <span className="text-zinc-300">3s Opening Hook</span>
              <input
                type="checkbox"
                checked={editingRules.hookEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setEditingRules((r) => ({ ...r, hookEnabled: checked }));
                  setHookConfig((h) => ({ ...h, enabled: checked }));
                }}
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 cursor-pointer">
              <span className="text-zinc-300">Auto Per-Cut Transitions</span>
              <input
                type="checkbox"
                checked={editingRules.transitionMode === 'auto'}
                onChange={(e) =>
                  setEditingRules((r) => ({
                    ...r,
                    transitionMode: e.target.checked ? 'auto' : transition,
                  }))
                }
              />
            </label>

            <div>
              <span className="block text-[11px] text-zinc-400 mb-1">
                Silence Threshold ({editingRules.silenceThresholdDb} dB)
              </span>
              <input
                type="range"
                min={-45}
                max={-18}
                step={1}
                value={editingRules.silenceThresholdDb}
                onChange={(e) =>
                  setEditingRules((r) => ({
                    ...r,
                    silenceThresholdDb: Number(e.target.value),
                  }))
                }
                className="w-full"
              />
            </div>

            <div>
              <span className="block text-[11px] text-zinc-400 mb-1">
                Min Silence Gap ({editingRules.minSilenceSec}s)
              </span>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={editingRules.minSilenceSec}
                onChange={(e) =>
                  setEditingRules((r) => ({
                    ...r,
                    minSilenceSec: Number(e.target.value),
                  }))
                }
                className="w-full"
              />
            </div>

            <div>
              <span className="block text-[11px] text-zinc-400 mb-1">
                Music Volume ({Math.round(editingRules.musicVolume * 100)}%)
              </span>
              <input
                type="range"
                min={0.05}
                max={0.6}
                step={0.02}
                value={editingRules.musicVolume}
                onChange={(e) =>
                  setEditingRules((r) => ({
                    ...r,
                    musicVolume: Number(e.target.value),
                  }))
                }
                className="w-full"
              />
            </div>

            <div>
              <span className="block text-[11px] text-zinc-400 mb-1">
                Subtitle Position
              </span>
              <select
                value={subtitleStyle.position || 'bottom'}
                onChange={(e) =>
                  setSubtitleStyle((s) => ({
                    ...s,
                    position: e.target.value as 'bottom' | 'center' | 'top',
                  }))
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="bottom">Bottom Third</option>
                <option value="center">Center (Viral)</option>
                <option value="top">Top</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Interactive AI Analysis Preview & Customization */}
      {analysis && (
        <div className="space-y-4 rounded-xl border border-violet-500/30 bg-zinc-950/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-400" />
                AI Edit Preview &amp; Customization
              </h3>
              <p className="text-[11px] text-zinc-400">
                Detected {analysis.detectedSceneCuts} scene cuts · Removed{' '}
                {analysis.silenceRemovedSeconds}s silence · Transcript:{' '}
                {analysis.transcriptEngine}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {analysis.hashtags?.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-cyan-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* AI-Generated Titles & First 3 Seconds Hook */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Type className="h-3.5 w-3.5 text-cyan-400" />
                  AI-Generated Titles ({analysis.titleEngine})
                </span>
              </div>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
              />
              <div className="space-y-1.5">
                {analysis.aiTitles.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCustomTitle(t.title)}
                    className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] cursor-pointer ${
                      customTitle === t.title
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-white'
                        : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <span className="truncate pr-2">{t.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-emerald-400">
                      {t.viralScore} · {t.angle}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  First 3 Seconds Hook
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hookConfig.enabled ?? true}
                    onChange={(e) =>
                      setHookConfig((h) => ({ ...h, enabled: e.target.checked }))
                    }
                  />
                  Burn 3s Hook Overlay
                </label>
              </div>
              <input
                type="text"
                value={hookConfig.headline}
                onChange={(e) =>
                  setHookConfig((h) => ({ ...h, headline: e.target.value }))
                }
                placeholder="Opening 3-second hook headline..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-amber-200"
              />
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-zinc-400">Hook Motion:</span>
                <select
                  value={hookConfig.motionEffect || 'punch_in'}
                  onChange={(e) =>
                    setHookConfig((h) => ({
                      ...h,
                      motionEffect: e.target.value as MotionEffectOption,
                    }))
                  }
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
                >
                  {MOTION_EFFECTS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Smart Music Match Summary */}
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5 text-[11px] space-y-1">
                <div className="flex items-center justify-between text-zinc-200 font-medium">
                  <span className="flex items-center gap-1.5">
                    <Music2 className="h-3.5 w-3.5 text-emerald-400" />
                    Smart Music Selection
                  </span>
                  {analysis.musicSelection.matchScore > 0 && (
                    <span className="font-mono text-emerald-400">
                      {analysis.musicSelection.matchScore}% match
                    </span>
                  )}
                </div>
                <p className="text-zinc-400">
                  {analysis.musicSelection.selectedFileName
                    ? `${analysis.musicSelection.selectedFileName} — ${analysis.musicSelection.reason}`
                    : analysis.musicSelection.reason}
                </p>
              </div>
            </div>
          </div>

          {/* Detected Scenes & Highlights Customization */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Scissors className="h-3.5 w-3.5 text-violet-400" />
                Detected Scenes &amp; AI Highlights (
                {customScenes.filter((s) => s.selected).length}/{customScenes.length}{' '}
                selected)
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {customScenes.map((scene, idx) => (
                <div
                  key={scene.id}
                  className={`rounded-xl border p-3 space-y-2 text-xs transition ${
                    scene.selected
                      ? 'border-violet-500/40 bg-zinc-900/80'
                      : 'border-zinc-800/70 bg-zinc-950/50 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-semibold text-zinc-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(scene.selected)}
                        onChange={() => toggleSceneSelection(scene.id)}
                      />
                      <span>
                        #{idx + 1} {idx === 0 ? '(3s Hook)' : ''}
                      </span>
                    </label>
                    <span className="rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] text-violet-200">
                      Score {scene.score}
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-400 truncate">
                    {scene.source} · {scene.start}s → {scene.end}s ({scene.duration}s)
                  </p>
                  <p className="text-[10px] text-zinc-400">{scene.reason}</p>

                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={scene.motionEffect}
                      onChange={(e) =>
                        updateSceneField(
                          scene.id,
                          'motionEffect',
                          e.target.value as MotionEffectOption
                        )
                      }
                      className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[10px] text-zinc-200"
                    >
                      {MOTION_EFFECTS.filter((m) => m.value !== 'dynamic_auto').map(
                        (m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        )
                      )}
                    </select>
                    <select
                      value={scene.transition}
                      onChange={(e) =>
                        updateSceneField(
                          scene.id,
                          'transition',
                          e.target.value as TransitionOption
                        )
                      }
                      className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[10px] text-zinc-200"
                    >
                      {TRANSITIONS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => promoteSceneToHook(scene.id)}
                      className="inline-flex items-center gap-1 text-[10px] text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                      Make Opening 3s Hook
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Editable Subtitles */}
          {editableSubtitles.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold text-zinc-200">
                Animated Subtitles ({editableSubtitles.length} segments)
              </span>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {editableSubtitles.map((seg, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs">
                    <span className="w-20 shrink-0 font-mono text-[10px] text-zinc-500">
                      {seg.start}s–{seg.end}s
                    </span>
                    <input
                      type="text"
                      value={seg.text}
                      onChange={(e) =>
                        setEditableSubtitles((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, text: e.target.value } : item
                          )
                        )
                      }
                      className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Real-time 12-Step Progress Tracker */}
      <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-zinc-200">
            Workflow Progress{' '}
            {activeJob ? `— ${activeJob.stage.replace(/_/g, ' ')}` : '(Ready)'}
          </span>
          <span className="font-mono text-cyan-300">
            {activeJob
              ? `${activeJob.progress}%`
              : `${Math.round((completedStepsFloor / 12) * 100)}%`}
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-500 to-fuchsia-500 transition-all duration-300"
            style={{
              width: `${activeJob ? activeJob.progress : Math.round((completedStepsFloor / 12) * 100)}%`,
            }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-1">
          {WORKFLOW_STEPS.map((label, idx) => {
            const stepNum = idx + 1;
            const isDone =
              activeJob?.status === 'completed' || stepNum <= completedStepsFloor;
            const isRunning =
              activeJob?.status === 'processing' &&
              stepNum === activeJob.currentStep;

            return (
              <div
                key={label}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                  isDone
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : isRunning
                      ? 'border-violet-500/40 bg-violet-500/15 text-violet-200'
                      : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-500'
                }`}
              >
                {isRunning ? (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-violet-400" />
                ) : (
                  <CheckCircle2
                    className={`h-3 w-3 shrink-0 ${
                      isDone ? 'text-emerald-400' : 'text-zinc-600'
                    }`}
                  />
                )}
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Generated Storyboard & Final Render */}
      {activeJob?.storyboard && activeJob.storyboard.length > 0 && (
        <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Film className="h-4 w-4 text-violet-400" />
              Generated Storyboard ({activeJob.storyboard.length} scenes)
            </h3>
            {activeJob.editingPlan && (
              <span className="text-[11px] text-zinc-400">
                {activeJob.editingPlan.aspectRatio} · {activeJob.editingPlan.editingStyle}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeJob.storyboard.map((scene) => (
              <div
                key={scene.sceneNumber}
                className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-violet-300">
                    Scene {scene.sceneNumber}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {scene.timelineStart}s–{scene.timelineEnd}s
                  </span>
                </div>
                <p className="truncate text-xs font-medium text-zinc-200">
                  {scene.source} ({scene.sourceStart}s→{scene.sourceEnd}s)
                </p>
                <p className="text-[11px] text-zinc-400">{scene.reason}</p>
                {scene.caption && (
                  <p className="rounded bg-black/50 px-2 py-1 text-[11px] text-amber-200">
                    &ldquo;{scene.caption}&rdquo;
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeJob?.status === 'completed' && activeJob.result && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-emerald-200">
                Final Reel Rendered Successfully
              </p>
              <p className="text-xs text-emerald-300/80">
                {activeJob.result.fileName} · {activeJob.result.resolution} ·{' '}
                {activeJob.result.durationSeconds}s
              </p>
            </div>
            <a
              href={getAssetMediaUrl(activeJob.exportUrl)}
              download={activeJob.result.fileName}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              Download MP4
            </a>
          </div>
          <video
            src={getAssetMediaUrl(activeJob.exportUrl)}
            controls
            className="max-h-80 w-full rounded-xl bg-black"
          />
        </div>
      )}

      {activeJob?.status === 'failed' && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          Render failed: {activeJob.error || 'Unknown pipeline error'}
        </div>
      )}
    </section>
  );
}
