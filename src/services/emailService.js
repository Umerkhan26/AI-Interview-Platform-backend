const nodemailer = require('nodemailer');
const path = require('path');

let cachedTransporter = null;
let smtpReady = null;

const loadSmtpEnv = () => {
  require('dotenv').config({
    path: path.join(__dirname, '../../.env'),
    override: true,
  });
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableSmtpError = (err) => {
  const code = err?.code || '';
  const message = err?.message || '';
  return ['ETIMEDOUT', 'ECONNRESET', 'ESOCKET', 'ECONNECTION', 'ENOTFOUND', 'EAI_AGAIN'].some(
    (c) => code === c || message.includes(c)
  );
};

const getFromAddress = () => {
  const user = process.env.SMTP_USER;
  const from = process.env.EMAIL_FROM;
  if (!user) return from || 'noreply@localhost';
  // Gmail: authenticated address must match sender — avoid fake noreply@ domains
  if (from && !from.includes(user) && from.includes('@') && !from.includes(user.split('@')[1])) {
    return `"AI Interview Platform" <${user}>`;
  }
  return from || `"AI Interview Platform" <${user}>`;
};

const buildTransportOptions = (overrides = {}) => {
  const port = overrides.port ?? (parseInt(process.env.SMTP_PORT, 10) || 587);
  const secure = overrides.secure ?? (port === 465 || process.env.SMTP_SECURE === 'true');

  return {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    family: 4,
    pool: true,
    maxConnections: 2,
    maxMessages: 20,
    connectionTimeout: 30000,
    greetingTimeout: 30000,
    socketTimeout: 60000,
    requireTLS: !secure,
    tls: { minVersion: 'TLSv1.2', servername: process.env.SMTP_HOST || 'smtp.gmail.com' },
    ...overrides,
  };
};

const getTransportCandidates = () => {
  const primaryPort = parseInt(process.env.SMTP_PORT, 10) || 587;
  const candidates = [buildTransportOptions({ port: primaryPort })];
  if (primaryPort !== 465) {
    candidates.push(buildTransportOptions({ port: 465, secure: true }));
  }
  if (primaryPort !== 587) {
    candidates.push(buildTransportOptions({ port: 587, secure: false }));
  }
  return candidates;
};

const invalidateTransporter = () => {
  if (cachedTransporter) {
    try {
      cachedTransporter.close();
    } catch {
      // ignore close errors
    }
  }
  cachedTransporter = null;
};

const createTransporter = (forceNew = false, optionIndex = 0) => {
  loadSmtpEnv();
  if (!process.env.SMTP_USER) return null;
  if (cachedTransporter && !forceNew) return cachedTransporter;

  invalidateTransporter();
  const candidates = getTransportCandidates();
  const opts = candidates[optionIndex] || candidates[0];
  cachedTransporter = nodemailer.createTransport(opts);
  cachedTransporter._smtpOptionIndex = optionIndex;
  return cachedTransporter;
};

const sendMailWithRetry = async (transporter, mailOptions, maxAttempts = 3) => {
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await transporter.sendMail(mailOptions);
    } catch (err) {
      lastError = err;
      const canRetry = isRetryableSmtpError(err) && attempt < maxAttempts;
      if (!canRetry) throw err;

      console.warn(`[email] retry ${attempt}/${maxAttempts - 1} after ${err.message}`);
      invalidateTransporter();
      await sleep(1000 * attempt);
      transporter = createTransporter(true);
    }
  }

  throw lastError;
};

const sendEmail = async ({ to, subject, html, attachments, type = 'general', metadata = {} }) => {
  const EmailLog = require('../models/EmailLog');
  const transporter = createTransporter();

  const logFailure = async (error, messageId = '') => {
    try {
      await EmailLog.create({
        to,
        subject,
        type,
        status: 'failed',
        error: error?.message || String(error),
        messageId,
        metadata,
      });
    } catch {
      // logging must not break send flow
    }
  };

  const logSuccess = async (messageId) => {
    try {
      await EmailLog.create({
        to,
        subject,
        type,
        status: 'sent',
        messageId: messageId || '',
        metadata,
      });
    } catch {
      // ignore
    }
  };

  if (!transporter) {
    console.log(`[email] dev mode → ${to}: ${subject}`);
    await logFailure(new Error('SMTP not configured (dev mode)'));
    return { sent: false, devMode: true };
  }

  try {
    const info = await sendMailWithRetry(transporter, {
      from: getFromAddress(),
      to,
      subject,
      html,
      attachments,
    });
    console.log(`[email] sent → ${to}: ${subject} (${info.messageId})`);
    await logSuccess(info.messageId);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error(`[email] failed → ${to}: ${subject}`, err.message);
    invalidateTransporter();
    await logFailure(err);
    throw err;
  }
};

const { buildAuthEmailHtml, buildAccountCredentialsEmailHtml } = require('../utils/emailLayout');

const sendPasswordResetEmail = async (email, resetUrl) => {
  await sendEmail({
    to: email,
    subject: 'Reset your password — AI Interview Platform',
    type: 'password_reset',
    html: buildAuthEmailHtml({
      type: 'password_reset',
      subject: 'Reset your password',
      bodyParagraphs: [
        'We received a request to reset your password. Click the button below to choose a new one.',
        'This link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.',
      ],
      ctaUrl: resetUrl,
      ctaLabel: 'Reset my password',
    }),
  });
};

const sendVerificationEmail = async (email, verifyUrl) => {
  await sendEmail({
    to: email,
    subject: 'Verify your email — AI Interview Platform',
    type: 'verification',
    html: buildAuthEmailHtml({
      type: 'verification',
      subject: 'Verify your email',
      bodyParagraphs: [
        'Thanks for signing up! Please verify your email address to unlock your candidate dashboard, apply to jobs, and start AI interviews.',
        'This link expires in 24 hours. If you did not create an account, you can ignore this message.',
      ],
      ctaUrl: verifyUrl,
      ctaLabel: 'Verify my email',
    }),
  });
};

const sendAccountCredentialsEmail = async ({ name, email, password, role }) => {
  const isRecruiter = role === 'recruiter';
  return sendEmail({
    to: email,
    subject: isRecruiter
      ? 'Your recruiter account — AI Interview Platform'
      : 'Your account — AI Interview Platform',
    type: 'account_credentials',
    metadata: { role },
    html: buildAccountCredentialsEmailHtml({ name, email, password, role }),
  });
};

const verifySmtp = async () => {
  loadSmtpEnv();
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    smtpReady = false;
    console.warn('[email] SMTP not configured — emails will log to console only');
    return false;
  }

  const candidates = getTransportCandidates();
  for (let i = 0; i < candidates.length; i += 1) {
    const transporter = createTransporter(true, i);
    try {
      await transporter.verify();
      smtpReady = true;
      const port = candidates[i].port;
      console.log(`[email] SMTP ready on port ${port} (${process.env.SMTP_USER})`);
      return true;
    } catch (err) {
      console.warn(`[email] SMTP verify failed port ${candidates[i].port}: ${err.message}`);
      invalidateTransporter();
    }
  }

  smtpReady = false;
  console.error('[email] SMTP login failed — check SMTP_PASS (Gmail App Password) and restart server');
  return false;
};

const getSmtpStatus = () => ({
  configured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
  ready: smtpReady,
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  from: getFromAddress(),
});

module.exports = {
  sendEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendAccountCredentialsEmail,
  createTransporter,
  getFromAddress,
  verifySmtp,
  getSmtpStatus,
};
