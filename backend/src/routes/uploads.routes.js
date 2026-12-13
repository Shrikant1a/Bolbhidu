const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const {
  getCategoryConfig,
  getProjectCategoryDir,
  resolveSafeFilePath,
  sanitizeSegment,
} = require('../config/uploadConfig');
const { envConfig } = require('../config/env');
const {
  addUploadRecord,
  readProjectUploads,
  removeUploadRecord,
} = require('../services/uploadMetadata.service');
const { requireAuth } = require('../middleware/auth.middleware');
const { uploadLimiter } = require('../middleware/rateLimit.middleware');
const { assertProjectOwnership, getProjectById } = require('../services/projectDb.service');
const { supabase } = require('../config/supabase');
const { validateFileMagicBytes } = require('../utils/fileSignature');

function verifyProjectAccess(projectId, userId) {
  const safeProject = sanitizeSegment(projectId, 'proj_01');
  const existing = getProjectById(safeProject);
  if (existing) {
    assertProjectOwnership(safeProject, userId);
  } else if (envConfig.isProduction) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }
  return safeProject;
}

const router = express.Router();

router.use(requireAuth);

const MIME_BY_EXT = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const { projectId, category } = req.params;
    const targetDir = getProjectCategoryDir(projectId, category);
    if (!targetDir) {
      return cb(new Error(`Invalid upload category: ${category}`));
    }
    return cb(null, targetDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const baseName = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60);
    const uniqueName = `${Date.now()}_${baseName || 'asset'}${ext}`;
    cb(null, uniqueName);
  },
});

function createUploader(category) {
  const config = getCategoryConfig(category);
  if (!config) return null;

  return multer({
    storage,
    limits: { fileSize: config.maxSizeBytes },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const mime = (file.mimetype || '').toLowerCase();
      const validExt = config.allowedExtensions.includes(ext);
      const validMime =
        config.allowedMimeTypes.includes(mime) ||
        mime === 'application/octet-stream';

      if (!validExt || !validMime) {
        const err = new Error(
          `Invalid file type for ${config.label}. Allowed: ${config.allowedExtensions.join(', ')}`
        );
        err.statusCode = 400;
        return cb(err);
      }
      return cb(null, true);
    },
  });
}

// List uploaded files for a project (owner only)
router.get('/', (req, res, next) => {
  try {
    const projectId = verifyProjectAccess(req.query.projectId || 'proj_01', req.user.id);
    const uploads = readProjectUploads(projectId);
    return res.json({ projectId, uploads });
  } catch (err) {
    return next(err);
  }
});

