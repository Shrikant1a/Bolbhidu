const express = require('express');
const cors = require('cors');
const multer = require('multer');

const { envConfig, validateProductionEnv } = require('./config/env');
const { logger, requestLogger } = require('./services/logger.service');
const { startScheduledCleanup } = require('./services/cleanup.service');
const { apiLimiter } = require('./middleware/rateLimit.middleware');

const healthRoutes = require('./routes/health.routes');
const projectRoutes = require('./routes/projects.routes');
const uploadRoutes = require('./routes/uploads.routes');
const exportRoutes = require('./routes/exports.routes');
const aiRoutes = require('./routes/ai.routes');
const jobsRoutes = require('./routes/jobs.routes');

validateProductionEnv();

const app = express();
const PORT = envConfig.port;

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security response headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || !envConfig.isProduction) {
        return callback(null, true);
      }
      if (envConfig.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error('Not allowed by CORS policy');
      err.statusCode = 403;
      return callback(err);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(requestLogger);
app.use('/api', apiLimiter);

app.use('/api/health', healthRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/exports', exportRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/jobs', jobsRoutes);

// Centralized error handler for Multer, validation & runtime errors
app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'File exceeds the maximum allowed size limit.',
      });
    }
    return res.status(400).json({ error: err.message });
  }

  const statusCode = err.statusCode || 500;
  logger.error('api_error', {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl || req.url,
    statusCode,
    error: err.message,
    stack: statusCode >= 500 ? err.stack : undefined,
  });

  const clientMessage =
    envConfig.isProduction && statusCode >= 500
      ? 'Internal server error'
      : err.message || 'Internal server error';

  return res.status(statusCode).json({ error: clientMessage });
});

startScheduledCleanup();

app.listen(PORT, () => {
  logger.info('server_started', {
    port: PORT,
    nodeEnv: envConfig.nodeEnv,
    maxConcurrentJobs: envConfig.maxConcurrentJobs,
  });
  console.log(`Viral Reel Studio Backend running on http://localhost:${PORT}`);
});
