const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  STUDIO_ROOT,
  getMetadataDir,
  getProjectCategoryDir,
  sanitizeSegment,
} = require('../config/uploadConfig');
const { envConfig } = require('../config/env');
const { supabase } = require('../config/supabase');
const { logger } = require('./logger.service');
const { readProjectUploads } = require('./uploadMetadata.service');
const {
  getProjectById,
  updateProjectStatus,
} = require('./projectDb.service');

const jobs = new Map();
const jobQueue = [];
const activeProcesses = new Map();
const MAX_STDERR_BYTES = 64 * 1024;

function getExportsMetadataPath() {
  return path.join(getMetadataDir(), 'exports.json');
}

function readExportsHistory(userId = null) {
  const filePath = getExportsMetadataPath();
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const list = Array.isArray(parsed) ? parsed : [];
    if (!userId) return list;
    return list.filter((e) => e.userId === userId);
  } catch {
    return [];
  }
}

async function syncExportToSupabase(record, fullFilePath) {
  if (!supabase || !record?.userId) return;
  try {
    let storagePath = null;
    if (fullFilePath && fs.existsSync(fullFilePath)) {
      const storageKey = `${record.userId}/${record.projectId}/${record.fileName}`;
      const fileBuffer = fs.readFileSync(fullFilePath);
      const { error: uploadErr } = await supabase.storage
        .from('project-exports')
        .upload(storageKey, fileBuffer, {
          contentType: 'video/mp4',
          upsert: true,
        });
      if (!uploadErr) storagePath = storageKey;
    }

    await supabase.from('exports').upsert(
      {
        id: record.id,
        project_id: record.projectId,
        user_id: record.userId,
        file_name: record.fileName,
        project_title: record.projectTitle,
        platform: record.platform,
        resolution: record.resolution,
        size_bytes: record.sizeBytes || 0,
        duration_seconds: record.durationSeconds || 0,
        storage_path: storagePath,
        export_url: record.exportUrl,
        status: record.status || 'Completed',
        exported_at: record.exportedAt,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Keep local export metadata authoritative if Supabase is not provisioned
  }
}

function appendExportRecord(record, fullFilePath = null) {
  const existing = readExportsHistory();
  const updated = [record, ...existing];
  fs.writeFileSync(getExportsMetadataPath(), JSON.stringify(updated, null, 2), 'utf-8');
  void syncExportToSupabase(record, fullFilePath);
  return record;
}

function deleteExportRecord(exportId, userId = null) {
  const existing = readExportsHistory();
  const target = existing.find((e) => e.id === exportId);
  if (!target) return false;
  if (userId && target.userId && target.userId !== userId) {
    const err = new Error("Forbidden: You cannot delete another user's export.");
    err.statusCode = 403;
    throw err;
  }
  const fullPath = path.join(
    STUDIO_ROOT,
    'export',
    sanitizeSegment(target.projectId, 'default'),
    path.basename(target.fileName)
  );
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
  const filtered = existing.filter((e) => e.id !== exportId);
  fs.writeFileSync(getExportsMetadataPath(), JSON.stringify(filtered, null, 2), 'utf-8');
  if (supabase && (userId || target.userId)) {
    const uid = userId || target.userId;
    void supabase
      .storage
      .from('project-exports')
      .remove([`${uid}/${target.projectId}/${target.fileName}`]);
    void supabase
      .from('exports')
      .delete()
      .eq('id', exportId)
      .eq('user_id', uid);
  }
  return true;
}

function resolveProjectMediaPaths(projectId, options = {}) {
  const uploads = readProjectUploads(projectId);
  const rawDir = getProjectCategoryDir(projectId, 'raw-footage');
  const styleVidDir = getProjectCategoryDir(projectId, 'style-reference-video');
  const audioDir = getProjectCategoryDir(projectId, 'audio');

  const rawVideos =
    Array.isArray(options.rawVideoPaths) && options.rawVideoPaths.length > 0
      ? options.rawVideoPaths
      : uploads
          .filter((u) => u.category === 'raw-footage')
          .map((u) => path.join(rawDir, u.fileName))
          .filter((p) => fs.existsSync(p));

  const styleRefVideos = uploads
    .filter((u) => u.category === 'style-reference-video')
    .map((u) => path.join(styleVidDir, u.fileName))
    .filter((p) => fs.existsSync(p));

  const audioFiles = uploads
    .filter((u) => u.category === 'audio')
    .map((u) => path.join(audioDir, u.fileName))
    .filter((p) => fs.existsSync(p));

  const backgroundMusic =
    options.backgroundMusicFile === 'none'
      ? null
      : options.backgroundMusicFile
      ? path.join(audioDir, path.basename(options.backgroundMusicFile))
      : options.backgroundMusicPath || audioFiles[0] || null;

  const voiceover = options.voiceoverFile
    ? path.join(audioDir, path.basename(options.voiceoverFile))
    : options.voiceoverPath || (audioFiles.length > 1 ? audioFiles[1] : null);

  return {
    rawVideos,
    styleReference: styleRefVideos[0] || null,
    backgroundMusic: backgroundMusic && fs.existsSync(backgroundMusic) ? backgroundMusic : null,
    audioFiles,
    voiceover: voiceover && fs.existsSync(voiceover) ? voiceover : null,
  };
}

function formatDurationMMSS(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function cleanupJobTempFiles(tempFiles = []) {
  for (const filePath of tempFiles) {
    try {
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore cleanup errors on already-removed temp files
    }
  }
}

function drainJobQueue() {
  while (
    activeProcesses.size < envConfig.maxConcurrentJobs &&
    jobQueue.length > 0
  ) {
    const nextItem = jobQueue.shift();
    if (!nextItem) break;
    const { job, args, tempFiles } = nextItem;
    if (job.status === 'cancelled') {
      cleanupJobTempFiles(tempFiles);
      continue;
    }
    startJobProcess(job, args, tempFiles);
  }
}

function startJobProcess(job, args, tempFiles) {
  const pythonBin = envConfig.pythonBin || 'python';
  const safeProject = job.projectId;
  job.status = 'processing';
  job.stage = 'starting';
  job.startedAt = new Date().toISOString();

  logger.info('job_started', {
    jobId: job.jobId,
    projectId: safeProject,
    userId: job.userId,
    activeWorkers: activeProcesses.size + 1,
    queueDepth: jobQueue.length,
  });

  const child = spawn(pythonBin, args, {
    cwd: path.join(STUDIO_ROOT, 'ai-processing'),
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  activeProcesses.set(job.jobId, child);

  let timedOut = false;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    logger.error('job_timeout', {
      jobId: job.jobId,
      projectId: safeProject,
      timeoutMs: envConfig.jobTimeoutMs,
    });
    try {
      child.kill('SIGKILL');
    } catch {
      // Ignore if process already exited
    }
  }, envConfig.jobTimeoutMs);
  if (typeof timeoutHandle.unref === 'function') {
    timeoutHandle.unref();
  }

  let stdoutBuffer = '';
  let stderrBuffer = '';

  child.stdout.on('data', (chunk) => {
    stdoutBuffer += chunk.toString('utf-8');
    const lines = stdoutBuffer.split(/\r?\n/);
    stdoutBuffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const evt = JSON.parse(line);
        if (evt.event === 'stage') {
          job.status = 'processing';
          job.stage = evt.stage;
          job.currentStep = evt.step ?? job.currentStep;
          job.progress = evt.progress ?? job.progress;
          if (evt.editingPlan) job.editingPlan = evt.editingPlan;
          if (Array.isArray(evt.storyboard)) job.storyboard = evt.storyboard;

          updateProjectStatus(safeProject, {
            status: 'Rendering',
            stage: job.stage,
            currentStep: job.currentStep,
            progress: job.progress,
            editingPlan: job.editingPlan,
            storyboard: job.storyboard,
          });
        } else if (evt.event === 'completed') {
          job.status = 'completed';
          job.stage = 'completed';
          job.currentStep = 12;
          job.progress = 100;
          job.completedAt = new Date().toISOString();
          job.result = evt.result;
          if (evt.result?.editingPlan) job.editingPlan = evt.result.editingPlan;
          if (Array.isArray(evt.result?.storyboard)) job.storyboard = evt.result.storyboard;

          updateProjectStatus(safeProject, {
            status: 'Ready',
            stage: 'completed',
            currentStep: 12,
            progress: 100,
            duration: formatDurationMMSS(evt.result?.durationSeconds),
            lastExportUrl: job.exportUrl,
            lastError: null,
            editingPlan: job.editingPlan,
            storyboard: job.storyboard,
          });

          appendExportRecord({
            id: `exp_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`,
            userId: job.userId,
            projectId: safeProject,
            projectTitle: job.title,
            fileName: job.outputFileName,
            platform: job.platform,
            resolution: evt.result?.resolution || '1080x1920',
            sizeBytes: evt.result?.sizeBytes || 0,
            durationSeconds: evt.result?.durationSeconds || 0,
            exportUrl: job.exportUrl,
            exportedAt: new Date().toISOString(),
            status: 'Completed',
          }, job.outputPath);

          logger.info('job_completed', {
            jobId: job.jobId,
            projectId: safeProject,
            durationSeconds: evt.result?.durationSeconds || 0,
          });
        }
      } catch {
        // Ignore non-JSON log lines
      }
    }
  });

  child.stderr.on('data', (chunk) => {
    if (stderrBuffer.length < MAX_STDERR_BYTES) {
      stderrBuffer += chunk.toString('utf-8').slice(0, MAX_STDERR_BYTES - stderrBuffer.length);
    }
  });

  child.on('close', (code) => {
    clearTimeout(timeoutHandle);
    activeProcesses.delete(job.jobId);
    cleanupJobTempFiles(tempFiles);

    if (job.status === 'cancelled') {
      updateProjectStatus(safeProject, {
        status: 'Failed',
        stage: 'cancelled',
        lastError: 'Job was cancelled by user.',
      });
    } else if (code !== 0 && job.status !== 'completed') {
      const errorMsg = timedOut
        ? `Processing timed out after ${Math.round(envConfig.jobTimeoutMs / 1000)}s.`
        : stderrBuffer.trim() || `Python pipeline exited with code ${code}`;
      job.status = 'failed';
      job.stage = 'failed';
      job.completedAt = new Date().toISOString();
      job.error = errorMsg;
      logger.error('job_failed', {
        jobId: job.jobId,
        projectId: safeProject,
        exitCode: code,
        error: errorMsg.slice(-500),
      });
      updateProjectStatus(safeProject, {
        status: 'Failed',
        stage: 'failed',
        lastError: errorMsg,
      });
    }

    drainJobQueue();
  });

  child.on('error', (err) => {
    clearTimeout(timeoutHandle);
    activeProcesses.delete(job.jobId);
    cleanupJobTempFiles(tempFiles);
    job.status = 'failed';
    job.stage = 'failed';
    job.completedAt = new Date().toISOString();
    job.error = err.message;
    logger.error('job_spawn_error', {
      jobId: job.jobId,
      projectId: safeProject,
      error: err.message,
    });
    updateProjectStatus(safeProject, {
      status: 'Failed',
      stage: 'failed',
      lastError: err.message,
    });
    drainJobQueue();
  });
}

/**
 * Queues a Python AI video editing job with concurrency & resource limits.
 */
function spawnAiPipeline(payload) {
  const safeProject = sanitizeSegment(payload.projectId || `proj_${Date.now()}`);
  const userId = payload.userId || getProjectById(safeProject)?.userId || 'local_dev_user';

  // Enforce per-user and global queue limits
  const userActiveCount = Array.from(jobs.values()).filter(
    (j) => j.userId === userId && (j.status === 'queued' || j.status === 'processing')
  ).length;
  if (userActiveCount >= envConfig.maxActiveJobsPerUser) {
    const err = new Error(
      `You already have ${userActiveCount} active/queued jobs (limit: ${envConfig.maxActiveJobsPerUser}).`
    );
    err.statusCode = 429;
    throw err;
  }
  if (jobQueue.length >= envConfig.maxQueuedJobs) {
    const err = new Error('Processing queue is currently full. Please retry shortly.');
    err.statusCode = 503;
    throw err;
  }

  const jobId = `job_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const pipelineScript = path.join(STUDIO_ROOT, 'ai-processing', 'pipeline.py');

  const exportDir = path.join(STUDIO_ROOT, 'export', safeProject);
  fs.mkdirSync(exportDir, { recursive: true });

  const slug = String(payload.title || 'viral-reel')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const outputFileName = `${slug || 'viral-reel'}_${Date.now()}.mp4`;
  const outputPath = path.join(exportDir, outputFileName);

  const { rawVideos, styleReference, backgroundMusic, audioFiles, voiceover } =
    resolveProjectMediaPaths(safeProject, payload);

  const clampedDuration = Math.min(
    envConfig.maxReelDurationSec,
    Math.max(5, Number(payload.maxDuration || 45))
  );

  const job = {
    jobId,
    userId,
    projectId: safeProject,
    title: payload.title || 'Untitled Viral Reel',
    platform: payload.platform || 'Instagram Reels',
    aspectRatio: payload.aspectRatio || '9:16',
    editingStyle: payload.editingStyle || 'Hormozi Bold Captions',
    transition: payload.transition || 'fade',
    maxDuration: clampedDuration,
    status: 'queued',
    stage: 'queued',
    currentStep: 3,
    progress: 5,
    outputFileName,
    outputPath,
    exportUrl: `/api/exports/download/${safeProject}/${encodeURIComponent(outputFileName)}`,
    editingPlan: null,
    storyboard: [],
    result: null,
    error: null,
    createdAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
  };

  if (rawVideos.length === 0 || payload.simulateFailure) {
    const errMsg = payload.simulateFailure
      ? 'Simulated processing failure for retry verification.'
      : `No raw video files found for project "${safeProject}". Upload raw footage first.`;
    job.status = 'failed';
    job.stage = 'failed';
    job.error = errMsg;
    jobs.set(jobId, job);
    updateProjectStatus(safeProject, {
      userId: job.userId,
      title: job.title,
      platform: job.platform,
      status: 'Failed',
      aspectRatio: job.aspectRatio,
      editingStyle: job.editingStyle,
      lastJobId: jobId,
      lastJobPayload: { ...payload, projectId: safeProject, simulateFailure: false },
      lastError: errMsg,
      progress: 0,
      stage: 'failed',
    });
    const err = new Error(errMsg);
    err.statusCode = 400;
    err.job = job;
    throw err;
  }

  if (rawVideos.length > envConfig.maxRawVideosPerJob) {
    const err = new Error(
      `Too many raw video clips (${rawVideos.length}). Maximum allowed per job is ${envConfig.maxRawVideosPerJob}.`
    );
    err.statusCode = 400;
    throw err;
  }

  jobs.set(jobId, job);
  updateProjectStatus(safeProject, {
    userId: job.userId,
    title: job.title,
    platform: job.platform,
    status: 'Queued',
    aspectRatio: job.aspectRatio,
    editingStyle: job.editingStyle,
    lastJobId: jobId,
    lastJobPayload: { ...payload, projectId: safeProject },
    lastError: null,
    progress: 5,
    currentStep: 3,
    stage: 'queued',
  });

  const args = [
    pipelineScript,
    '--raw',
    ...rawVideos,
    '--output',
    outputPath,
    '--transition',
    job.transition,
    '--aspect-ratio',
    job.aspectRatio,
    '--editing-style',
    job.editingStyle,
    '--max-duration',
    String(job.maxDuration),
    '--json-progress',
  ];

  const tempFiles = [];
  if (styleReference) args.push('--style-ref', styleReference);
  if (payload.backgroundMusicFile && payload.backgroundMusicFile !== 'none' && backgroundMusic) {
    args.push('--music', backgroundMusic);
  } else if (payload.backgroundMusicFile !== 'none' && audioFiles && audioFiles.length > 0) {
    args.push('--music-candidates', ...audioFiles);
  }
  if (voiceover) args.push('--voiceover', voiceover);
  if (payload.scriptText) args.push('--script', String(payload.scriptText));
  if (payload.voiceId) args.push('--voice-id', String(payload.voiceId));
  if (payload.platform) args.push('--platform', String(payload.platform));
  if (payload.enableSubtitles) args.push('--enable-subtitles');
  if (Array.isArray(payload.subtitleSegments) && payload.subtitleSegments.length > 0) {
    const subsPath = path.join(getMetadataDir(), `${jobId}.subtitles.json`);
    fs.writeFileSync(subsPath, JSON.stringify(payload.subtitleSegments, null, 2), 'utf-8');
    tempFiles.push(subsPath);
    args.push('--subtitles-json', subsPath);
  }
  if (payload.subtitleStyle) {
    const s = payload.subtitleStyle;
    if (s.font) args.push('--sub-font', String(s.font));
    if (s.size) args.push('--sub-size', String(s.size));
    if (s.color) args.push('--sub-color', String(s.color));
    if (s.highlightColor) args.push('--sub-highlight', String(s.highlightColor));
    if (s.animated !== false) args.push('--sub-animated');
  }
  if (
    payload.editingRules ||
    payload.customScenes ||
    payload.hookConfig ||
    payload.subtitleStyle?.animationStyle ||
    payload.subtitleStyle?.position
  ) {
    const cfgPath = path.join(getMetadataDir(), `${jobId}.config.json`);
    fs.writeFileSync(
      cfgPath,
      JSON.stringify(
        {
          editingRules: payload.editingRules || undefined,
          customScenes: payload.customScenes || undefined,
          hookConfig: payload.hookConfig || undefined,
          subtitleStyle: payload.subtitleStyle || undefined,
          textOverlays: payload.textOverlays || undefined,
        },
        null,
        2
      ),
      'utf-8'
    );
    tempFiles.push(cfgPath);
    args.push('--config-json', cfgPath);
  }

  jobQueue.push({ job, args, tempFiles });
  logger.info('job_queued', {
    jobId,
    projectId: safeProject,
    userId,
    queueDepth: jobQueue.length,
    activeWorkers: activeProcesses.size,
  });
  drainJobQueue();

  return job;
}

function retryFailedProjectJob(projectId) {
  const project = getProjectById(projectId);
  if (!project) {
    const err = new Error(`Project "${projectId}" not found.`);
    err.statusCode = 404;
    throw err;
  }

  const basePayload = project.lastJobPayload || {
    projectId: project.id,
    title: project.title,
    platform: project.platform,
    aspectRatio: project.aspectRatio,
    editingStyle: project.editingStyle,
    transition: project.transition,
    maxDuration: project.maxDuration,
    enableSubtitles: true,
  };

  return spawnAiPipeline({
    ...basePayload,
    projectId: project.id,
    userId: project.userId,
    simulateFailure: false,
  });
}

function getJobStatus(jobId) {
  return jobs.get(jobId) || null;
}

function listJobsForUser(userId) {
  return Array.from(jobs.values())
    .filter((j) => !userId || j.userId === userId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

function getQueueMetrics() {
  const counts = { queued: 0, processing: 0, completed: 0, failed: 0, cancelled: 0 };
  for (const job of jobs.values()) {
    counts[job.status] = (counts[job.status] || 0) + 1;
  }
  const mem = process.memoryUsage();
  return {
    activeWorkers: activeProcesses.size,
    maxConcurrentJobs: envConfig.maxConcurrentJobs,
    queueDepth: jobQueue.length,
    maxQueuedJobs: envConfig.maxQueuedJobs,
    totalTrackedJobs: jobs.size,
    counts,
    memoryMb: {
      rss: Math.round(mem.rss / (1024 * 1024)),
      heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
    },
    uptimeSeconds: Math.round(process.uptime()),
  };
}

function cancelJob(jobId, userId) {
  const job = jobs.get(jobId);
  if (!job) {
    const err = new Error('Job not found');
    err.statusCode = 404;
    throw err;
  }
  if (userId && job.userId && job.userId !== userId) {
    const err = new Error('Forbidden: You cannot cancel another user\'s job.');
    err.statusCode = 403;
    throw err;
  }
  if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
    return job;
  }
  job.status = 'cancelled';
  job.stage = 'cancelled';
  job.completedAt = new Date().toISOString();
  const proc = activeProcesses.get(jobId);
  if (proc) {
    try {
      proc.kill('SIGTERM');
    } catch {
      // Ignore
    }
  }
  logger.info('job_cancelled', { jobId, userId });
  return job;
}

module.exports = {
  spawnAiPipeline,
  retryFailedProjectJob,
  getJobStatus,
  listJobsForUser,
  getQueueMetrics,
  cancelJob,
  readExportsHistory,
  deleteExportRecord,
  resolveProjectMediaPaths,
};
