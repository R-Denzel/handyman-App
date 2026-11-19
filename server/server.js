import { createServer } from "http";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";

import authRoutes from "./routes/auth.js";
import jobRoutes from "./routes/jobs.js";
import messageRoutes from "./routes/messages.js";
import handymanRoutes from "./routes/handymen.js";
import locationRoutes from "./routes/location.js";
import prisma from "./config/database.js";
import jwt from 'jsonwebtoken';
import { rateLimit } from './middleware/rateLimit.js';
import recoveryRoutes from './routes/recovery.js';
import { validSession } from './services/tokens.js';
import { publicConfig } from './services/publicConfig.js';

// ----------------------------------------------------
// Force-load .env from THIS folder
// ----------------------------------------------------
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, ".env") });

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be configured');

// ----------------------------------------------------
// App + Server
// ----------------------------------------------------
const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  maxHttpBufferSize: 32768,
  cors: {
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    methods: ["GET", "POST"],
  },
});
app.set('io', io);

// ----------------------------------------------------
// Middleware
// ----------------------------------------------------
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    credentials: true,
  })
);

app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/api', (req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  next();
});
app.use('/api', rateLimit({ max: 240 }));
app.use('/api/auth/login', rateLimit({ windowMs: 900000, max: 30 }));
app.use('/api/auth/register', rateLimit({ windowMs: 900000, max: 20 }));
app.use('/api/auth/forgot-password', rateLimit({ windowMs: 900000, max: 10 }));
app.use('/api/auth/reset-password', rateLimit({ windowMs: 900000, max: 20 }));

// ----------------------------------------------------
// Routes
// ----------------------------------------------------
app.use("/api/auth", authRoutes);
app.use('/api/auth', recoveryRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/handymen", handymanRoutes);
app.use("/api/location", locationRoutes);

// ----------------------------------------------------
// Health check
// ----------------------------------------------------
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});
app.get('/api/config', (req, res) => res.json(publicConfig()));
app.get('/api/ready', async (req, res) => {
  const required = ['DATABASE_URL', 'JWT_SECRET', 'APP_ORIGIN', 'CORS_ORIGIN', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM', 'SUPPORT_EMAIL', 'SUPPORT_PHONE', 'SERVICE_AREA'];
  const missing = required.filter(name => !process.env[name]);
  if (missing.length || (process.env.JWT_SECRET || '').length < 32) return res.status(503).json({ status: 'not-ready', reason: 'Launch configuration is incomplete' });
  try { await prisma.user.count(); res.json({ status: 'ready' }); }
  catch { res.status(503).json({ status: 'not-ready', reason: 'Database unavailable' }); }
});
app.use((error, req, res, next) => {
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  if (error instanceof SyntaxError && error.status === 400) return res.status(400).json({ error: 'Invalid JSON body' });
  console.error('Unhandled API error:', error);
  res.status(500).json({ error: 'Unable to process request' });
});

// ----------------------------------------------------
// Socket.IO
// ----------------------------------------------------
io.use(async (socket, next) => {
  try {
    const decoded = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET);
    const user = await prisma.user.findUnique({ where: { id: decoded.userId }, select: { id: true, password: true } });
    if (!user || !validSession(decoded, user.password)) return next(new Error('Authentication required'));
    socket.data.userId = user.id;
    socket.data.expiresAt = decoded.exp * 1000;
    next();
  } catch { next(new Error('Authentication required')); }
});
io.on('connection', socket => {
  socket.join(`user:${socket.data.userId}`);
  const expiry = setTimeout(() => socket.disconnect(true), Math.min(socket.data.expiresAt - Date.now(), 2147483647));
  socket.on('disconnect', () => clearTimeout(expiry));
  let joins = 0;
  let windowStart = Date.now();
  socket.on('join-job', async (jobId, ack) => {
    try {
      if (Date.now() - windowStart > 60000) { joins = 0; windowStart = Date.now(); }
      if (++joins > 60) { if (typeof ack === 'function') ack({ error: 'Too many requests' }); return; }
      if (typeof jobId !== 'string' || jobId.length > 100) return;
      const job = await prisma.job.findUnique({ where: { id: jobId }, select: { customerId: true, handymanId: true } });
      if (!job || ![job.customerId, job.handymanId].includes(socket.data.userId)) {
        if (typeof ack === 'function') ack({ error: 'Access denied' });
        return;
      }
      await socket.join(`job:${jobId}`);
      if (typeof ack === 'function') ack({ ok: true });
    } catch { if (typeof ack === 'function') ack({ error: 'Unable to join job' }); }
  });
  socket.on('leave-job', jobId => {
    if (typeof jobId === 'string') socket.leave(`job:${jobId}`);
  });
});

// ----------------------------------------------------
// Start server
// ----------------------------------------------------
const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV !== 'test') httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// ----------------------------------------------------
// Graceful shutdown
// ----------------------------------------------------
process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

export { io, app, httpServer };
