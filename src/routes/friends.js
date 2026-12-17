import express from 'express';
import { pool } from '../db.js';
import { onlineUsers } from '../socket/arenaSocket.js';

const router = express.Router();

router.get('/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    const friendsRes = await pool.query(
      `SELECT u.id, u.name, u.exam, u.track, u.avatar_url, u.funny_title, u.invite_code, u.roadmap
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = $1 AND f.status = 'accepted'`,
      [userId]
    );
    const incomingRes = await pool.query(
      `SELECT f.id AS request_id, u.id, u.name, u.exam, u.track, u.avatar_url, u.invite_code
       FROM friendships f
       JOIN users u ON u.id = f.user_id
       WHERE f.friend_id = $1 AND f.status = 'pending'`,
      [userId]
    );
    const outgoingRes = await pool.query(
      `SELECT f.id AS request_id, u.id, u.name, u.exam, u.track, u.invite_code
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = $1 AND f.status = 'pending'`,
      [userId]
    );
    res.json({
      friends: friendsRes.rows,
      incomingRequests: incomingRes.rows,
      outgoingRequests: outgoingRes.rows
    });
  } catch (err) {
    res.status(500).json({ error: 'Arkadaş verileri alınamadı.' });
  }
});

router.post('/add', async (req, res) => {
  const { userId, inviteCode } = req.body;
  try {
    const senderRes = await pool.query('SELECT id, name FROM users WHERE id = $1', [userId]);
    const sender = senderRes.rows[0];
    const targetRes = await pool.query(
      'SELECT id, name, exam, track, invite_code FROM users WHERE invite_code = $1',
      [inviteCode.trim().toUpperCase()]
    );
    const target = targetRes.rows[0];

    if (!target) return res.status(404).json({ error: 'Bu davet koduna ait kullanıcı bulunamadı.' });
    if (target.id === Number(userId)) return res.status(400).json({ error: 'Kendine istek gönderemezsin.' });

    const existing = await pool.query(
      `SELECT status FROM friendships WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)`,
      [userId, target.id]
    );
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Zaten arkadaşsınız veya bekleyen bir istek var.' });
    }

    await pool.query(
      `INSERT INTO friendships (user_id, friend_id, status) VALUES ($1, $2, 'pending')`,
      [userId, target.id]
    );

    const io = req.app.get('io');
    const targetSocket = onlineUsers.get(String(target.id));
    if (io && targetSocket) {
      io.to(targetSocket).emit('friend_request_received', {
        fromUser: sender
      });
    }

    res.json({ pendingTarget: target });
  } catch (err) {
    res.status(500).json({ error: 'İstek gönderilirken hata oluştu.' });
  }
});

router.post('/respond', async (req, res) => {
  const { userId, requesterId, action } = req.body;
  try {
    if (action === 'accept') {
      await pool.query(
        `UPDATE friendships SET status = 'accepted' WHERE user_id = $1 AND friend_id = $2`,
        [requesterId, userId]
      );
      await pool.query(
        `INSERT INTO friendships (user_id, friend_id, status) VALUES ($1, $2, 'accepted')
         ON CONFLICT (user_id, friend_id) DO UPDATE SET status = 'accepted'`,
        [userId, requesterId]
      );

      const acceptorRes = await pool.query('SELECT id, name FROM users WHERE id = $1', [userId]);
      const io = req.app.get('io');
      const requesterSocket = onlineUsers.get(String(requesterId));
      if (io && requesterSocket && acceptorRes.rows[0]) {
        io.to(requesterSocket).emit('friend_request_accepted', {
          friend: acceptorRes.rows[0]
        });
      }
      return res.json({ status: 'accepted' });
    } else {
      await pool.query(
        `DELETE FROM friendships WHERE user_id = $1 AND friend_id = $2 AND status = 'pending'`,
        [requesterId, userId]
      );
      return res.json({ status: 'rejected' });
    }
  } catch (err) {
    res.status(500).json({ error: 'İstek yanıtlanamadı.' });
  }
});

export default router;
