/**
 * DOSYA: server/src/routes/friends.js
 * AMAÇ: Benzersiz davet kodu (Örn: MESU-4821) üzerinden iki kullanıcıyı
 *       karşılıklı olarak arkadaş listesine ekler.
 */

import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

// ARKADAŞ LİSTESİNİ GETİR
router.get('/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.exam, u.track, u.avatar_url, u.funny_title, u.invite_code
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

// DAVET KODU İLE KARŞILIKLI ARKADAŞ EKLE
router.post('/add', async (req, res) => {
  const { userId, inviteCode } = req.body;
  try {
    const targetRes = await pool.query(
      'SELECT id, name, exam, track, avatar_url, funny_title, invite_code FROM users WHERE invite_code = $1',
      [inviteCode.trim().toUpperCase()]
    );
    const target = targetRes.rows[0];

    if (!target) return res.status(404).json({ error: 'Bu davet koduna ait kullanıcı bulunamadı.' });
    if (target.id === Number(userId)) return res.status(400).json({ error: 'Kendini arkadaş olarak ekleyemezsin.' });

    // İki yönlü arkadaşlık kaydı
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