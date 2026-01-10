import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.js';
import jobRoutes from './routes/jobs.js';
import messageRoutes from './routes/messages.js';
import handymanRoutes from './routes/handymen.js';
import locationRoutes from './routes/location.js';
import prisma from './config/database.js';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/handymen', handymanRoutes);
app.use('/api/location', locationRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Join job room
  socket.on('join-job', (jobId) => {
    socket.join(`job:${jobId}`);
    console.log(`Socket ${socket.id} joined job:${jobId}`);
  });

  // Leave job room
  socket.on('leave-job', (jobId) => {
    socket.leave(`job:${jobId}`);
    console.log(`Socket ${socket.id} left job:${jobId}`);
  });

  // Handle new message
  socket.on('new-message', (data) => {
    socket.to(`job:${data.jobId}`).emit('message', data);
  });

  // Handle job status update
  socket.on('job-status-update', (data) => {
    socket.to(`job:${data.jobId}`).emit('job-status-changed', data);
  });

  // Handle location update
  socket.on('location-update', (data) => {
    socket.to(`job:${data.jobId}`).emit('location-updated', data);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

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


