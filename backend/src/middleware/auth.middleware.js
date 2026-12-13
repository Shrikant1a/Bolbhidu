const { supabase } = require('../config/supabase');
const { envConfig } = require('../config/env');

const LOCAL_FALLBACK_USER_ID = 'local_dev_user';

function extractAccessToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return '';
}

/**
 * Verifies Supabase JWT access token.
 * Fails closed in production if Supabase is not configured.
 * Enforces strict user isolation by attaching req.user = { id, email }.
 */
async function requireAuth(req, res, next) {
  if (!supabase) {
    if (envConfig.isProduction) {
      return res.status(503).json({
        error: 'Authentication service is not configured for production.',
      });
    }

    const devUser =
      typeof req.headers['x-local-user-id'] === 'string' &&
      req.headers['x-local-user-id'].trim()
        ? req.headers['x-local-user-id'].trim()
        : LOCAL_FALLBACK_USER_ID;
    req.user = {
      id: devUser,
      email: 'local@viralreelstudio.dev',
      isLocalFallback: true,
    };
    return next();
  }

  const token = extractAccessToken(req);
  if (!token) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in to access your projects.',
    });
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({
        error: 'Invalid or expired session. Please sign in again.',
      });
    }

    req.user = {
      id: data.user.id,
      email: data.user.email || '',
      isLocalFallback: false,
    };
    req.accessToken = token;
    return next();
  } catch (err) {
    return res.status(401).json({
      error: err?.message || 'Authentication verification failed.',
    });
  }
}

module.exports = {
  requireAuth,
  extractAccessToken,
};
