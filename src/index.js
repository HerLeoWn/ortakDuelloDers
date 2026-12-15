/**
 * DOSYA: server/src/index.js
 * AMAÇ: Express API rotalarını ve Socket.io gerçek zamanlı sunucusunu ayağa kaldırır.
 */

import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase } from './db.js';
import authRoutes from './routes/auth.js';
import friendRoutes from './routes/friends.js';
import ocrRoutes from './routes/ocr.js';
import { setupArenaSocket } from './socket/arenaSocket.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT'] }
});

app.use(cors());
app.use(express.json({ limit: '15mb' })); // Profil fotoğrafları için yüksek limit

// API Rotaları
app.use('/api/auth', authRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/ocr', ocrRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Biz Çalışıyoruz Backend Aktif' });
});

// Canlı Socket Bağlantıları
setupArenaSocket(io);

const PORT = process.env.PORT || 4000;

initDatabase().then(() => {
  server.listen(PORT, () => {
    console.log(`Sunucu ${PORT} portunda çalışıyor...`);
  });
});