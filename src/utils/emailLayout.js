const escapeHtml = (text) =>
  String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const TYPE_META = {
  application_received: {
    badge: 'Application Received',
    accent: '#4F46E5',
    accentLight: '#EEF2FF',
    headline: 'We got your application',
    cta: 'View my applications',
    ctaPath: '/candidate/jobs',
  },
  interview_invite: {
    badge: 'Shortlisted',
    accent: '#059669',
    accentLight: '#ECFDF5',
    headline: 'Great news — you\'re shortlisted',
    cta: 'Open dashboard',
    ctaPath: '/candidate/dashboard',
  },
  rejection: {
    badge: 'Application Update',
    accent: '#64748B',
    accentLight: '#F8FAFC',
    headline: 'Update on your application',
    cta: 'Browse more jobs',
    ctaPath: '/jobs',
  },
  offer: {
    badge: 'Job Offer',
    accent: '#D97706',
    accentLight: '#FFFBEB',
    headline: 'Congratulations!',
    cta: 'View offer',
    ctaPath: '/candidate/dashboard',
  },
  verification: {
    badge: 'Verify Email',
    accent: '#4F46E5',
    accentLight: '#EEF2FF',
    headline: 'Welcome aboard',
    cta: 'Verify my email',
    ctaPath: null,
  },
  password_reset: {
    badge: 'Security',
    accent: '#4F46E5',
    accentLight: '#EEF2FF',
    headline: 'Reset your password',
    cta: 'Reset password',
    ctaPath: null,
  },
  account_credentials: {
    badge: 'Account Created',
    accent: '#0D9488',
    accentLight: '#F0FDFA',
    headline: 'Your account is ready',
    cta: 'Sign in now',
    ctaPath: '/?auth=login',
  },
};

const getClientUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';

const parseBodyParagraphs = (bodyText) => {
  const blocks = String(bodyText || '')
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const isList = lines.length > 1 && lines.every((l) => /^[•\-*]/.test(l) || /^\d+\./.test(l));

    if (isList) {
      const items = lines.map((l) => l.replace(/^[•\-*]\s*/, '').replace(/^\d+\.\s*/, ''));
      return `<ul style="margin:0 0 16px;padding-left:20px;color:#334155;">${items
        .map((item) => `<li style="margin-bottom:6px;line-height:1.6;">${escapeHtml(item)}</li>`)
        .join('')}</ul>`;
    }

    if (lines.length > 1 && lines[0].endsWith('?')) {
      const [heading, ...rest] = lines;
      return `<p style="margin:0 0 8px;font-weight:600;color:#0f172a;">${escapeHtml(heading)}</p><ul style="margin:0 0 16px;padding-left:20px;color:#334155;">${rest
        .map((item) => `<li style="margin-bottom:6px;line-height:1.6;">${escapeHtml(item.replace(/^[•\-*]\s*/, ''))}</li>`)
        .join('')}</ul>`;
    }

    return `<p style="margin:0 0 14px;line-height:1.65;color:#334155;">${escapeHtml(block).replace(/\n/g, '<br/>')}</p>`;
  }).join('');
};

