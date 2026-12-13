const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LOG_DIR = path.resolve(__dirname, '../../logs');
const SENSITIVE_KEYS = /password|secret|token|authorization|apikey|api_key|service_role/i;

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function redactValue(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEYS.test(k) ? '[REDACTED]' : redactValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

function writeLogLine(level, message, meta = {}) {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const entry = {
    timestamp: now.toISOString(),
    level,
    message,
    ...redactValue(meta),
  };
  const line = JSON.stringify(entry);

  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }

  try {
    ensureLogDir();
    fs.appendFile(path.join(LOG_DIR, `app-${dateStr}.log`), `${line}\n`, 'utf-8', () => {});
    if (level === 'error') {
      fs.appendFile(path.join(LOG_DIR, `error-${dateStr}.log`), `${line}\n`, 'utf-8', () => {});
    }
  } catch {
    // Never crash the server if log disk write fails
  }
}

const logger = {
  info: (message, meta) => writeLogLine('info', message, meta),
  warn: (message, meta) => writeLogLine('warn', message, meta),
  error: (message, meta) => writeLogLine('error', message, meta),
};

function requestLogger(req, res, next) {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID().slice(0, 12);
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    writeLogLine(level, 'http_request', {
      requestId,
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode: res.statusCode,
      durationMs,
      ip: req.ip || req.socket?.remoteAddress || 'unknown',
      userId: req.user?.id || null,
    });
  });

  next();
}

module.exports = {
  LOG_DIR,
  logger,
  requestLogger,
  redactValue,
};
