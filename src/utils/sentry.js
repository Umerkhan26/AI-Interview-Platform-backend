const Sentry = require('@sentry/node');

let enabled = false;

const initSentry = () => {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 0,
    sendDefaultPii: false,
  });

  enabled = true;
  console.log('[sentry] error monitoring enabled');
  return true;
};

const captureException = (err, context = {}) => {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    Object.entries(context).forEach(([key, value]) => {
      scope.setExtra(key, value);
    });
    Sentry.captureException(err);
  });
};

module.exports = { initSentry, captureException, Sentry };
