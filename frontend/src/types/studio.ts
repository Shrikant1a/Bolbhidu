export type NavSection =
  | 'overview'
  | 'editor'
  | 'uploads'
  | 'projects'
  | 'exports'
  | 'settings';

export type UploadCategory =
  | 'raw-footage'
  | 'style-reference-video'
  | 'style-reference-image'
  | 'audio';

export type PlatformTarget = 'Instagram Reels' | 'YouTube Shorts';

export type ProjectStatus =
  | 'Draft'
  | 'Queued'
  | 'Rendering'
  | 'Ready'
  | 'Failed';

export interface UploadedAsset {
  id: string;
  projectId: string;
  name: string;
  fileName: string;
  sizeBytes: number;
  category: UploadCategory;
  mimeType: string;
  uploadedAt: string;
  format: string;
  durationSeconds?: number | null;
  thumbnailDataUrl?: string | null;
  url: string;
}

export interface UploadProgressItem {
  tempId: string;
  fileName: string;
  category: UploadCategory;
  progress: number;
}

export interface ReelProject {
  id: string;
  title: string;
  platform: PlatformTarget;
  status: ProjectStatus;
  duration: string;
  aspectRatio: AspectRatioOption;
  editingStyle?: string;
  viralScore: number;
  pipeline: string[];
  progress?: number;
  currentStep?: number;
  stage?: string;
  lastExportUrl?: string | null;
  lastError?: string | null;
  editorState?: TimelineEditorState | null;
  updatedAt: string;
}

export interface ExportRecord {
  id: string;
  projectId: string;
  fileName: string;
  projectTitle: string;
  platform: PlatformTarget;
  resolution: string;
  fileSize?: string;
  sizeBytes?: number;
  durationSeconds?: number;
  exportUrl: string;
  exportedAt: string;
  status: 'Completed' | 'Processing';
}

export interface CreateReelInput {
  title: string;
  platform: PlatformTarget;
  enableWhisper: boolean;
  enableXtts: boolean;
  stylePreset: string;
}

export interface VoicePreset {
  id: string;
  name: string;
  language: string;
  style: string;
}

export interface SubtitleSegment {
  start: number;
  end: number;
  text: string;
}

export type SubtitleAnimationStyle =
  | 'pop_karaoke'
  | 'kinetic_bounce'
  | 'fade_slide'
  | 'typewriter_glow'
  | 'minimal_clean';

export type MotionEffectOption =
  | 'dynamic_auto'
  | 'ken_burns_in'
  | 'ken_burns_out'
  | 'punch_in'
  | 'pan_left'
  | 'pan_right'
  | 'none';

export interface SubtitleStyleConfig {
  font: string;
  size: number;
  color: string;
  highlightColor: string;
  animated: boolean;
  animationStyle?: SubtitleAnimationStyle;
  position?: 'bottom' | 'center' | 'top';
}

export type AspectRatioOption = '9:16' | '1:1' | '16:9' | '4:5';

export type TransitionOption =
  | 'cut'
  | 'fade'
  | 'dissolve'
  | 'slideleft'
  | 'slideright'
  | 'slideup'
  | 'wipeleft'
  | 'wiperight'
  | 'smoothleft'
  | 'zoomin'
  | 'circleopen';

export interface EditingRules {
  id: string;
  label: string;
  description: string;
  aspectRatio: AspectRatioOption;
  pacing: 'fast' | 'medium' | 'slow';
  minClipDuration: number;
  maxClipDuration: number;
  removeSilence: boolean;
  silenceThresholdDb: number;
  minSilenceSec: number;
  silencePaddingSec: number;
  speechBasedCutting: boolean;
  speechSnapToleranceSec: number;
  highlightWeights: {
    speech: number;
    energy: number;
    motion: number;
    hook: number;
  };
  transitionMode: string;
  defaultTransition: TransitionOption;
  transitionDuration: number;
  motionEffect: MotionEffectOption;
  subtitleAnimation: SubtitleAnimationStyle;
  subtitleStyle: SubtitleStyleConfig;
  musicMoodTarget: string;
  musicVolume: number;
  duckingStrength: number;
  hookEnabled: boolean;
  hookDurationSec: number;
  hookMotion: MotionEffectOption;
}