// Upload a file organized by projectId and category (owner only)
router.post('/:projectId/:category', uploadLimiter, (req, res, next) => {
  const { projectId, category } = req.params;
  let safeProject;
  try {
    safeProject = verifyProjectAccess(projectId, req.user.id);
  } catch (err) {
    return next(err);
  }
  const config = getCategoryConfig(category);
  if (!config) {
    return res.status(400).json({ error: `Unsupported upload category: ${category}` });
  }

  // Enforce per-project file count and storage quotas
  const existingUploads = readProjectUploads(safeProject);
  if (existingUploads.length >= envConfig.maxFilesPerProject) {
    return res.status(413).json({
      error: `Project file limit reached (max ${envConfig.maxFilesPerProject} files).`,
    });
  }
  const usedBytes = existingUploads.reduce((sum, u) => sum + (Number(u.sizeBytes) || 0), 0);
  const maxProjectBytes = envConfig.maxProjectStorageMb * 1024 * 1024;
  if (usedBytes >= maxProjectBytes) {
    return res.status(413).json({
      error: `Project storage quota exceeded (max ${envConfig.maxProjectStorageMb} MB).`,
    });
  }

  const uploader = createUploader(category).single('file');
  uploader(req, res, (err) => {
    if (err) return next(err);
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided in form field "file".' });
    }

    // Verify file magic bytes match extension (prevents spoofed executables/scripts)
    if (!validateFileMagicBytes(req.file.path, req.file.originalname)) {
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({
        error: `File content does not match allowed ${config.label} format.`,
      });
    }

    if (usedBytes + req.file.size > maxProjectBytes) {
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(413).json({
        error: `Upload would exceed project storage quota (${envConfig.maxProjectStorageMb} MB).`,
      });
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    const durationSeconds = req.body.durationSeconds
      ? Number(req.body.durationSeconds)
      : null;
    const thumbnailDataUrl =
      typeof req.body.thumbnailDataUrl === 'string' &&
      req.body.thumbnailDataUrl.startsWith('data:image/')
        ? req.body.thumbnailDataUrl
        : null;

    const record = {
      id: `${category}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: req.user.id,
      projectId: safeProject,
      category,
      name: req.file.originalname,
      fileName: req.file.filename,
      sizeBytes: req.file.size,
      mimeType: req.file.mimetype || MIME_BY_EXT[ext] || 'application/octet-stream',
      format: ext.replace('.', '').toUpperCase(),
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
      thumbnailDataUrl,
      uploadedAt: new Date().toISOString(),
      url: `/api/uploads/file/${safeProject}/${category}/${encodeURIComponent(req.file.filename)}`,
    };

    addUploadRecord(safeProject, record);

    if (supabase && req.user?.id && !req.user.isLocalFallback) {
      const storageKey = `${req.user.id}/${safeProject}/${category}/${req.file.filename}`;
      void (async () => {
        try {
          const buf = fs.readFileSync(req.file.path);
          await supabase.storage.from('project-media').upload(storageKey, buf, {
            contentType: record.mimeType,
            upsert: true,
          });
          await supabase.from('project_assets').upsert(
            {
              id: record.id,
              project_id: safeProject,
              user_id: req.user.id,
              category,
              name: record.name,
              file_name: record.fileName,
              storage_path: storageKey,
              size_bytes: record.sizeBytes,
              mime_type: record.mimeType,
              format: record.format,
              duration_seconds: record.durationSeconds,
              thumbnail_data_url: record.thumbnailDataUrl,
              url: record.url,
              uploaded_at: record.uploadedAt,
            },
            { onConflict: 'id' }
          );
        } catch {
          // Keep local upload authoritative if Supabase bucket/table not provisioned
        }
      })();
    }

    return res.status(201).json({ message: 'File uploaded successfully', asset: record });
  });
});

// Stream/serve an uploaded file with HTTP Range support (owner only)
router.get('/file/:projectId/:category/:filename', (req, res, next) => {
  const { projectId, category, filename } = req.params;
  try {
    verifyProjectAccess(projectId, req.user.id);
  } catch (err) {
    return next(err);
  }
  const targetDir = getProjectCategoryDir(projectId, category);
  if (!targetDir) {
    return res.status(400).json({ error: 'Invalid upload category' });
  }

  const { safeName: safeFilename, fullPath } = resolveSafeFilePath(targetDir, filename);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  const stat = fs.statSync(fullPath);
  const ext = path.extname(safeFilename).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    if (Number.isNaN(start) || start >= stat.size || end >= stat.size) {
      res.status(416).set('Content-Range', `bytes */${stat.size}`);
      return res.end();
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    return fs.createReadStream(fullPath, { start, end }).pipe(res);
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
  });
  return fs.createReadStream(fullPath).pipe(res);
});

// Delete an uploaded file and its metadata entry (owner only)
router.delete('/:projectId/:category/:filename', (req, res, next) => {
  const { projectId, category, filename } = req.params;
  let safeProject;
  try {
    safeProject = verifyProjectAccess(projectId, req.user.id);
  } catch (err) {
    return next(err);
  }
  const targetDir = getProjectCategoryDir(safeProject, category);
  if (!targetDir) {
    return res.status(400).json({ error: 'Invalid upload category' });
  }

  const { safeName: safeFilename, fullPath } = resolveSafeFilePath(targetDir, filename);

  const fileExisted = fs.existsSync(fullPath);
  if (fileExisted) {
    fs.unlinkSync(fullPath);
  }
  const metaRemoved = removeUploadRecord(safeProject, category, safeFilename);

  if (!fileExisted && !metaRemoved) {
    return res.status(404).json({ error: 'Uploaded file not found' });
  }

  return res.json({
    message: 'File deleted successfully',
    projectId: safeProject,
    category,
    fileName: safeFilename,
  });
});

module.exports = router;
