import express from 'express';
import { generateUnifiedText } from '../utils/aiGateway.js';

const router = express.Router();

function parseJsonArray(rawText) {
  const cleaned = String(rawText || '')
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Geçerli JSON dizisi bulunamadı.');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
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
- Hiçbir yerde emoji kullanma.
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
