/**
 * DOSYA: server/src/routes/auth.js
 * AMAÇ: Kullanıcı kayıt, giriş, profil güncelleme ve roadmap ilerlemesini PostgreSQL'e kaydeder.
 */

import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';

const router = express.Router();

// Benzersiz davet kodu üretici (Örn: MESU-4821)
function generateInviteCode(name) {
  const prefix = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4).padEnd(4, 'X');
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${randomNum}`;
}

// KAYIT OL
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Bu e-posta adresi zaten kayıtlı.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const inviteCode = generateInviteCode(name);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, invite_code)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, invite_code, exam, track, avatar_url, funny_title, motto, roadmap`,
      [name.trim(), email.toLowerCase().trim(), passwordHash, inviteCode]
    );

    const user = result.rows[0];
    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kayıt sırasında sunucu hatası oluştu.' });
  }
});

// GİRİŞ YAP
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase().trim()]);
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Kullanıcı bulunamadı.' });

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) return res.status(400).json({ error: 'Hatalı şifre.' });

    delete user.password_hash;
    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: 'Giriş sırasında hata oluştu.' });
  }
});

// PROFİL & ROADMAP GÜNCELLEME
router.put('/profile/:id', async (req, res) => {
  const { id } = req.params;
  const { exam, track, avatar_url, funny_title, motto, roadmap } = req.body;
  try {
    const result = await pool.query(
      `UPDATE users SET
        exam = COALESCE($1, exam),
        track = COALESCE($2, track),
        avatar_url = COALESCE($3, avatar_url),
        funny_title = COALESCE($4, funny_title),
        motto = COALESCE($5, motto),
        roadmap = COALESCE($6, roadmap)
       WHERE id = $7
       RETURNING id, name, email, invite_code, exam, track, avatar_url, funny_title, motto, roadmap`,
      [
        exam,
        track,
        avatar_url,
        funny_title ? JSON.stringify(funny_title) : null,
        motto,
        roadmap ? JSON.stringify(roadmap) : null,
        id
      ]
    );
    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Profil güncellenemedi.' });
  }
});

export default router;