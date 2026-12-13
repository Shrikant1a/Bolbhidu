const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth.middleware');
const { aiProcessingLimiter } = require('../middleware/rateLimit.middleware');
const {
  assertProjectOwnership,
  createProject,
  deleteProject,
  getProjectById,
  getProjectForUser,
  readAllProjects,
  renameProject,
  updateProjectEditorState,
} = require('../services/projectDb.service');
const {
  getJobStatus,
  retryFailedProjectJob,
  spawnAiPipeline,
} = require('../services/aiWorker.service');

router.use(requireAuth);

// List all persisted projects belonging to the authenticated user
router.get('/', (req, res) => {
  const projects = readAllProjects(req.user.id);
  res.json({ projects });
});

// Create a new private project for the authenticated user
router.post('/create', (req, res) => {
  const project = createProject(req.body || {}, req.user.id);
  return res.status(201).json({ message: 'Project created', project });
});

// Queue an AI Reel render job for a project owned by the user
router.post('/', aiProcessingLimiter, (req, res, next) => {
  try {
    const projectId = req.body?.projectId;
    if (projectId && getProjectById(projectId)) {
      assertProjectOwnership(projectId, req.user.id);
    }
    const job = spawnAiPipeline({ ...(req.body || {}), userId: req.user.id });
    return res.status(202).json({ message: 'AI video editing job queued', job });
  } catch (err) {
    return next(err);
  }
});

// Retry a failed job for a project owned by the user
router.post('/:projectId/retry', aiProcessingLimiter, (req, res, next) => {
  try {
    assertProjectOwnership(req.params.projectId, req.user.id);
    const job = retryFailedProjectJob(req.params.projectId);
    return res.status(202).json({ message: 'Failed job retried', job });
  } catch (err) {
    return next(err);
  }
});

// Poll live job status (only owner can view)
router.get('/jobs/:jobId', (req, res) => {
  const job = getJobStatus(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  if (job.userId && job.userId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: You do not have access to this job.' });
  }
  return res.json({ job });
});

// Get a single persisted project by ID (owner only)
router.get('/:projectId', (req, res, next) => {
  try {
    const project = getProjectForUser(req.params.projectId, req.user.id);
    return res.json({ project });
  } catch (err) {
    return next(err);
  }
});

// Rename a project (owner only)
router.patch('/:projectId', (req, res, next) => {
  try {
    const project = renameProject(
      req.params.projectId,
      req.user.id,
      req.body?.title
    );
    return res.json({ message: 'Project renamed', project });
  } catch (err) {
    return next(err);
  }
});

// Auto-save timeline editor state for a project (owner only)
router.put('/:projectId/editor', (req, res, next) => {
  try {
    const editorState = req.body?.editorState ?? req.body;
    if (!editorState || typeof editorState !== 'object') {
      return res.status(400).json({ error: 'Valid editorState payload is required.' });
    }
    const project = updateProjectEditorState(
      req.params.projectId,
      editorState,
      req.user.id
    );
    return res.json({
      message: 'Editor changes saved',
      project,
      editorState: project.editorState,
    });
  } catch (err) {
    return next(err);
  }
});

// Delete a project from database (owner only)
router.delete('/:projectId', (req, res, next) => {
  try {
    const deleted = deleteProject(req.params.projectId, req.user.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Project not found' });
    }
    return res.json({ message: 'Project deleted', projectId: req.params.projectId });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
