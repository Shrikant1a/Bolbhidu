const fs = require('fs');
const path = require('path');
const { getMetadataDir, sanitizeSegment } = require('../config/uploadConfig');

function getMetadataFilePath(projectId) {
  const safeProject = sanitizeSegment(projectId, 'default-project');
  return path.join(getMetadataDir(), `${safeProject}.uploads.json`);
}

function readProjectUploads(projectId) {
  const filePath = getMetadataFilePath(projectId);
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeProjectUploads(projectId, records) {
  const filePath = getMetadataFilePath(projectId);
  fs.writeFileSync(filePath, JSON.stringify(records, null, 2), 'utf-8');
}

function addUploadRecord(projectId, record) {
  const existing = readProjectUploads(projectId);
  const updated = [record, ...existing];
  writeProjectUploads(projectId, updated);
  return record;
}

function removeUploadRecord(projectId, category, fileName) {
  const existing = readProjectUploads(projectId);
  const filtered = existing.filter(
    (item) => !(item.category === category && item.fileName === fileName)
  );
  writeProjectUploads(projectId, filtered);
  return existing.length !== filtered.length;
}

module.exports = {
  readProjectUploads,
  addUploadRecord,
  removeUploadRecord,
};
