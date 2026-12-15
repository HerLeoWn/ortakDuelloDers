/**
 * DOSYA: server/src/routes/stats.js
 * AMAÇ: Tamamlanan ortak düelloları kaydeder, kullanıcıların toplam soru/doğru/tuval
 *       istatistiklerini ve geçmiş düello listesini döndürür.
 */

import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

// Kullanıcının geçmiş düellolarını ve güncel istatistiklerini getir
router.get('/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    const userRes = await pool.query(
      'SELECT streak_days, total_solved, total_correct, canvas_used_count FROM users WHERE id = $1',
      [userId]
    );
    const historyRes = await pool.query(
      `SELECT d.*, u1.name AS player1_name, u2.name AS player2_name
       FROM duel_history d
       JOIN users u1 ON u1.id = d.player1_id
       JOIN users u2 ON u2.id = d.player2_id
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
    await pool.query(
      `INSERT INTO duel_history (player1_id, player2_id, topic_name, player1_score, player2_score, total_questions)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [player1Id, player2Id, topicName, player1Score, player2Score, totalQuestions]
    );

    await pool.query(
      `UPDATE users SET
        total_solved = total_solved + $1,
        total_correct = total_correct + $2,
        canvas_used_count = canvas_used_count + $3
       WHERE id = $4`,
      [totalQuestions, player1Score, p1CanvasUsed ? 1 : 0, player1Id]
    );

    await pool.query(
      `UPDATE users SET
        total_solved = total_solved + $1,
        total_correct = total_correct + $2,
        canvas_used_count = canvas_used_count + $3
       WHERE id = $4`,
      [totalQuestions, player2Score, p2CanvasUsed ? 1 : 0, player2Id]
    );

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Düello skoru kaydedilemedi.' });
  }
});

export default router;