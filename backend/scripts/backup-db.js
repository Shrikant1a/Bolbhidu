const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const { envConfig } = require('../src/config/env');
const { getMetadataDir } = require('../src/config/uploadConfig');
const { supabase } = require('../src/config/supabase');

const BACKUPS_ROOT = path.resolve(__dirname, '../backups');

function formatStamp(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function writeGzipSnapshot(destFile, rawBuffer) {
  const gz = zlib.gzipSync(rawBuffer, { level: 9 });
  fs.writeFileSync(destFile, gz);
  return crypto.createHash('sha256').update(gz).digest('hex');
}

function pruneOldBackups(retentionCount) {
  if (!fs.existsSync(BACKUPS_ROOT)) return 0;
  const dirs = fs
    .readdirSync(BACKUPS_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith('backup-'))
    .map((d) => d.name)
    .sort();

  let removed = 0;
  while (dirs.length > retentionCount) {
    const oldest = dirs.shift();
    if (!oldest) break;
    fs.rmSync(path.join(BACKUPS_ROOT, oldest), { recursive: true, force: true });
    removed += 1;
  }
  return removed;
}

async function runBackup() {
  const stamp = formatStamp();
  const backupDir = path.join(BACKUPS_ROOT, `backup-${stamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const manifest = {
    createdAt: new Date().toISOString(),
    files: [],
    supabaseTables: [],
  };

  // 1. Snapshot local metadata JSON stores (projects.db.json, exports.json, *.uploads.json)
  const metaDir = getMetadataDir();
  if (fs.existsSync(metaDir)) {
    for (const fileName of fs.readdirSync(metaDir)) {
      if (!fileName.endsWith('.json')) continue;
      if (/\.(subtitles|config)\.json$/.test(fileName)) continue;
      const srcPath = path.join(metaDir, fileName);
      const raw = fs.readFileSync(srcPath);
      const gzName = `${fileName}.gz`;
      const sha256 = writeGzipSnapshot(path.join(backupDir, gzName), raw);
      manifest.files.push({ source: fileName, archive: gzName, bytes: raw.length, sha256 });
    }
  }

  // 2. Snapshot Supabase tables if configured
  if (supabase) {
    for (const table of ['profiles', 'projects', 'project_assets', 'exports']) {
      try {
        const { data, error } = await supabase.from(table).select('*');
        if (!error && Array.isArray(data)) {
          const raw = Buffer.from(JSON.stringify(data, null, 2), 'utf-8');
          const gzName = `supabase_${table}.json.gz`;
          const sha256 = writeGzipSnapshot(path.join(backupDir, gzName), raw);
          manifest.supabaseTables.push({
            table,
            rows: data.length,
            archive: gzName,
            sha256,
          });
        }
      } catch {
        // Continue with remaining tables
      }
    }
  }

  fs.writeFileSync(
    path.join(backupDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf-8'
  );

  const pruned = pruneOldBackups(envConfig.backupRetentionCount);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        backupDir,
        localFilesBackedUp: manifest.files.length,
        supabaseTablesBackedUp: manifest.supabaseTables.length,
        oldBackupsPruned: pruned,
      },
      null,
      2
    )
  );
}

runBackup().catch((err) => {
  console.error('Backup failed:', err.message);
  process.exit(1);
});
