import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase } from './db.js';
import authRoutes from './routes/auth.js';
import friendRoutes from './routes/friends.js';
import ocrRoutes from './routes/ocr.js';
import statsRoutes from './routes/stats.js';
import aiRoadmapRoutes from './routes/aiRoadmap.js';
import notesRoutes from './routes/notes.js';
import mockExamsRoutes from './routes/mockExams.js';
import { setupArenaSocket } from './socket/arenaSocket.js';
import { setupClassroomSocket } from './socket/classroomSocket.js';

dotenv.config();
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] } });

app.set('io', io);
app.use(cors());
app.use(express.json({ limit: '15mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/ocr', ocrRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/roadmap', aiRoadmapRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/mock-exams', mockExamsRoutes);
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

setupArenaSocket(io);
setupClassroomSocket(io);
const PORT = process.env.PORT || 4000;
initDatabase().then(() => server.listen(PORT, () => console.log(`Port ${PORT} aktif`)));
