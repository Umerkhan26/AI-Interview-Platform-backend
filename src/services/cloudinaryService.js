const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cloudinary = require('../config/cloudinary');
const { Readable } = require('stream');

const UPLOADS_ROOT = path.join(__dirname, '../../uploads');

const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );

const uploadBufferLocal = async (buffer, folder, originalname = '') => {
  const uploadsDir = path.join(UPLOADS_ROOT, folder);
  fs.mkdirSync(uploadsDir, { recursive: true });

  const extFromName = path.extname(originalname || '').toLowerCase();
  const ext = extFromName || '.jpg';
  const filename = `${crypto.randomUUID()}${ext}`;
  const filepath = path.join(uploadsDir, filename);

  await fs.promises.writeFile(filepath, buffer);

  return {
    secure_url: `/uploads/${folder}/${filename}`,
    public_id: `local:${folder}/${filename}`,
  };
};

const uploadBuffer = async (buffer, folder, resourceType = 'auto', originalname = '') => {
  if (!isCloudinaryConfigured()) {
    return uploadBufferLocal(buffer, folder, originalname);
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: `ai-interview/${folder}`, resource_type: resourceType },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    Readable.from(buffer).pipe(uploadStream);
  });
};

const deleteFile = async (publicId, resourceType = 'image') => {
  if (!publicId) return;

  if (String(publicId).startsWith('local:')) {
    const rel = String(publicId).replace('local:', '');
    const filepath = path.join(UPLOADS_ROOT, rel);
    if (fs.existsSync(filepath)) {
      await fs.promises.unlink(filepath);
    }
    return;
  }

  if (!isCloudinaryConfigured()) return;
  return cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
};

module.exports = { uploadBuffer, deleteFile, isCloudinaryConfigured };
