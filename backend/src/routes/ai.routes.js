const express = require('express');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const {
  STUDIO_ROOT,
  getMetadataDir,
  getProjectCategoryDir,
  sanitizeSegment,
} = require('../config/uploadConfig');
const { envConfig } = require('../config/env');
const { addUploadRecord } = require('../services/uploadMetadata.service');
const { resolveProjectMediaPaths } = require('../services/aiWorker.service');
const { requireAuth } = require('../middleware/auth.middleware');
const { aiProcessingLimiter } = require('../middleware/rateLimit.middleware');
const { assertProjectOwnership, getProjectById } = require('../services/projectDb.service');

const router = express.Router();
const AI_DIR = path.join(STUDIO_ROOT, 'ai-processing');
const PYTHON_BIN = envConfig.pythonBin || 'python';

router.use(requireAuth);
router.use(aiProcessingLimiter);

function runPythonScript(scriptName, args) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(AI_DIR, scriptName);
    execFile(
      PYTHON_BIN,
      [scriptPath, ...args],
      {
        cwd: AI_DIR,
        maxBuffer: 10 * 1024 * 1024,
        timeout: envConfig.aiTaskTimeoutMs,
      },
      (err, stdout, stderr) => {
        if (err) {
          return reject(new Error(stderr?.trim() || err.message));
        }
        try {
          const lines = stdout.trim().split(/\r?\n/);
          const lastLine = lines[lines.length - 1] || '{}';
          return resolve(JSON.parse(lastLine));
        } catch (parseErr) {
          return reject(new Error(`Failed to parse Python output: ${parseErr.message}`));
        }
      }
    );
  });
}

// 1. List available XTTS voices
router.get('/voices', async (_req, res, next) => {
  try {
    const voices = await new Promise((resolve, reject) => {
      execFile(
        PYTHON_BIN,
        ['-c', 'import json, voice_xtts; print(json.dumps(voice_xtts.list_available_voices()))'],
        { cwd: AI_DIR },
        (err, stdout, stderr) => {
          if (err) return reject(new Error(stderr?.trim() || err.message));
          try {
            return resolve(JSON.parse(stdout.trim()));
          } catch (e) {
            return reject(e);
          }
        }
      );
    });
    return res.json({ voices });
  } catch (err) {
    return next(err);
  }
});

// 2. Generate AI voiceover with XTTS and save into project audio folder
router.post('/voice/generate', async (req, res, next) => {
  try {
    const {
      projectId = 'proj_01',
      text = '',
      voiceId = 'xtts_aria_energetic',
      format = 'wav',
    } = req.body || {};

    if (!String(text).trim()) {
      return res.status(400).json({ error: 'Text is required to generate AI voice.' });
    }

    const safeProject = sanitizeSegment(projectId, 'proj_01');
    if (getProjectById(safeProject)) {
      assertProjectOwnership(safeProject, req.user.id);
    }
    const audioDir = getProjectCategoryDir(safeProject, 'audio');
    const ext = format === 'mp3' ? 'mp3' : 'wav';
    const fileName = `ai_voice_${Date.now()}.${ext}`;
    const outputPath = path.join(audioDir, fileName);

    const result = await runPythonScript('voice_xtts.py', [
      '--text',
      String(text).trim(),
      '--output',
      outputPath,
      '--voice',
      String(voiceId),
    ]);

    if (!fs.existsSync(outputPath)) {
      return res.status(500).json({ error: 'Voice generation did not produce an audio file.' });
    }

    const stat = fs.statSync(outputPath);
    const record = addUploadRecord(safeProject, {
      id: `audio_ai_${Date.now()}`,
      projectId: safeProject,
      category: 'audio',
      name: `AI Voice (${result.voiceName || voiceId}).${ext}`,
      fileName,
      sizeBytes: stat.size,
      mimeType: ext === 'mp3' ? 'audio/mpeg' : 'audio/wav',
      format: ext.toUpperCase(),
      durationSeconds: null,
      thumbnailDataUrl: null,
      uploadedAt: new Date().toISOString(),
      url: `/api/uploads/file/${safeProject}/audio/${encodeURIComponent(fileName)}`,
    });

    return res.status(201).json({
      message: 'AI voice generated and saved',
      engine: result.engine,
      asset: record,
    });
  } catch (err) {
    return next(err);
  }
});

