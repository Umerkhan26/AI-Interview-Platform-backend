const required = ['MONGODB_URI', 'JWT_SECRET'];

const productionRecommended = [
  'GEMINI_API_KEY',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'SMTP_USER',
  'SMTP_PASS',
  'CLIENT_URL',
];

const validateEnv = () => {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    console.error('Copy .env.example to .env and fill in your values.');
    process.exit(1);
  }

  if (process.env.NODE_ENV === 'production') {
    const missingRecommended = productionRecommended.filter((key) => !process.env[key]);
    if (missingRecommended.length) {
      console.warn('\n⚠️  Production warning — missing recommended env vars:');
      missingRecommended.forEach((key) => console.warn(`   - ${key}`));
      console.warn('   Interviews, uploads, or email may fail without these.\n');
    }

    if (!process.env.GEMINI_API_KEY) {
      console.warn('⚠️  GEMINI_API_KEY is not set — AI interviews and reports will not work.');
    }

    const hasCloudinary = process.env.CLOUDINARY_CLOUD_NAME
      && process.env.CLOUDINARY_API_KEY
      && process.env.CLOUDINARY_API_SECRET;
    if (!hasCloudinary) {
      console.warn('⚠️  Cloudinary not configured — uploads will use local disk (lost on redeploy).');
    }
  }
};

module.exports = validateEnv;
