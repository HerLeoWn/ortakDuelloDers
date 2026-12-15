/**
 * DOSYA: server/src/routes/notes.js
 * AMAÇ: Düello sırasında öğrenilen soruların ve çözümlerin ders gruplarına göre
 *       kaydedilmesini, listelenmesini ve silinmesini yönetir.
 */

import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

// Kullanıcının tüm notlarını getir
router.get('/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      'SELECT * FROM study_notes WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    res.json({ notes: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Notlar alınamadı.' });
  }
});

// Yeni soru notu kaydet
router.post('/', async (req, res) => {
  const { userId, subjectGroup, topicTitle, questionText, correctAnswer, userNote, explainedBy } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO study_notes (user_id, subject_group, topic_title, question_text, correct_answer, user_note, explained_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [userId, subjectGroup, topicTitle, questionText, correctAnswer, userNote, explainedBy || 'Ortak Çalışma']
    );
    res.json({ note: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Not kaydedilemedi.' });
  }
});

// Not sil
router.delete('/:noteId', async (req, res) => {
  try {
    await pool.query('DELETE FROM study_notes WHERE id = $1', [req.params.noteId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Not silinemedi.' });
  }
});

export default router;