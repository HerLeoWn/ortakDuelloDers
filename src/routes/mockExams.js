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
    try {
      return JSON.parse(fixed);
    } catch {
      const items = [];
      const matches = slice.match(/\{[^{}]*\}/g) || [];
      for (const m of matches) {
        try {
          items.push(JSON.parse(m.replace(/,\s*}/g, '}')));
        } catch {}
      }
      if (items.length > 0) return items;
      throw new Error('AI yaniti gecerli JSON olarak okunamadi. Tekrar dene.');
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
  } catch (err) {
    res.status(500).json({ error: 'Deneme kayıtları alınamadı.' });
  }
});

router.post('/record', async (req, res) => {
  const { userId, title, examType, source = 'manual', durationMinutes = 0, subjects = [] } = req.body;
  try {
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalBlank = 0;

    const normalizedSubjects = subjects.map((s) => {
      const c = Math.max(0, Number(s.correct) || 0);
      const w = Math.max(0, Number(s.wrong) || 0);
      const b = Math.max(0, Number(s.blank) || 0);
      const net = Number((c - w / 4).toFixed(2));
      totalCorrect += c;
      totalWrong += w;
      totalBlank += b;
      return { name: s.name, correct: c, wrong: w, blank: b, net };
    });

    const totalNet = Number((totalCorrect - totalWrong / 4).toFixed(2));

    const result = await pool.query(
      `INSERT INTO mock_exams
       (user_id, title, exam_type, source, duration_minutes, subjects, total_correct, total_wrong, total_blank, total_net)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [userId, title, examType, source, durationMinutes, JSON.stringify(normalizedSubjects), totalCorrect, totalWrong, totalBlank, totalNet]
    );
    res.json({ exam: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Deneme kaydedilemedi.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM mock_exams WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Deneme silinemedi.' });
  }
});

router.post('/generate-ai', async (req, res) => {
  const { exam = 'KPSS', track = '', questionCount = 12 } = req.body;
  const count = Math.min(30, Math.max(4, Number(questionCount) || 12));
  const examLabel = track ? `${exam} (${track})` : exam;

  try {
    const prompt = `
Türkiye'deki "${examLabel}" sınavına uygun, gerçek sınav zorluğunda ${count} adet çoktan seçmeli deneme sorusu üret.
- Eğer YKS Eşit Ağırlık ise soruların yarısı TYT (Türkçe, Matematik, Sosyal), yarısı AYT (Edebiyat, Tarih-1, Matematik, Coğrafya-1) konularından olsun.
- Eğer YKS Sayısal ise TYT ve AYT (Matematik, Fizik, Kimya, Biyoloji) dengeli dağılsın.
- Eğer KPSS ise Genel Yetenek ve Genel Kültür dengeli dağılsın.
- Hiçbir yerde emoji kullanma. JSON stringlerinin içinde asla çift tırnak (") kullanma, vurgu için tek tırnak (') kullan.
- Sadece geçerli bir JSON dizisi döndür, başına veya sonuna açıklama yazma:
[{"section":"TYT","subject":"Türkçe","topic":"Paragraf","text":"Soru metni...","options":["A) ...","B) ...","C) ...","D) ...","E) ..."],"correctIndex":1,"explanation":"Kısa çözüm açıklaması"}]
`;

    const rawText = await generateUnifiedText({ prompt, jsonMode: true });
    const questions = parseJsonArray(rawText);
    if (!Array.isArray(questions) || questions.length === 0) {
      throw new Error('Geçersiz soru listesi döndü.');
    }

    res.json({
      title: `${examLabel} AI Karma Deneme (${questions.length} Soru)`,
      examType: examLabel,
      durationMinutes: Math.max(10, Math.round(questions.length * 1.5)),
      questions
    });
  } catch (err) {
    console.error('AI Deneme Hatası:', err?.message || err);
    res.status(500).json({ error: err?.message || 'AI deneme üretilemedi. Tekrar dene.' });
  }
});

export default router;
