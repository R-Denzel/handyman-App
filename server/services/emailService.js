import nodemailer from 'nodemailer';

const getEmailConfig = () => {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  const port = Number(SMTP_PORT);

  if (!SMTP_HOST || !Number.isInteger(port) || port <= 0 || !SMTP_USER || !SMTP_PASS) {
    return null;
  }

  return {
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    from: process.env.SMTP_FROM || SMTP_USER,
  };
};

export const isEmailConfigured = () => Boolean(getEmailConfig());

const createTransport = ({ host, port, secure, auth }) => nodemailer.createTransport({ host, port, secure, auth });

export const sendPasswordResetEmail = async (user, token) => {
  const config = getEmailConfig();
  if (!config) {
    throw new Error('SMTP settings are missing or invalid');
  }

  const transporter = createTransport(config);
  const appUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const resetUrl = `${appUrl}/auth/reset-password?token=${encodeURIComponent(token)}`;

  await transporter.sendMail({
    from: config.from,
    to: user.email,
    subject: 'Reset your Handy password',
    text: `Hello ${user.name},\n\nUse the link below to reset your Handy password. It expires in one hour and can only be used once.\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
  });
};

// Lets the team know a report is waiting. It carries no names or chat text: those
// stay in the database (reports table).
export const sendReportEmail = async (report) => {
  const config = getEmailConfig();
  if (!config || !process.env.SUPPORT_EMAIL) return;

  await createTransport(config).sendMail({
    from: config.from,
    to: process.env.SUPPORT_EMAIL,
    subject: `HandyMan report: ${report.reason}`,
    text: `A new report is waiting in the "reports" table.\n\nReport: ${report.id}\nReason: ${report.reason}\nReported account: ${report.reportedUserId}\nJob: ${report.jobId || 'none'}`,
  });
};
