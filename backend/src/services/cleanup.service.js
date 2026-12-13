const fs = require('fs');
const os = require('os');
const path = require('path');
const { getMetadataDir } = require('../config/uploadConfig');
const { envConfig } = require('../config/env');
const { LOG_DIR, logger } = require('./logger.service');

function cleanupStaleFilesInDir(dirPath, matcher, maxAgeMs) {
  if (!fs.existsSync(dirPath)) return 0;
  const now = Date.now();
  let removed = 0;

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (!matcher(entry.name)) continue;
    const fullPath = path.join(dirPath, entry.name);
    try {
      const stat = fs.statSync(fullPath);
      if (now - stat.mtimeMs > maxAgeMs) {
        if (entry.isDirectory()) {
          fs.rmSync(fullPath, { recursive: true, force: true });
        } else {
          fs.unlinkSync(fullPath);
        }
        removed += 1;
      }
    } catch {
      // Ignore files locked by active processes
    }
  }
  return removed;
}

function runCleanupCycle() {
  const tempTtlMs = envConfig.tempFileTtlHours * 60 * 60 * 1000;
  const logTtlMs = envConfig.logRetentionDays * 24 * 60 * 60 * 1000;

  const metaRemoved = cleanupStaleFilesInDir(
    getMetadataDir(),
    (name) => /\.(subtitles|config)\.json$/.test(name),
    tempTtlMs
  );

  const osTmpRemoved = cleanupStaleFilesInDir(
    os.tmpdir(),
    (name) => /^vrs_(render|e2e|api_e2e|diag)_/.test(name),
    tempTtlMs
  );

  const logsRemoved = cleanupStaleFilesInDir(
    LOG_DIR,
    (name) => /\.(log)$/.test(name),
    logTtlMs
  );

  if (metaRemoved > 0 || osTmpRemoved > 0 || logsRemoved > 0) {
    logger.info('cleanup_completed', {
      metaRemoved,
      osTmpRemoved,
      logsRemoved,
    });
  }

  return { metaRemoved, osTmpRemoved, logsRemoved };
}

function startScheduledCleanup() {
  runCleanupCycle();
  const timer = setInterval(runCleanupCycle, envConfig.cleanupIntervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return timer;
}

module.exports = {
  runCleanupCycle,
  startScheduledCleanup,
};
