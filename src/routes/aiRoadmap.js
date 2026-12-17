import express from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';

const router = express.Router();

router.post('/generate', async (req, res) => {
  const { exam, track = '' } = req.body;
  const examLabel = track ? `${exam} (${track})` : exam;

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return res.json({ roadmap: null, source: 'no_api_key' });

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
        maxOutputTokens: 8192
      }
    });

    const prompt = `
Türkiye "${examLabel}" sınavının güncel ÖSYM/MEB müfredatındaki TÜM oturumları, her dersi AYRI AYRI (dersleri birleştirme!) ve her dersin TÜM alt konularını eksiksiz çıkar.
- YKS ise category: "TYT" ve "AYT" (Dil ise "YDT"). TYT: Türkçe, Matematik, Geometri, Fizik, Kimya, Biyoloji, Tarih, Coğrafya, Felsefe, Din Kültürü. AYT: ${track || 'Sayısal'} alanına ait tüm dersler ayrı ayrı.
- KPSS ise category: "Genel Yetenek" ve "Genel Kültür". Türkçe, Matematik, Geometri, Tarih, Coğrafya, Vatandaşlık.
- DGS/ALES/LGS için tüm ilgili dersler ve tüm konular.
- Hiçbir yerde emoji kullanma.
- Sadece geçerli JSON dizisi döndür:
[{"id":"tyt-turkce","category":"TYT","subject":"Türkçe","topics":[{"id":"t1","title":"Sözcükte Anlam","status":"todo"}]}]
`;

    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(result.response.text());
    if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Boş müfredat');
    res.json({ roadmap: parsed, source: 'ai' });
  } catch (err) {
    console.error('AI Roadmap Hatası:', err?.message || err);
    res.json({ roadmap: null, source: 'fallback' });
  }
});

export default router;
