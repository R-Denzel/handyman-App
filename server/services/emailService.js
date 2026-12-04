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

export const sendPasswordResetEmail = async (user, token) => {
  const config = getEmailConfig();
  if (!config) {
    throw new Error('SMTP settings are missing or invalid');
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  const appUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const resetUrl = `${appUrl}/auth/reset-password?token=${encodeURIComponent(token)}`;

  await transporter.sendMail({
    from: config.from,
    to: user.email,
    subject: 'Reset your Handy password',
    text: `Hello ${user.name},\n\nUse the link below to reset your Handy password. It expires in one hour and can only be used once.\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
  });
};
