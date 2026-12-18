/**
- DOSYA: server/src/routes/stats.js
- AMAÇ: Tamamlanan ortak düelloları kaydeder, kullanıcıların toplam soru/doğru/tuval
-       istatistiklerini ve geçmiş düello listesini döndürür.
 */

import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

let statsSchemaReady = false;
async function ensureStatsSchema() {
  if (statsSchemaReady) return;

  await pool.query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS streak_days INTEGER DEFAULT 1,
      ADD COLUMN IF NOT EXISTS total_solved INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS total_correct INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS canvas_used_count INTEGER DEFAULT 0
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS duel_history (
      id SERIAL PRIMARY KEY,
      player1_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      player2_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      topic_name TEXT,
      player1_score INTEGER DEFAULT 0,
      player2_score INTEGER DEFAULT 0,
      total_questions INTEGER DEFAULT 0,
      played_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  statsSchemaReady = true;
}

// Kullanıcının geçmiş düellolarını ve güncel istatistiklerini getir
router.get('/:userId', async (req, res) => {
  const { userId } = req.params;
  if (!/^\d+$/.test(String(userId))) {
    return res.status(400).json({ error: 'Geçersiz kullanıcı ID.' });
  }

  try {
    await ensureStatsSchema();

    const userRes = await pool.query(
      `SELECT
        COALESCE(streak_days, 1) AS streak_days,
        COALESCE(total_solved, 0) AS total_solved,
        COALESCE(total_correct, 0) AS total_correct,
        COALESCE(canvas_used_count, 0) AS canvas_used_count
       FROM users WHERE id = $1`,
      [userId]
    );

    const historyRes = await pool.query(
      `SELECT d.*,
              COALESCE(u1.name, 'Oyuncu 1') AS player1_name,
              COALESCE(u2.name, 'Oyuncu 2') AS player2_name
       FROM duel_history d
       LEFT JOIN users u1 ON u1.id = d.player1_id
       LEFT JOIN users u2 ON u2.id = d.player2_id
       WHERE d.player1_id = $1 OR d.player2_id = $1
       ORDER BY d.played_at DESC
       LIMIT 15`,
      [userId]
    );

    res.json({
      stats: userRes.rows[0] || { streak_days: 1, total_solved: 0, total_correct: 0, canvas_used_count: 0 },
      history: historyRes.rows
    });
  } catch (err) {
    console.error('Stats GET error:', err?.message || err);
    res.status(500).json({ error: 'İstatistikler alınamadı.' });
  }
});

// Düello bitiminde skorları ve rozet sayaçlarını güncelle
router.post('/record-duel', async (req, res) => {
  const {
    player1Id, player2Id, topicName,
    player1Score, player2Score, totalQuestions,
    p1CanvasUsed, p2CanvasUsed
  } = req.body;

  try {
    await ensureStatsSchema();

    await pool.query(
      `INSERT INTO duel_history (player1_id, player2_id, topic_name, player1_score, player2_score, total_questions)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [player1Id, player2Id, topicName, player1Score, player2Score, totalQuestions]
    );

    await pool.query(
      `UPDATE users SET
        total_solved = COALESCE(total_solved, 0) + $1,
        total_correct = COALESCE(total_correct, 0) + $2,
        canvas_used_count = COALESCE(canvas_used_count, 0) + $3
       WHERE id = $4`,
      [totalQuestions, player1Score, p1CanvasUsed ? 1 : 0, player1Id]
    );

    await pool.query(
      `UPDATE users SET
        total_solved = COALESCE(total_solved, 0) + $1,
        total_correct = COALESCE(total_correct, 0) + $2,
        canvas_used_count = COALESCE(canvas_used_count, 0) + $3
       WHERE id = $4`,
      [totalQuestions, player2Score, p2CanvasUsed ? 1 : 0, player2Id]
    );

    res.json({ success: true });
  } catch (err) {
    console.error('Stats record-duel error:', err?.message || err);
    res.status(500).json({ error: 'Düello skoru kaydedilemedi.' });
  }
});

export default router;
