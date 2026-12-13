/**
 * Post-deployment end-to-end verification script for Viral Reel Studio.
 * Reads credentials from environment variables (never hardcode secrets):
 *   VRS_FRONTEND_URL, VRS_BACKEND_URL, VRS_SUPABASE_URL, VRS_SUPABASE_ANON_KEY,
 *   VRS_TEST_EMAIL, VRS_TEST_PASSWORD, VRS_TEST_VIDEO_PATH
 */
import fs from 'node:fs';
import path from 'node:path';

const FRONTEND_URL = (process.env.VRS_FRONTEND_URL || '').replace(/\/$/, '');
const BACKEND_URL = (process.env.VRS_BACKEND_URL || '').replace(/\/$/, '');
const SUPABASE_URL = (process.env.VRS_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_ANON_KEY = process.env.VRS_SUPABASE_ANON_KEY || '';
const TEST_EMAIL = process.env.VRS_TEST_EMAIL || '';
const TEST_PASSWORD = process.env.VRS_TEST_PASSWORD || '';
const TEST_VIDEO_PATH = process.env.VRS_TEST_VIDEO_PATH || '';

function assertEnv(name, val) {
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
}

async function main() {
  assertEnv('VRS_FRONTEND_URL', FRONTEND_URL);
  assertEnv('VRS_BACKEND_URL', BACKEND_URL);
  assertEnv('VRS_SUPABASE_URL', SUPABASE_URL);
  assertEnv('VRS_SUPABASE_ANON_KEY', SUPABASE_ANON_KEY);
  assertEnv('VRS_TEST_EMAIL', TEST_EMAIL);
  assertEnv('VRS_TEST_PASSWORD', TEST_PASSWORD);
  assertEnv('VRS_TEST_VIDEO_PATH', TEST_VIDEO_PATH);

  if (!fs.existsSync(TEST_VIDEO_PATH)) {
    throw new Error(`Sample video not found: ${TEST_VIDEO_PATH}`);
  }

  // 1. Frontend check
  const feRes = await fetch(`${FRONTEND_URL}/`);
  if (!feRes.ok) throw new Error(`Frontend returned HTTP ${feRes.status}`);
  console.log('1. Frontend HTTP 200 OK');

  // 2. Backend health check
  const healthRes = await fetch(`${BACKEND_URL}/api/health`);
  if (!healthRes.ok) throw new Error(`Backend health failed: ${healthRes.status}`);
  console.log('2. Backend /api/health OK');

  // 3. Unauthenticated request must return 401
  const unauthRes = await fetch(`${BACKEND_URL}/api/projects`);
  if (unauthRes.status !== 401) {
    throw new Error(`Expected 401 for unauthenticated /api/projects, got ${unauthRes.status}`);
  }
  console.log('3. Auth fail-closed (401) verified');

  // 4. Sign in via Supabase Auth
  const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  if (!authRes.ok) {
    throw new Error(`Supabase sign-in failed: ${authRes.status}`);
  }
  const authData = await authRes.json();
  const token = authData.access_token;
  const headers = { Authorization: `Bearer ${token}` };
  console.log('4. Supabase Auth JWT acquired');

  let projectId = null;
  let exportId = null;

  try {
    // 5. Create project
    const projRes = await fetch(`${BACKEND_URL}/api/projects/create`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Production Smoke Test',
        platform: 'Instagram Reels',
        aspectRatio: '9:16',
        stylePreset: 'Viral Instagram',
      }),
    });
    if (projRes.status !== 201) throw new Error(`Create project failed: ${projRes.status}`);
    const projData = await projRes.json();
    projectId = projData.project.id;
    console.log('5. Project created:', projectId);

    // 6. Upload real MP4
    const form = new FormData();
    const buf = fs.readFileSync(TEST_VIDEO_PATH);
    form.append('file', new Blob([buf], { type: 'video/mp4' }), path.basename(TEST_VIDEO_PATH));
    const upRes = await fetch(`${BACKEND_URL}/api/uploads/${projectId}/raw-footage`, {
      method: 'POST',
      headers,
      body: form,
    });
    if (upRes.status !== 201) throw new Error(`Video upload failed: ${upRes.status}`);
    console.log('6. Production video upload OK');

    // 7. Queue render job
    const jobRes = await fetch(`${BACKEND_URL}/api/projects`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        title: 'Production Smoke Test',
        platform: 'Instagram Reels',
        aspectRatio: '9:16',
        editingStyle: 'Viral Instagram',
        maxDuration: 15,
        enableSubtitles: true,
        scriptText: 'Production verification test.',
      }),
    });
    if (jobRes.status !== 202) throw new Error(`Queue job failed: ${jobRes.status}`);
    const { job } = await jobRes.json();
    console.log('7. Background job queued:', job.jobId);

    // 8. Poll job until completed
    let finalJob = null;
    for (let i = 0; i < 120; i += 1) {
      await new Promise((r) => setTimeout(r, 2000));
      const pollRes = await fetch(`${BACKEND_URL}/api/jobs/${job.jobId}`, { headers });
      const pollData = await pollRes.json();
      finalJob = pollData.job;
      if (finalJob.status === 'completed' || finalJob.status === 'failed') break;
    }
    if (!finalJob || finalJob.status !== 'completed') {
      throw new Error(`Render job did not complete: ${JSON.stringify(finalJob)}`);
    }
    console.log('8. FFmpeg render completed:', finalJob.exportUrl);

    // 9. Verify MP4 download with Range header
    const dlRes = await fetch(`${BACKEND_URL}${finalJob.exportUrl}`, {
      headers: { ...headers, Range: 'bytes=0-1023' },
    });
    if (dlRes.status !== 206) {
      throw new Error(`Expected 206 Range download, got ${dlRes.status}`);
    }
    const bytes = await dlRes.arrayBuffer();
    if (bytes.byteLength !== 1024) {
      throw new Error(`Expected 1024 bytes, got ${bytes.byteLength}`);
    }
    console.log('9. Production MP4 download (206 Range) verified');

    const expRes = await fetch(`${BACKEND_URL}/api/exports`, { headers });
    const expData = await expRes.json();
    const match = (expData.exports || []).find((e) => e.projectId === projectId);
    if (match) exportId = match.id;
  } finally {
    if (exportId) {
      await fetch(`${BACKEND_URL}/api/exports/${exportId}`, { method: 'DELETE', headers }).catch(() => {});
    }
    if (projectId) {
      await fetch(`${BACKEND_URL}/api/projects/${projectId}`, { method: 'DELETE', headers }).catch(() => {});
    }
  }

  console.log('ALL PRODUCTION E2E CHECKS PASSED');
}

main().catch((err) => {
  console.error('PRODUCTION VERIFICATION FAILED:', err.message);
  process.exit(1);
});
