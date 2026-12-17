import express from 'express';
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
    return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1'));
  }
}

function normalizeRoadmap(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item, i) => {
      const subject = String(
        item.subject || item.ders || item.name || item.title || item.course || ''
      ).trim();
      if (!subject) return null;

      const category = String(
        item.category || item.oturum || item.session || item.group || 'Genel'
      ).trim();

      const rawTopics = item.topics || item.konular || item.subtopics || item.items || [];
      const topics = (Array.isArray(rawTopics) ? rawTopics : [])
        .map((t, j) => {
          const title = typeof t === 'string'
            ? t.trim()
            : String(t?.title || t?.name || t?.konu || t?.topic || '').trim();
          if (!title) return null;
          return {
            id: String(t?.id || `t-${i}-${j}`),
            title,
            status: ['todo', 'studying', 'done'].includes(t?.status) ? t.status : 'todo'
          };
        })
        .filter(Boolean);

      return {
        id: String(item.id || `c-${i}`),
        category,
        subject,
        topics
      };
    })
    .filter((c) => c && c.subject && c.topics.length > 0);
}

router.post('/generate', async (req, res) => {
  const { exam, track = '' } = req.body;
  const examLabel = track ? `${exam} (${track})` : exam;

  try {
    const prompt = `Türkiye "${examLabel}" sınavının güncel müfredatındaki dersleri AYRI AYRI ve alt konularıyla çıkar.
- YKS: category "TYT" ve "AYT" (Dil ise "YDT"). ${track || ''} alanına uygun dersler.
- KPSS: category "Genel Yetenek" (Türkçe, Matematik, Geometri) ve "Genel Kültür" (Tarih, Coğrafya, Vatandaşlık).
- Emoji kullanma, metin içinde çift tırnak kullanma.
- Sadece tam olarak şu anahtarlarla geçerli JSON dizisi döndür:
[{"id":"gy-turkce","category":"Genel Yetenek","subject":"Türkçe","topics":[{"id":"t1","title":"Sözcükte Anlam","status":"todo"}]}]`;

    const rawText = await generateUnifiedText({ prompt, jsonMode: true });
    const parsed = parseJsonArray(rawText);
    const roadmap = normalizeRoadmap(parsed);
    if (roadmap.length === 0) throw new Error('Boş veya hatalı müfredat');
    res.json({ roadmap, source: 'ai' });
  } catch (err) {
    console.error('AI Roadmap Hatası:', err?.message || err);
    res.json({ roadmap: null, source: 'fallback' });
  }
});

export default router;
