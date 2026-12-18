import express from 'express';
import { pool } from '../db.js';
import { generateUnifiedText } from '../utils/aiGateway.js';

const router = express.Router();

let poolTableReady = false;
async function ensureQuestionPoolTable() {
  if (poolTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ai_question_pool (
      id SERIAL PRIMARY KEY,
      exam_type TEXT NOT NULL,
      subject TEXT NOT NULL,
      topic TEXT DEFAULT '',
      question_text TEXT NOT NULL,
      options JSONB NOT NULL,
      correct_index INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  poolTableReady = true;
}

function parseJsonArray(rawText) {
  const cleaned = String(rawText || '')
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .replace(/[\u0000-\u0019]+/g, ' ')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  const slice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  try {
    return JSON.parse(slice);
  } catch {
    const fixed = slice.replace(/,\s*([}\]])/g, '$1');
    try { return JSON.parse(fixed); } catch {
      const items = [];
      for (const m of slice.match(/\{[^{}]*\}/g) || []) {
        try { items.push(JSON.parse(m.replace(/,\s*}/g, '}'))); } catch {}
      }
      if (items.length > 0) return items;
      throw new Error('AI yanıtı geçerli JSON olarak okunamadı.');
    }
  }
}

router.get('/:userId', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM mock_exams WHERE user_id = $1 ORDER BY taken_at DESC LIMIT 30',
      [req.params.userId]
    );
    res.json({ exams: result.rows });
  } catch {
    res.status(500).json({ error: 'Deneme kayıtları alınamadı.' });
  }
});

router.post('/record', async (req, res) => {
  const { userId, title, examType, source = 'manual', durationMinutes = 0, subjects = [] } = req.body;
  try {
    let tc = 0, tw = 0, tb = 0;
    const norm = subjects.map((s) => {
      const c = Math.max(0, Number(s.correct) || 0);
      const w = Math.max(0, Number(s.wrong) || 0);
      const b = Math.max(0, Number(s.blank) || 0);
      tc += c; tw += w; tb += b;
      return { name: s.name, correct: c, wrong: w, blank: b, net: Number((c - w / 4).toFixed(2)) };
    });
    const totalNet = Number((tc - tw / 4).toFixed(2));
    const result = await pool.query(
      `INSERT INTO mock_exams (user_id, title, exam_type, source, duration_minutes, subjects, total_correct, total_wrong, total_blank, total_net)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [userId, title, examType, source, durationMinutes, JSON.stringify(norm), tc, tw, tb, totalNet]
    );
    res.json({ exam: result.rows[0] });
  } catch {
    res.status(500).json({ error: 'Deneme kaydedilemedi.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM mock_exams WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Deneme silinemedi.' });
  }
});

router.post('/generate-ai', async (req, res) => {
  const { exam = 'KPSS', track = '', subject = 'Türkçe', questionCount = 10, forceFresh = false } = req.body;
  const totalCount = Math.min(40, Math.max(4, Number(questionCount) || 10));
  const examLabel = track ? `${exam} (${track})` : exam;
  const cleanSubject = String(subject || 'Türkçe').trim();

  try {
    await ensureQuestionPoolTable();

    let cached = [];
    if (!forceFresh) {
      const qRes = await pool.query(
        `SELECT id, subject, topic, question_text AS text, options, correct_index AS "correctIndex"
         FROM ai_question_pool
         WHERE LOWER(exam_type) = LOWER($1) AND LOWER(subject) = LOWER($2)
         ORDER BY RANDOM()
         LIMIT $3`,
        [examLabel, cleanSubject, totalCount]
      );
      cached = qRes.rows || [];
    }

    const needCount = Math.max(0, totalCount - cached.length);
    let generated = [];

    if (needCount > 0) {
      const batchSize = needCount > 20 ? 20 : needCount;
      const batches = [];
      for (let rem = needCount; rem > 0; rem -= batchSize) {
        batches.push(Math.min(batchSize, rem));
      }

      const results = await Promise.all(
        batches.map(async (n) => {
          const prompt = `Türkiye "${examLabel}" sınavı için SADECE "${cleanSubject}" dersinden ${n} adet özgün çoktan seçmeli soru üret.
- Diğer derslerden soru ekleme, hepsi "${cleanSubject}" olsun.
- Emoji kullanma, metin içinde çift tırnak yerine tek tırnak kullan.
- 'Altı çizili sözcük/cümle' veya 'numaralanmış' gibi ifadeler kullanırsan ilgili kısmı mutlaka <u>...</u> etiketiyle işaretle; işaretlemiyorsan bu ifadeleri kullanma.
- Token tasarrufu için çözüm açıklaması (explanation) YAZMA.
- Sadece geçerli JSON dizisi döndür:
[{"subject":"${cleanSubject}","topic":"Alt konu","text":"Soru metni","options":["A) ...","B) ...","C) ...","D) ...","E) ..."],"correctIndex":0}]`;
          const rawText = await generateUnifiedText({ prompt, jsonMode: true });
          return parseJsonArray(rawText);
        })
      );

      generated = results
        .flat()
        .filter((q) => q && q.text && Array.isArray(q.options) && q.options.length >= 4);

      // Yeni üretilen soruları havuza kaydet (bir sonraki istekte 0 token)
      for (const q of generated) {
        await pool.query(
          `INSERT INTO ai_question_pool (exam_type, subject, topic, question_text, options, correct_index)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            examLabel,
            cleanSubject,
            String(q.topic || ''),
            String(q.text),
            JSON.stringify(q.options),
            Number(q.correctIndex) || 0
          ]
        ).catch(() => {});
      }
    }

    const combined = [...cached, ...generated].slice(0, totalCount);
    if (combined.length === 0) throw new Error('Soru üretilemedi.');

    const source = cached.length >= totalCount ? 'cache' : cached.length > 0 ? 'mixed' : 'ai';

    res.json({
      title: `${examLabel} - ${cleanSubject} Denemesi (${combined.length} Soru)`,
      examType: examLabel,
      subject: cleanSubject,
      source,
      cachedCount: cached.length,
      durationMinutes: Math.max(10, Math.round(combined.length * 1.25)),
      questions: combined
    });
  } catch (err) {
    console.error('AI Deneme Hatası:', err?.message || err);
    res.status(500).json({ error: err?.message || 'AI deneme üretilemedi.' });
  }
});

router.post('/explain-wrong', async (req, res) => {
  const { text, options = [], correctIndex = 0, userChoiceIndex } = req.body;
  try {
    const correctOpt = options[correctIndex] || '';
    const userOpt = userChoiceIndex !== undefined ? options[userChoiceIndex] : 'Boş bırakıldı';
    const prompt = `Soru: ${text}
Şıklar: ${options.join(' | ')}
Doğru cevap: ${correctOpt}
Öğrencinin cevabı: ${userOpt}
Neden doğru cevabın bu olduğunu ve öğrencinin neden yanıldığını en fazla 3 kısa cümlede, sade Türkçe ile açıkla. Emoji kullanma.`;

    const explanation = await generateUnifiedText({ prompt, jsonMode: false });
    res.json({ explanation: String(explanation || '').trim() });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Açıklama alınamadı.' });
  }
});

export default router;
