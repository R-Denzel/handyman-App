import 'dotenv/config';
import express from 'express';
import { hideReviews } from './services/reviewPrivacy.js';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import authRoutes from './routes/auth.js';
import jobRoutes from './routes/jobs.js';
import messageRoutes from './routes/messages.js';
import handymanRoutes from './routes/handymen.js';
import accountRoutes from './routes/account.js';
import safetyRoutes from './routes/safety.js';
import locationRoutes from './routes/location.js';
import prisma from './config/database.js';

const app = express();
// On Vercel the API runs as a serverless function: no long-lived process, so
// no WebSocket server. The client polls instead (see client/lib/socket.ts).
const onVercel = Boolean(process.env.VERCEL);
const httpServer = onVercel ? null : createServer(app);
const io = onVercel
  ? null
  : new Server(httpServer, {
      cors: {
        origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
        methods: ['GET', 'POST'],
      },
    });
app.set('io', io);
// Behind Vercel's proxy, so client IPs (used by rate limits) come from X-Forwarded-For.
if (onVercel) app.set('trust proxy', 1);

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api', hideReviews);
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/handymen', handymanRoutes);
app.use('/api/location', locationRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/safety', safetyRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

io?.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Authentication required'));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.data.userId = decoded.userId;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io?.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.join(`user:${socket.data.userId}`);

  socket.on('join-job', async (jobId) => {
    if (typeof jobId !== 'string') return;
    try {
      const job = await prisma.job.findUnique({
        where: { id: jobId },
        select: { customerId: true, handymanId: true },
      });
      if (job && (job.customerId === socket.data.userId || job.handymanId === socket.data.userId)) {
        socket.join(`job:${jobId}`);
      }
    } catch (error) {
      console.error('Socket job-room authorization failed:', error);
    }
  });

  // Leave job room
  socket.on('leave-job', (jobId) => {
    socket.leave(`job:${jobId}`);
    console.log(`Socket ${socket.id} left job:${jobId}`);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;

if (httpServer) {
  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

// Graceful shutdown
process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

export { io };
export default app;


