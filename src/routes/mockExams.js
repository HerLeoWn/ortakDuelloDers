import express from 'express';
import { pool } from '../db.js';
import { generateUnifiedText } from '../utils/aiGateway.js';

const router = express.Router();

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

// Token tasarrufu: sadece soru + şıklar + correctIndex üretir (explanation istenmez)
router.post('/generate-ai', async (req, res) => {
  const { exam = 'KPSS', track = '', subject = 'Türkçe', questionCount = 10 } = req.body;
  const totalCount = Math.min(40, Math.max(4, Number(questionCount) || 10));
  const examLabel = track ? `${exam} (${track})` : exam;
  const cleanSubject = String(subject || 'Türkçe').trim();

  try {
    const batchSize = totalCount > 20 ? 20 : totalCount;
    const batches = [];
    for (let rem = totalCount; rem > 0; rem -= batchSize) {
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
    const allQuestions = results.flat().filter(Boolean);

    if (allQuestions.length === 0) throw new Error('Soru üretilemedi.');
    const trimmed = allQuestions.slice(0, totalCount);

    res.json({
      title: `${examLabel} - ${cleanSubject} Denemesi (${trimmed.length} Soru)`,
      examType: examLabel,
      subject: cleanSubject,
      durationMinutes: Math.max(10, Math.round(trimmed.length * 1.25)),
      questions: trimmed
    });
  } catch (err) {
    console.error('AI Deneme Hatası:', err?.message || err);
    res.status(500).json({ error: err?.message || 'AI deneme üretilemedi.' });
  }
});

// Sadece yanlış/boş yapılan tek soru için kısa AI çözümü (minimum token)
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