export interface AnalyzedScene {
  id: string;
  sourcePath: string;
  source: string;
  start: number;
  end: number;
  duration: number;
  score: number;
  reason: string;
  reasons: string[];
  audioEnergyDb: number;
  motionScore: number;
  speechDensity: number;
  nlpSalience: number;
  isHookCandidate: boolean;
  motionEffect: MotionEffectOption;
  transition: TransitionOption;
  transcriptExcerpt: string;
  selected?: boolean;
}

export interface AiTitleOption {
  title: string;
  angle: string;
  viralScore: number;
}

export interface HookConfig {
  enabled?: boolean;
  headline: string;
  subtext?: string;
  durationSec: number;
  motionEffect?: MotionEffectOption;
}

export interface MusicSelectionReport {
  selectedPath: string | null;
  selectedFileName: string | null;
  bpm?: number;
  mood?: string;
  matchScore: number;
  reason: string;
  candidates: Array<{
    fileName: string;
    bpm: number;
    energyDb: number;
    mood: string;
    matchScore: number;
  }>;
}

export interface AiAnalysisResult {
  preset: string;
  editingRules: EditingRules;
  transcriptEngine: string;
  transcriptSegments: SubtitleSegment[];
  silenceRemovedSeconds: number;
  detectedSceneCuts: number;
  candidates: AnalyzedScene[];
  selectedScenes: AnalyzedScene[];
  musicSelection: MusicSelectionReport;
  aiTitles: AiTitleOption[];
  hook: HookConfig;
  hashtags: string[];
  keyphrases: string[];
  titleEngine: string;
}

export interface StoryboardScene {
  sceneNumber: number;
  source: string;
  sourceStart: number;
  sourceEnd: number;
  timelineStart: number;
  timelineEnd: number;
  duration: number;
  transition: string;
  reason: string;
  caption: string;
}

export interface EditingPlan {
  editingStyle: string;
  aspectRatio: string;
  transition: string;
  targetDuration: number;
  styleReferenceUsed: string | null;
  hasVoiceover: boolean;
  hasBackgroundMusic: boolean;
  clipCount: number;
}

export interface RenderJobStatus {
  jobId: string;
  projectId: string;
  title: string;
  platform: PlatformTarget;
  aspectRatio: AspectRatioOption;
  editingStyle: string;
  transition: TransitionOption;
  maxDuration: number;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  stage: string;
  currentStep: number;
  progress: number;
  outputFileName: string;
  exportUrl: string;
  editingPlan: EditingPlan | null;
  storyboard: StoryboardScene[];
  result: {
    fileName: string;
    sizeBytes: number;
    durationSeconds: number;
    resolution: string;
    aspectRatio: string;
    subtitlesApplied: boolean;
  } | null;
  error: string | null;
}

export interface TimelineVideoClip {
  id: string;
  assetId: string;
  sourceFileName: string;
  title: string;
  url: string;
  sourceStart: number;
  sourceEnd: number;
  maxSourceDuration: number;
  volume: number; // 0 to 1
  muted?: boolean;
  transition: TransitionOption;
  motionEffect: MotionEffectOption;
  thumbnailDataUrl?: string | null;
}

export interface TimelineAudioClip {
  id: string;
  assetId: string;
  fileName: string;
  title: string;
  url: string;
  start: number; // timeline start in seconds
  sourceStart: number;
  sourceEnd: number;
  maxSourceDuration: number;
  volume: number; // 0 to 1.5
  muted: boolean;
  kind: 'music' | 'voiceover';
}

export interface TimelineSubtitleItem {
  id: string;
  start: number;
  end: number;
  text: string;
}

export interface TextOverlayItem {
  id: string;
  text: string;
  start: number;
  end: number;
  x: number; // 0-100 percentage
  y: number; // 0-100 percentage
  fontSize: number;
  color: string;
  backgroundColor: string;
  fontWeight: 'normal' | 'bold' | 'extrabold';
}

export interface TimelineEditorState {
  aspectRatio: AspectRatioOption;
  clips: TimelineVideoClip[];
  audioTracks: TimelineAudioClip[];
  subtitles: TimelineSubtitleItem[];
  subtitleStyle: SubtitleStyleConfig;
  textOverlays: TextOverlayItem[];
  masterVolume: number;
  updatedAt?: string;
}
