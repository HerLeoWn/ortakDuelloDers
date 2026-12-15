/**
 * DOSYA: server/src/routes/aiRoadmap.js
 * AMAÇ: Seçilen sınava (KPSS, YKS, DGS, ALES, LGS) ve alana göre güncel müfredattaki
 *       tüm dersleri ve alt konuları yapay zeka ile eksiksiz oluşturur (Sıfır emoji).
 */

import express from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';

const router = express.Router();

router.post('/generate', async (req, res) => {
  const { exam, track = '' } = req.body;
  const examLabel = track ? `${exam} (${track})` : exam;

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.json({ roadmap: null, source: 'fallback' });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
      Türkiye'deki "${examLabel}" sınavının güncel ÖSYM / MEB müfredatındaki TÜM dersleri ve o derslerin altında çıkan TÜM konuları eksiksiz listele.
      Örnek yapı:
      - Türkçe dersi altında: Sözcükte Anlam, Cümlede Anlam, Paragrafta Anlam, Ses Bilgisi, Yazım Kuralları, Noktalama İşaretleri, Sözcük Türleri, Cümlenin Ögeleri, Anlatım Bozuklukları, Sözel Mantık...
      - Matematik, Tarih, Coğrafya, Vatandaşlık veya seçilen alana (Sayısal/EA/Sözel/Dil/LGS/DGS/ALES) ait diğer tüm dersler de aynı detayda olmalı.

      Kesin Kurallar:
      1) Hiçbir yerde EMOJİ kullanma.
      2) Sadece geçerli bir JSON dizisi döndür, markdown veya ekstra açıklama yazma.
      Format:
      [
        {
          "id": "ders-1",
          "category": "Genel Yetenek",
          "subject": "Türkçe",
          "topics": [
            { "id": "t-1-1", "title": "Sözcükte Anlam", "status": "todo" },
            { "id": "t-1-2", "title": "Cümlede Anlam", "status": "todo" },
            { "id": "t-1-3", "title": "Paragrafta Anlam", "status": "todo" }
          ]
        }
      ]
    `;

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const startIdx = rawText.indexOf('[');
    const endIdx = rawText.lastIndexOf(']');

    if (startIdx === -1 || endIdx === -1) {
      throw new Error('AI Roadmap JSON ayrıştırılamadı.');
    }

    const parsed = JSON.parse(rawText.slice(startIdx, endIdx + 1));
    res.json({ roadmap: parsed, source: 'ai' });
  } catch (err) {
    console.error('AI Roadmap Hatası:', err?.message || err);
    res.json({ roadmap: null, source: 'fallback' });
  }
});

export default router;