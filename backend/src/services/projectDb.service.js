const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { getMetadataDir } = require('../config/uploadConfig');
const { supabase } = require('../config/supabase');

function getProjectsDbPath() {
  return path.join(getMetadataDir(), 'projects.db.json');
}

function readRawProjects() {
  const filePath = getProjectsDbPath();
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readAllProjects(userId = null) {
  const all = readRawProjects();
  if (!userId) return all;
  return all.filter((p) => p.userId === userId);
}

function writeAllProjects(projects) {
  fs.writeFileSync(getProjectsDbPath(), JSON.stringify(projects, null, 2), 'utf-8');
}

async function syncProjectToSupabase(project) {
  if (!supabase || !project?.userId) return;
  try {
    await supabase.from('projects').upsert(
      {
        id: project.id,
        user_id: project.userId,
        title: project.title,
        platform: project.platform,
        status: project.status,
        duration: project.duration || '0:00',
        aspect_ratio: project.aspectRatio,
        editing_style: project.editingStyle || null,
        viral_score: project.viralScore ?? 90,
        pipeline: project.pipeline || ['Whisper', 'XTTS v2', 'FFmpeg'],
        progress: project.progress ?? 0,
        current_step: project.currentStep ?? 0,
        stage: project.stage || 'draft',
        last_export_url: project.lastExportUrl || null,
        last_error: project.lastError || null,
        editor_state: project.editorState || null,
        updated_at: project.updatedAt,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Keep local DB authoritative if Supabase table is not yet provisioned
  }
}

async function deleteProjectFromSupabase(projectId, userId) {
  if (!supabase || !userId) return;
  try {
    await supabase
      .from('projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId);
  } catch {
    // Ignore if Supabase table is not yet provisioned
  }
}

function getProjectById(projectId) {
  return readRawProjects().find((p) => p.id === projectId) || null;
}

function assertProjectOwnership(projectId, userId) {
  const project = getProjectById(projectId);
  if (!project) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }
  if (userId && project.userId && project.userId !== userId) {
    const err = new Error('Forbidden: You do not have access to this private project.');
    err.statusCode = 403;
    throw err;
  }
  return project;
}

function getProjectForUser(projectId, userId) {
  return assertProjectOwnership(projectId, userId);
}

function createProject(input = {}, userId = 'local_dev_user') {
  const projects = readRawProjects();
  const id = `proj_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const now = new Date().toISOString();

  const pipeline = ['FFmpeg'];
  if (input.enableWhisper !== false) pipeline.unshift('Whisper');
  if (input.enableXtts !== false) pipeline.splice(1, 0, 'XTTS v2');

  const project = {
    id,
    userId,
    title: String(input.title || 'Untitled Viral Reel').trim() || 'Untitled Viral Reel',
    platform: input.platform || 'Instagram Reels',
    status: 'Draft',
    duration: '0:00',
    aspectRatio: input.aspectRatio || '9:16',
    editingStyle: input.stylePreset || input.editingStyle || 'Hormozi Bold Captions',
    transition: input.transition || 'fade',
    maxDuration: Number(input.maxDuration || 30),
    viralScore: 90,
    pipeline,
    progress: 0,
    currentStep: 0,
    stage: 'draft',
    lastJobId: null,
    lastJobPayload: null,
    lastExportUrl: null,
    lastError: null,
    editingPlan: null,
    storyboard: [],
    editorState: null,
    createdAt: now,
    updatedAt: now,
  };

  writeAllProjects([project, ...projects]);
  void syncProjectToSupabase(project);
  return project;
}

function upsertProject(projectData) {
  const projects = readRawProjects();
  const idx = projects.findIndex((p) => p.id === projectData.id);
  const updated = { ...projectData, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    projects[idx] = { ...projects[idx], ...updated };
  } else {
    projects.unshift(updated);
  }
  writeAllProjects(projects);
  const saved = idx >= 0 ? projects[idx] : updated;
  void syncProjectToSupabase(saved);
  return saved;
}

function updateProjectStatus(projectId, patch) {
  const existing = getProjectById(projectId);
  if (!existing) {
    return upsertProject({
      id: projectId,
      userId: patch.userId || 'local_dev_user',
      title: patch.title || `Project ${projectId}`,
      platform: patch.platform || 'Instagram Reels',
      status: patch.status || 'Draft',
      duration: '0:00',
      aspectRatio: patch.aspectRatio || '9:16',
      pipeline: ['Whisper', 'XTTS v2', 'FFmpeg'],
      createdAt: new Date().toISOString(),
      ...patch,
    });
  }
  return upsertProject({ ...existing, ...patch });
}

function renameProject(projectId, userId, newTitle) {
  const existing = assertProjectOwnership(projectId, userId);
  const cleanTitle = String(newTitle || '').trim();
  if (!cleanTitle) {
    const err = new Error('Project title cannot be empty.');
    err.statusCode = 400;
    throw err;
  }
  return upsertProject({
    ...existing,
    title: cleanTitle,
  });
}

function formatTimelineDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function updateProjectEditorState(projectId, editorState, userId = null) {
  const existing = getProjectById(projectId);
  if (existing && userId && existing.userId && existing.userId !== userId) {
    const err = new Error("Forbidden: You cannot modify another user's project.");
    err.statusCode = 403;
    throw err;
  }

  const clips = Array.isArray(editorState?.clips) ? editorState.clips : [];
  const totalSec = clips.reduce((acc, clip) => {
    const start = Number(clip.sourceStart) || 0;
    const end = Number(clip.sourceEnd) || start;
    return acc + Math.max(0, end - start);
  }, 0);

  const patch = {
    editorState: {
      ...editorState,
      updatedAt: new Date().toISOString(),
    },
    ...(editorState?.aspectRatio ? { aspectRatio: editorState.aspectRatio } : {}),
    ...(clips.length > 0 ? { duration: formatTimelineDuration(totalSec) } : {}),
  };

  if (!existing) {
    return upsertProject({
      id: projectId,
      userId: userId || 'local_dev_user',
      title: `Project ${projectId}`,
      platform: 'Instagram Reels',
      status: 'Draft',
      duration: formatTimelineDuration(totalSec),
      aspectRatio: editorState?.aspectRatio || '9:16',
      pipeline: ['Whisper', 'XTTS v2', 'FFmpeg'],
      createdAt: new Date().toISOString(),
      ...patch,
    });
  }

  return upsertProject({ ...existing, ...patch });
}

function deleteProject(projectId, userId = null) {
  const projects = readRawProjects();
  const target = projects.find((p) => p.id === projectId);
  if (!target) return false;
  if (userId && target.userId && target.userId !== userId) {
    const err = new Error("Forbidden: You cannot delete another user's project.");
    err.statusCode = 403;
    throw err;
  }
  const filtered = projects.filter((p) => p.id !== projectId);
  writeAllProjects(filtered);
  void deleteProjectFromSupabase(projectId, userId || target.userId);
  return true;
}

module.exports = {
  readAllProjects,
  createProject,
  getProjectById,
  getProjectForUser,
  assertProjectOwnership,
  renameProject,
  updateProjectStatus,
  updateProjectEditorState,
  deleteProject,
};
