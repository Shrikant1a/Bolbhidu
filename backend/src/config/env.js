const dotenv = require('dotenv');

dotenv.config();

function toPositiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';

const envConfig = {
  nodeEnv: NODE_ENV,
  isProduction: IS_PRODUCTION,
  port: toPositiveInt(process.env.PORT, 4000),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  pythonBin: (process.env.PYTHON_BIN || 'python').trim(),

  // Upload & storage resource limits
  maxVideoUploadMb: toPositiveInt(process.env.MAX_VIDEO_UPLOAD_MB, 500),
  maxRefVideoUploadMb: toPositiveInt(process.env.MAX_REF_VIDEO_UPLOAD_MB, 250),
  maxImageUploadMb: toPositiveInt(process.env.MAX_IMAGE_UPLOAD_MB, 25),
  maxAudioUploadMb: toPositiveInt(process.env.MAX_AUDIO_UPLOAD_MB, 100),
  maxProjectStorageMb: toPositiveInt(process.env.MAX_PROJECT_STORAGE_MB, 2048),
  maxFilesPerProject: toPositiveInt(process.env.MAX_FILES_PER_PROJECT, 50),

  // Background queue & processing limits
  maxConcurrentJobs: toPositiveInt(process.env.MAX_CONCURRENT_JOBS, 2),
  maxQueuedJobs: toPositiveInt(process.env.MAX_QUEUED_JOBS, 20),
  maxActiveJobsPerUser: toPositiveInt(process.env.MAX_ACTIVE_JOBS_PER_USER, 2),
  jobTimeoutMs: toPositiveInt(process.env.JOB_TIMEOUT_MS, 10 * 60 * 1000),
  aiTaskTimeoutMs: toPositiveInt(process.env.AI_TASK_TIMEOUT_MS, 3 * 60 * 1000),
  maxRawVideosPerJob: toPositiveInt(process.env.MAX_RAW_VIDEOS_PER_JOB, 10),
  maxReelDurationSec: toPositiveInt(process.env.MAX_REEL_DURATION_SEC, 180),

  // Rate limits (requests per window)
  rateLimitWindowMs: toPositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60 * 1000),
  rateLimitApiMax: toPositiveInt(process.env.RATE_LIMIT_API_MAX, 120),
  rateLimitUploadMax: toPositiveInt(process.env.RATE_LIMIT_UPLOAD_MAX, 25),
  rateLimitAiMax: toPositiveInt(process.env.RATE_LIMIT_AI_MAX, 15),

  // Cleanup & backup retention
  tempFileTtlHours: toPositiveInt(process.env.TEMP_FILE_TTL_HOURS, 6),
  cleanupIntervalMs: toPositiveInt(process.env.CLEANUP_INTERVAL_MS, 60 * 60 * 1000),
  logRetentionDays: toPositiveInt(process.env.LOG_RETENTION_DAYS, 14),
  backupRetentionCount: toPositiveInt(process.env.BACKUP_RETENTION_COUNT, 14),
};

function validateProductionEnv() {
  const missing = [];
  if (envConfig.isProduction) {
    if (!envConfig.supabaseUrl) missing.push('SUPABASE_URL');
    if (!envConfig.supabaseServiceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missing.join(', ')}`
    );
  }
}

module.exports = {
  envConfig,
  validateProductionEnv,
};
