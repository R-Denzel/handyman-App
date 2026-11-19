import express from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import prisma from '../config/database.js';
import { validate } from '../middleware/validation.js';
import { passwordVersion } from '../services/tokens.js';

const router = express.Router();
const password = z.string().min(8).max(72).refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 UTF-8 bytes');
router.post('/forgot-password', validate(z.object({ email: z.string().trim().email().max(254).transform(value => value.toLowerCase()) })), async (req, res) => {
  if (!process.env.SMTP_HOST || !process.env.MAIL_FROM || !process.env.APP_ORIGIN) return res.status(503).json({ error: 'Password recovery is temporarily unavailable. Please contact support.' });
  // Respond identically for all accounts. Delivery is handled after responding to avoid account enumeration through latency.
  res.json({ message: 'If an account exists for that email, a password reset link will be sent.' });
  try {
    const user = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (!user) return;
    const token = jwt.sign({ userId: user.id, purpose: 'password-reset', version: passwordVersion(user.password) }, process.env.JWT_SECRET, { expiresIn: '15m' });
    const url = new URL('/auth/reset-password', process.env.APP_ORIGIN);
    url.hash = token;
    const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true', requireTLS: process.env.SMTP_SECURE !== 'true', ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } } : {}), connectionTimeout: 10000, socketTimeout: 15000 });
    await transport.sendMail({ from: process.env.MAIL_FROM, to: user.email, subject: 'Reset your Handy Man password', text: `Reset your password using this link within 15 minutes:\n${url}\n\nIf you did not request this, ignore this email.` });
  } catch { console.error('Password recovery email could not be delivered'); }
});
router.post('/reset-password', validate(z.object({ token: z.string().min(1).max(2000), password })), async (req, res) => {
  try {
    const decoded = jwt.verify(req.body.token, process.env.JWT_SECRET);
    if (decoded.purpose !== 'password-reset') return res.status(400).json({ error: 'Invalid or expired reset link' });
    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user || decoded.version !== passwordVersion(user.password)) return res.status(400).json({ error: 'Invalid or expired reset link' });
    const hashed = await bcrypt.hash(req.body.password, 12);
    const result = await prisma.user.updateMany({ where: { id: user.id, password: user.password }, data: { password: hashed } });
    if (!result.count) return res.status(400).json({ error: 'This reset link has already been used' });
    req.app.get('io').in(`user:${user.id}`).disconnectSockets(true);
    res.json({ message: 'Password changed. Please log in with your new password.' });
  } catch (error) {
    if (['TokenExpiredError', 'JsonWebTokenError', 'NotBeforeError'].includes(error.name)) return res.status(400).json({ error: 'Invalid or expired reset link' });
    console.error('Password reset failed');
    res.status(500).json({ error: 'Unable to reset password. Please try again.' });
  }
});
export default router;
