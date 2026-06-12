const path = require('path');

const MIME_MAP = {
  '.mp3': 'audio/mpeg',
  '.mpeg': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.webm': 'audio/webm',
  '.mp4': 'video/mp4',
};

const getMimeFromFilename = (filename, answerType = 'audio') => {
  const ext = path.extname(filename || '').toLowerCase();
  if (MIME_MAP[ext]) return MIME_MAP[ext];
  if (answerType === 'video') return 'video/mp4';
  return 'audio/webm';
};

module.exports = { getMimeFromFilename };