// 3. Generate timestamped subtitles with Whisper
router.post('/subtitles/generate', async (req, res, next) => {
  try {
    const {
      projectId = 'proj_01',
      fileName = '',
      category = 'audio',
      fallbackScript = '',
    } = req.body || {};

    const safeProject = sanitizeSegment(projectId, 'proj_01');
    if (getProjectById(safeProject)) {
      assertProjectOwnership(safeProject, req.user.id);
    }
    const targetDir = getProjectCategoryDir(safeProject, category);
    if (!targetDir || !fileName) {
      return res.status(400).json({ error: 'Valid projectId, category, and fileName are required.' });
    }

    const mediaPath = path.join(targetDir, path.basename(fileName));
    if (!fs.existsSync(mediaPath)) {
      return res.status(404).json({ error: 'Source media file not found for transcription.' });
    }

    const transcript = await runPythonScript('transcribe_whisper.py', [
      '--audio',
      mediaPath,
      '--script',
      String(fallbackScript || ''),
    ]);

    return res.json({
      message: 'Subtitles generated successfully',
      engine: transcript.engine,
      duration: transcript.duration,
      segments: transcript.segments || [],
    });
  } catch (err) {
    return next(err);
  }
});

// 4. List all AI editing presets and configurable editing rules
router.get('/presets', async (_req, res, next) => {
  try {
    const presets = await new Promise((resolve, reject) => {
      execFile(
        PYTHON_BIN,
        ['-c', 'import json, editing_presets; print(json.dumps(editing_presets.list_presets()))'],
        { cwd: AI_DIR },
        (err, stdout, stderr) => {
          if (err) return reject(new Error(stderr?.trim() || err.message));
          try {
            return resolve(JSON.parse(stdout.trim()));
          } catch (e) {
            return reject(e);
          }
        }
      );
    });
    return res.json({ presets });
  } catch (err) {
    return next(err);
  }
});

// 5. Run AI analysis & preview (scenes, highlights, silence, music match, titles, 3s hook)
router.post('/analyze', async (req, res, next) => {
  try {
    const {
      projectId = 'proj_01',
      editingStyle = 'Viral Instagram',
      platform = 'Instagram Reels',
      aspectRatio = '9:16',
      maxDuration = 45,
      scriptText = '',
      editingRules = null,
    } = req.body || {};

    const safeProject = sanitizeSegment(projectId, 'proj_01');
    if (getProjectById(safeProject)) {
      assertProjectOwnership(safeProject, req.user.id);
    }
    const media = resolveProjectMediaPaths(safeProject, req.body || {});
    if (!media.rawVideos || media.rawVideos.length === 0) {
      return res.status(400).json({
        error: `No raw video files found for project "${safeProject}". Upload raw footage first.`,
      });
    }

    const args = [
      '--analyze-only',
      '--raw',
      ...media.rawVideos,
      '--editing-style',
      String(editingStyle),
      '--platform',
      String(platform),
      '--aspect-ratio',
      String(aspectRatio),
      '--max-duration',
      String(maxDuration),
    ];

    if (media.styleReference) args.push('--style-ref', media.styleReference);
    if (media.audioFiles && media.audioFiles.length > 0) {
      args.push('--music-candidates', ...media.audioFiles);
    }
    if (media.voiceover) args.push('--voiceover', media.voiceover);
    if (String(scriptText).trim()) args.push('--script', String(scriptText).trim());

    let tempConfigPath = null;
    if (editingRules && typeof editingRules === 'object') {
      tempConfigPath = path.join(getMetadataDir(), `analyze_${Date.now()}.config.json`);
      fs.writeFileSync(tempConfigPath, JSON.stringify({ editingRules }, null, 2), 'utf-8');
      args.push('--config-json', tempConfigPath);
    }

    try {
      const analysis = await runPythonScript('pipeline.py', args);
      return res.json({ message: 'AI analysis complete', analysis });
    } finally {
      if (tempConfigPath && fs.existsSync(tempConfigPath)) {
        fs.unlinkSync(tempConfigPath);
      }
    }
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
