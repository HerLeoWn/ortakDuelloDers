import express from 'express';
import { getOfficialRoadmap } from '../data/otherCurricula.js';
import { generateUnifiedText } from '../utils/aiGateway.js';

const router = express.Router();

router.post('/generate', async (req, res) => {
  const { exam, track = '' } = req.body;

  // 1) Doğrulanmış resmi müfredat varsa anında ve eksiksiz döndür (0 token)
  const official = getOfficialRoadmap(exam, track);
  if (official && official.length > 0) {
    return res.json({ roadmap: official, source: 'official' });
  }

  // 2) Listede olmayan özel bir sınav girilirse AI'dan iste
  try {
    const examLabel = track ? `${exam} (${track})` : exam;
    const prompt = `Türkiye "${examLabel}" sınavının güncel derslerini ve alt konularını çıkar. Emoji kullanma.
Sadece geçerli JSON dizisi döndür:
[{"id":"d1","category":"Genel","subject":"Ders Adı","topics":[{"id":"t1","title":"Konu Adı","status":"todo"}]}]`;
    const rawText = await generateUnifiedText({ prompt, jsonMode: true });
    const cleaned = String(rawText || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    res.json({ roadmap: parsed, source: 'ai' });
  } catch (err) {
    console.error('AI Roadmap Hatası:', err?.message || err);
    res.json({ roadmap: null, source: 'fallback' });
  }
});

export default router;
