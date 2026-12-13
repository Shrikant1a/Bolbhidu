const express = require('express');
const fs = require('fs');
const path = require('path');
const { STUDIO_ROOT, resolveSafeFilePath, sanitizeSegment } = require('../config/uploadConfig');
const { requireAuth } = require('../middleware/auth.middleware');
const { assertProjectOwnership, getProjectById } = require('../services/projectDb.service');
const {
  deleteExportRecord,
  readExportsHistory,
} = require('../services/aiWorker.service');

const router = express.Router();

router.use(requireAuth);

router.get('/', (req, res) => {
  const exports = readExportsHistory(req.user.id);
  res.json({ exports });
});

router.get('/download/:projectId/:filename', (req, res, next) => {
  try {
    const safeProject = sanitizeSegment(req.params.projectId, 'proj_01');
    if (getProjectById(safeProject)) {
      assertProjectOwnership(safeProject, req.user.id);
    }
    const exportDir = path.join(STUDIO_ROOT, 'export', safeProject);
    const { fullPath } = resolveSafeFilePath(exportDir, req.params.filename);

  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Exported MP4 not found' });
  }

  const stat = fs.statSync(fullPath);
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
      'Content-Type': 'video/mp4',
    });
    return fs.createReadStream(fullPath, { start, end }).pipe(res);
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
  });
  return fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:exportId', (req, res, next) => {
  try {
    const removed = deleteExportRecord(req.params.exportId, req.user.id);
    if (!removed) {
      return res.status(404).json({ error: 'Export record not found' });
    }
    return res.json({ message: 'Export deleted' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
