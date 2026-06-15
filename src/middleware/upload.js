const multer = require('multer');
const path = require('path');

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedResume = ['.pdf', '.docx'];
  const allowedMedia = ['.mp3', '.mp4', '.webm', '.wav', '.ogg', '.mpeg'];
  const allowedImage = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
  const allowedImageMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  const ext = path.extname(file.originalname || '').toLowerCase();
  const allAllowed = [...allowedResume, ...allowedMedia, ...allowedImage];

  if (allAllowed.includes(ext) || allowedImageMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${ext || file.mimetype} not allowed`), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 },
});

module.exports = upload;
