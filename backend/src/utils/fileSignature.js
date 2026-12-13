const fs = require('fs');
const path = require('path');

/**
 * Validates file magic bytes against expected extension to prevent spoofed uploads
 * (e.g. an executable or script renamed to .mp4/.png/.mp3).
 */
function validateFileMagicBytes(filePath, originalName) {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead < 4) return false;

    if (ext === '.png') {
      return (
        bytesRead >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    }

    if (ext === '.jpg' || ext === '.jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }

    if (ext === '.webp') {
      return (
        bytesRead >= 12 &&
        buf.toString('ascii', 0, 4) === 'RIFF' &&
        buf.toString('ascii', 8, 12) === 'WEBP'
      );
    }

    if (ext === '.wav') {
      return (
        bytesRead >= 12 &&
        buf.toString('ascii', 0, 4) === 'RIFF' &&
        buf.toString('ascii', 8, 12) === 'WAVE'
      );
    }

    if (ext === '.mp3') {
      const isId3 = buf.toString('ascii', 0, 3) === 'ID3';
      const isMpegSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
      return isId3 || isMpegSync;
    }

    if (ext === '.webm') {
      return (
        buf[0] === 0x1a &&
        buf[1] === 0x45 &&
        buf[2] === 0xdf &&
        buf[3] === 0xa3
      );
    }

    if (ext === '.mp4' || ext === '.mov') {
      if (bytesRead < 8) return false;
      const box = buf.toString('ascii', 4, 8);
      return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(box);
    }

    return false;
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = {
  validateFileMagicBytes,
};
