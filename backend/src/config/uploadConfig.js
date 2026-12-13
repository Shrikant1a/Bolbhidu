const path = require('path');
const fs = require('fs');
const { envConfig } = require('./env');

const STUDIO_ROOT = path.resolve(__dirname, '../../../');

const UPLOAD_CATEGORIES = {
  'raw-footage': {
    label: 'Raw Footage',
    baseDir: path.join(STUDIO_ROOT, 'raw-footage'),
    subDir: '',
    allowedExtensions: ['.mp4', '.mov', '.webm'],
    allowedMimeTypes: ['video/mp4', 'video/quicktime', 'video/webm'],
    maxSizeBytes: envConfig.maxVideoUploadMb * 1024 * 1024,
  },
  'style-reference-video': {
    label: 'Style Reference Video',
    baseDir: path.join(STUDIO_ROOT, 'style-reference'),
    subDir: 'videos',
    allowedExtensions: ['.mp4', '.mov', '.webm'],
    allowedMimeTypes: ['video/mp4', 'video/quicktime', 'video/webm'],
    maxSizeBytes: envConfig.maxRefVideoUploadMb * 1024 * 1024,
  },
  'style-reference-image': {
    label: 'Style Reference Image',
    baseDir: path.join(STUDIO_ROOT, 'style-reference'),
    subDir: 'images',
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    maxSizeBytes: envConfig.maxImageUploadMb * 1024 * 1024,
  },
  audio: {
    label: 'Audio Track',
    baseDir: path.join(STUDIO_ROOT, 'raw-footage'),
    subDir: 'audio',
    allowedExtensions: ['.mp3', '.wav'],
    allowedMimeTypes: [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/wave',
      'audio/vnd.wave',
    ],
    maxSizeBytes: envConfig.maxAudioUploadMb * 1024 * 1024,
  },
};

function sanitizeSegment(value, fallback = 'default') {
  const cleaned = String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned || fallback;
}

function getCategoryConfig(category) {
  return UPLOAD_CATEGORIES[category] || null;
}

function getProjectCategoryDir(projectId, category) {
  const config = getCategoryConfig(category);
  if (!config) return null;
  const safeProject = sanitizeSegment(projectId, 'default-project');
  const targetDir = config.subDir
    ? path.join(config.baseDir, safeProject, config.subDir)
    : path.join(config.baseDir, safeProject);
  fs.mkdirSync(targetDir, { recursive: true });
  return targetDir;
}

function resolveSafeFilePath(baseDir, filename) {
  const safeName = path.basename(String(filename || ''));
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, safeName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    const err = new Error('Invalid file path.');
    err.statusCode = 400;
    throw err;
  }
  return { safeName, fullPath: resolvedTarget };
}

function getMetadataDir() {
  const dir = path.join(STUDIO_ROOT, 'backend', 'data');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = {
  STUDIO_ROOT,
  UPLOAD_CATEGORIES,
  sanitizeSegment,
  getCategoryConfig,
  getProjectCategoryDir,
  resolveSafeFilePath,
  getMetadataDir,
};
