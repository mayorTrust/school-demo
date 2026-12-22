import fs from 'fs';
import path from 'path';
import http from 'http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { repairDemoParentAccount } from './server/scripts/repairDemoParent.js';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { fileURLToPath } from 'url';
import { env } from './server/config/env.js';
import { connectDB } from './server/db/connect.js';
import { ensureDemoDataSeeded } from './server/scripts/seed.js';
import { apiLimiter, sanitizeInput, verifyCsrfOrigin } from './server/middleware/security.js';
import { setSocketIO } from './server/services/notificationService.js';
import { resolveSafeUploadPath } from './server/services/uploadService.js';

import publicRoutes from './server/routes/publicRoutes.js';
import authRoutes from './server/routes/authRoutes.js';
import studentRoutes from './server/routes/studentRoutes.js';
import teacherRoutes from './server/routes/teacherRoutes.js';
import parentRoutes from './server/routes/parentRoutes.js';
import attendanceRoutes from './server/routes/attendanceRoutes.js';
import adminRoutes from './server/routes/adminRoutes.js';
import financeRoutes from './server/routes/financeRoutes.js';
import {
  announcementRouter,
  classRouter,
  notificationRouter,
  subjectRouter,
  timetableRouter,
} from './server/routes/academicRoutes.js';
import {
  attemptRouter,
  examinationRouter,
  questionRouter,
} from './server/routes/examinationRoutes.js';
import {
  assignmentRouter,
  materialRouter,
  submissionRouter,
} from './server/routes/learningRoutes.js';
import { reportCardRouter, resultRouter } from './server/routes/resultRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
const mongoConnected = await connectDB();

// Temporary one-time production repair
if (process.env.REPAIR_DEMO_PARENT === 'true') {
  if (!mongoConnected) {
    throw new Error('MongoDB connection required for parent account repair.');
  }

  await repairDemoParentAccount();
}

if (!env.IS_PROD) {
  await ensureDemoDataSeeded();
}

  const app = express();
  const server = http.createServer(app);

  // Trust proxy in hosted environments
  app.set('trust proxy', 1);

// Allow deployed and local frontends to access the API
const allowedOrigins = [
  'https://mayortrust.github.io',
  'http://localhost:3000',
  `http://localhost:${env.PORT}`,
  'http://127.0.0.1:3000',
  `http://127.0.0.1:${env.PORT}`,
  'http://0.0.0.0:3000',
  `http://0.0.0.0:${env.PORT}`,
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);

  // Security headers (allow iframe embedding in AI Studio preview and Google Fonts)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));
  app.use(sanitizeInput);
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    next();
  });
  app.use('/api', apiLimiter);
  app.use('/api', verifyCsrfOrigin);

  // Socket.IO real-time notifications
  const io = new SocketIOServer(server, {
    cors: {
      origin: true,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next();
      const decoded = jwt.verify(token, env.JWT_SECRET);
      socket.userId = decoded.sub;
      socket.userRole = decoded.role;
      next();
    } catch {
      next();
    }
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }
    if (socket.userRole) {
      socket.join(`role:${socket.userRole}`);
    }
  });

  setSocketIO(io);

  // Safe uploaded files endpoint with path confinement
  app.get('/api/uploads/:filename', (req, res) => {
    const safePath = resolveSafeUploadPath(req.params.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      return res.status(404).json({ error: 'File not found' });
    }
    res.sendFile(safePath);
  });

  // Mount organized REST APIs
  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/teachers', teacherRoutes);
  app.use('/api/parents', parentRoutes);
  app.use('/api/classes', classRouter);
  app.use('/api/subjects', subjectRouter);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/examinations', examinationRouter);
  app.use('/api/questions', questionRouter);
  app.use('/api/exam-attempts', attemptRouter);
  app.use('/api/assignments', assignmentRouter);
  app.use('/api/submissions', submissionRouter);
  app.use('/api/learning-materials', materialRouter);
  app.use('/api/results', resultRouter);
  app.use('/api/report-cards', reportCardRouter);
  app.use('/api/timetable', timetableRouter);
  app.use('/api/announcements', announcementRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/admin', adminRoutes);
  app.use('/api/finance', financeRoutes);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Error handler
  app.use('/api', (err, _req, res, _next) => {
    console.error('API Error:', err.message);
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  // Redirect bare root to the configured app base path so React Router matches immediately
  app.get('/', (_req, res) => {
    res.redirect(302, '/school-demo/');
  });

  // Vite dev middleware or production static build
  if (!env.IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/school-demo', express.static(distPath));
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Crestview Academy server running on http://0.0.0.0:${env.PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
