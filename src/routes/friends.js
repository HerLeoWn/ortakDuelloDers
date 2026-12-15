/**
 * DOSYA: server/src/routes/friends.js
 * AMAÇ: Arkadaş listesini (müfredat/roadmap bilgileri dahil) getirir ve davet koduyla
 *       karşılıklı arkadaş ekler.
 */

import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

router.get('/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.exam, u.track, u.avatar_url, u.funny_title, u.invite_code, u.roadmap
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = $1`,
      [userId]
    );
    res.json({ friends: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Arkadaş listesi alınamadı.' });
  }
});

router.post('/add', async (req, res) => {
  const { userId, inviteCode } = req.body;
  try {
    const targetRes = await pool.query(
      'SELECT id, name, exam, track, avatar_url, funny_title, invite_code, roadmap FROM users WHERE invite_code = $1',
      [inviteCode.trim().toUpperCase()]
    );
    const target = targetRes.rows[0];

    if (!target) return res.status(404).json({ error: 'Bu davet koduna ait kullanıcı bulunamadı.' });
    if (target.id === Number(userId)) return res.status(400).json({ error: 'Kendini arkadaş olarak ekleyemezsin.' });

    await pool.query(
      `INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING`,
      [userId, target.id]
    );

    res.json({ friend: target });
  } catch (err) {
    res.status(500).json({ error: 'Arkadaş eklenirken hata oluştu.' });
  }
});

export default router;