const buildEmailShell = ({
  type,
  companyName,
  subject,
  bodyHtml,
  ctaUrl,
  ctaLabel,
  preheader,
}) => {
  const meta = TYPE_META[type] || TYPE_META.application_received;
  const brand = companyName || 'AI Interview Platform';
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
  <span style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader || subject)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,${meta.accent} 0%,#6366f1 100%);padding:28px 32px;">
              <p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.85);">${escapeHtml(meta.badge)}</p>
              <h1 style="margin:0;font-size:22px;font-weight:700;color:#ffffff;line-height:1.3;">${escapeHtml(meta.headline)}</h1>
              <p style="margin:8px 0 0;font-size:13px;color:rgba(255,255,255,0.9);">${escapeHtml(brand)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              ${bodyHtml}
              ${ctaUrl ? `
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px;">
                <tr>
                  <td style="border-radius:8px;background:${meta.accent};">
                    <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:14px 28px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(ctaLabel || meta.cta)}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:12px 0 0;font-size:12px;color:#94a3b8;">Or copy this link: <a href="${escapeHtml(ctaUrl)}" style="color:${meta.accent};word-break:break-all;">${escapeHtml(ctaUrl)}</a></p>
              ` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;">
              <p style="margin:0 0 4px;font-size:12px;color:#64748b;">Sent via <strong>AI Interview Platform</strong></p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">© ${year} ${escapeHtml(brand)}. Please do not reply to this automated message.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

const buildHiringEmailHtml = ({ type, subject, bodyText, companyName }) => {
  const meta = TYPE_META[type] || TYPE_META.application_received;
  const clientUrl = getClientUrl();
  const ctaUrl = meta.ctaPath ? `${clientUrl}${meta.ctaPath}` : null;

  const bodyHtml = parseBodyParagraphs(bodyText);

  const preheader = String(bodyText || '').split('\n').find((l) => l.trim() && !l.startsWith('Hi')) || subject;

  return buildEmailShell({
    type,
    companyName,
    subject,
    bodyHtml,
    ctaUrl,
    ctaLabel: meta.cta,
    preheader: preheader.slice(0, 120),
  });
};

const buildAuthEmailHtml = ({ type, subject, bodyParagraphs, ctaUrl, ctaLabel }) => {
  const bodyHtml = bodyParagraphs
    .map((p) => `<p style="margin:0 0 14px;line-height:1.65;color:#334155;">${escapeHtml(p)}</p>`)
    .join('');

  return buildEmailShell({
    type,
    companyName: 'AI Interview Platform',
    subject,
    bodyHtml,
    ctaUrl,
    ctaLabel,
    preheader: bodyParagraphs[0],
  });
};

const buildAccountCredentialsEmailHtml = ({ name, email, password, role }) => {
  const clientUrl = getClientUrl();
  const loginUrl = `${clientUrl}/?auth=login`;
  const isRecruiter = role === 'recruiter';
  const roleLabel = isRecruiter ? 'Recruiter / Hiring Team' : 'Candidate';

  const bodyParagraphs = [
    `Hi ${name},`,
    isRecruiter
      ? 'A platform administrator has created your recruiter account on AI Interview Platform. You can post jobs, review applicants, schedule interviews, and manage your hiring pipeline.'
      : 'A platform administrator has created your candidate account on AI Interview Platform. You can browse jobs, apply, and take AI-powered interviews.',
    'Use the credentials below to sign in. For security, we recommend changing your password after your first login from Profile settings.',
  ];

  const credentialsBox = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748b;">Login credentials</p>
          <p style="margin:0 0 8px;font-size:14px;color:#0f172a;"><strong>Account type:</strong> ${escapeHtml(roleLabel)}</p>
          <p style="margin:0 0 8px;font-size:14px;color:#0f172a;"><strong>Email:</strong> ${escapeHtml(email)}</p>
          <p style="margin:0;font-size:14px;color:#0f172a;"><strong>Password:</strong> <code style="background:#fff;padding:2px 8px;border-radius:4px;border:1px solid #e2e8f0;font-family:ui-monospace,monospace;">${escapeHtml(password)}</code></p>
        </td>
      </tr>
    </table>`;

  const bodyHtml = bodyParagraphs
    .map((p) => `<p style="margin:0 0 14px;line-height:1.65;color:#334155;">${escapeHtml(p)}</p>`)
    .join('') + credentialsBox;

  return buildEmailShell({
    type: 'account_credentials',
    companyName: 'AI Interview Platform',
    subject: isRecruiter ? 'Your recruiter account — AI Interview Platform' : 'Your account — AI Interview Platform',
    bodyHtml,
    ctaUrl: loginUrl,
    ctaLabel: 'Sign in to your account',
    preheader: `Your ${roleLabel} login details`,
  });
};

const DEFAULT_HIRING_BODIES = {
  application_received: `Hi {{candidateName}},

Thank you for applying to {{jobTitle}} at {{companyName}}. We've successfully received your application.

Our hiring team is reviewing your profile. You can expect an update within 5–7 business days.

What happens next?
• Your resume and skills are matched against the role requirements
• Strong matches receive an interview invitation
• Track your application status anytime in your dashboard

We appreciate your interest in joining our team.

Warm regards,
{{companyName}} Hiring Team`,

  interview_invite: `Hi {{candidateName}},

Congratulations — you've been shortlisted for {{jobTitle}} at {{companyName}}!

{{scheduleDetails}}

Please log in to your candidate dashboard to view interview details and next steps. We recommend preparing a quiet space and testing your camera and microphone beforehand.

We're excited to learn more about you.

Best regards,
{{companyName}} Hiring Team`,

  rejection: `Hi {{candidateName}},

Thank you for applying to {{jobTitle}} at {{companyName}} and for the time you invested in your application.

After careful review, we've decided to move forward with other candidates whose experience more closely aligns with this role's current requirements.

This was not an easy decision. We encourage you to explore other openings on our job board — your skills may be a great fit for future roles.

Wishing you continued success in your career journey.

Kind regards,
{{companyName}} Hiring Team`,

  offer: `Hi {{candidateName}},

We're delighted to offer you the position of {{jobTitle}} at {{companyName}}!

{{offerDetails}}

Please log in to your dashboard to review the full offer details and submit your response.

Congratulations — we look forward to welcoming you to the team.

Best regards,
{{companyName}} Hiring Team`,
};

module.exports = {
  buildHiringEmailHtml,
  buildAuthEmailHtml,
  buildAccountCredentialsEmailHtml,
  DEFAULT_HIRING_BODIES,
  escapeHtml,
};
