import { getAuthHeaders } from '@/lib/authHeaders';
import { API_BASE_URL } from '@/lib/uploadApi';
import {
  AiAnalysisResult,
  AspectRatioOption,
  CreateReelInput,
  EditingRules,
  ExportRecord,
  HookConfig,
  ReelProject,
  RenderJobStatus,
  AnalyzedScene,
  SubtitleSegment,
  SubtitleStyleConfig,
  TextOverlayItem,
  TimelineEditorState,
  TransitionOption,
  UploadCategory,
  UploadedAsset,
  VoicePreset,
} from '@/types/studio';

export async function fetchProjects(): Promise<ReelProject[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/api/projects`, {
    cache: 'no-store',
    headers,
  });
  if (!res.ok) throw new Error('Failed to load projects.');
  const data = await res.json();
  return Array.isArray(data.projects) ? data.projects : [];
}

export async function fetchProjectById(projectId: string): Promise<ReelProject> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}`,
    { cache: 'no-store', headers }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load project.');
  return data.project as ReelProject;
}

export async function saveProjectEditorState(
  projectId: string,
  editorState: TimelineEditorState
): Promise<{ project: ReelProject; editorState: TimelineEditorState }> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/editor`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({ editorState }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save editor state.');
  return {
    project: data.project as ReelProject,
    editorState: data.editorState as TimelineEditorState,
  };
}

export async function createProjectRecord(
  input: CreateReelInput
): Promise<ReelProject> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`${API_BASE_URL}/api/projects/create`, {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to create project.');
  return data.project as ReelProject;
}

export async function renameProjectRecord(
  projectId: string,
  title: string
): Promise<ReelProject> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ title }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to rename project.');
  return data.project as ReelProject;
}

export async function retryProjectJob(
  projectId: string
): Promise<RenderJobStatus> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/retry`,
    { method: 'POST', headers }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to retry failed job.');
  return data.job as RenderJobStatus;
}

export async function deleteProjectRecord(projectId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}`,
    { method: 'DELETE', headers }
  );
  if (!res.ok) throw new Error('Failed to delete project.');
}

export async function fetchExports(): Promise<ExportRecord[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/api/exports`, {
    cache: 'no-store',
    headers,
  });
  if (!res.ok) throw new Error('Failed to load exports.');
  const data = await res.json();
  return Array.isArray(data.exports) ? data.exports : [];
}

export async function deleteExportItem(exportId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `${API_BASE_URL}/api/exports/${encodeURIComponent(exportId)}`,
    { method: 'DELETE', headers }
  );
  if (!res.ok) throw new Error('Failed to delete export.');
}

export async function fetchAvailableVoices(): Promise<VoicePreset[]> {
  const res = await fetch(`${API_BASE_URL}/api/ai/voices`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load available AI voices.');
  }
  const data = await res.json();
  return Array.isArray(data.voices) ? data.voices : [];
}

export async function generateAiVoice(params: {
  projectId: string;
  text: string;
  voiceId: string;
}): Promise<{ engine: string; asset: UploadedAsset }> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`${API_BASE_URL}/api/ai/voice/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate AI voice.');
  }
  return { engine: data.engine, asset: data.asset };
}

export async function generateSubtitles(params: {
  projectId: string;
  fileName: string;
  category: UploadCategory;
  fallbackScript?: string;
}): Promise<{ engine: string; duration: number; segments: SubtitleSegment[] }> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`${API_BASE_URL}/api/ai/subtitles/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate subtitles.');
  }
  return {
    engine: data.engine,
    duration: data.duration,
    segments: Array.isArray(data.segments) ? data.segments : [],
  };
}

export async function fetchEditingPresets(): Promise<EditingRules[]> {
  const res = await fetch(`${API_BASE_URL}/api/ai/presets`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load editing presets.');
  const data = await res.json();
  return Array.isArray(data.presets) ? data.presets : [];
}

export async function analyzeProjectAi(params: {
  projectId: string;
  editingStyle: string;
  platform: string;
  aspectRatio: AspectRatioOption;
  maxDuration: number;
  scriptText?: string;
  editingRules?: Partial<EditingRules>;
}): Promise<AiAnalysisResult> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`${API_BASE_URL}/api/ai/analyze`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to analyze project footage.');
  }
  return data.analysis as AiAnalysisResult;
}

export async function startVideoRenderJob(params: {
  projectId: string;
  title: string;
  platform: string;
  scriptText: string;
  voiceId: string;
  enableSubtitles: boolean;
  subtitleSegments: SubtitleSegment[];
  subtitleStyle: SubtitleStyleConfig;
  aspectRatio?: AspectRatioOption;
  editingStyle?: string;
  transition?: TransitionOption;
  maxDuration?: number;
  backgroundMusicFile?: string;
  voiceoverFile?: string;
  editingRules?: Partial<EditingRules>;
  customScenes?: AnalyzedScene[];
  hookConfig?: HookConfig;
  textOverlays?: TextOverlayItem[];
}): Promise<RenderJobStatus> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`${API_BASE_URL}/api/projects`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to start AI video render job.');
  }
  return data.job as RenderJobStatus;
}

export async function fetchRenderJobStatus(
  jobId: string
): Promise<RenderJobStatus> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `${API_BASE_URL}/api/projects/jobs/${encodeURIComponent(jobId)}`,
    { cache: 'no-store', headers }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to fetch render job status.');
  }
  return data.job as RenderJobStatus;
}
