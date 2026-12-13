const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const {
  cancelJob,
  getJobStatus,
  getQueueMetrics,
  listJobsForUser,
} = require('../services/aiWorker.service');

const router = express.Router();

router.use(requireAuth);

// List jobs for the authenticated user
router.get('/', (req, res) => {
  const jobs = listJobsForUser(req.user.id);
  return res.json({ jobs, metrics: getQueueMetrics() });
});

// Queue & worker health metrics
router.get('/metrics', (_req, res) => {
  return res.json({ metrics: getQueueMetrics() });
});

// Get single job status (owner only)
router.get('/:jobId', (req, res) => {
  const job = getJobStatus(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  if (job.userId && job.userId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: You do not have access to this job.' });
  }
  return res.json({ job });
});

// Cancel a queued or running job (owner only)
router.post('/:jobId/cancel', (req, res, next) => {
  try {
    const job = cancelJob(req.params.jobId, req.user.id);
    return res.json({ message: 'Job cancelled', job });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
