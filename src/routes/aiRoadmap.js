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

router.post('/generate', async (req, res) => {
  const { exam, track = '' } = req.body;
  const examLabel = track ? `${exam} (${track})` : exam;

  try {
    const prompt = `
Türkiye "${examLabel}" sınavının güncel ÖSYM/MEB müfredatındaki TÜM oturumları, her dersi AYRI AYRI (dersleri birleştirme!) ve her dersin TÜM alt konularını eksiksiz çıkar.
- YKS ise category: "TYT" ve "AYT" (Dil ise "YDT"). TYT: Türkçe, Matematik, Geometri, Fizik, Kimya, Biyoloji, Tarih, Coğrafya, Felsefe, Din Kültürü. AYT: ${track || 'Sayısal'} alanına ait tüm dersler ayrı ayrı.
- KPSS ise category: "Genel Yetenek" ve "Genel Kültür". Türkçe, Matematik, Geometri, Tarih, Coğrafya, Vatandaşlık.
- DGS/ALES/LGS için tüm ilgili dersler ve tüm konular.
- Hiçbir yerde emoji kullanma. JSON stringlerinin içinde asla çift tırnak (") kullanma, vurgu için tek tırnak (') kullan.
- Sadece geçerli JSON dizisi döndür, başına veya sonuna açıklama yazma:
[{"id":"tyt-turkce","category":"TYT","subject":"Türkçe","topics":[{"id":"t1","title":"Sözcükte Anlam","status":"todo"}]}]
`;

    const rawText = await generateUnifiedText({ prompt, jsonMode: true });
    const parsed = parseJsonArray(rawText);
    if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Boş müfredat');
    res.json({ roadmap: parsed, source: 'ai' });
  } catch (err) {
    console.error('AI Roadmap Hatası:', err?.message || err);
    res.json({ roadmap: null, source: 'fallback' });
  }
});

export default router;
