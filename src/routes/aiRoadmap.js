/**
 * DOSYA: server/src/routes/aiRoadmap.js
 * AMAÇ: Google AI Studio (Gemini) API kullanarak seçilen sınavın (YKS, KPSS, DGS, ALES, LGS)
 *       oturumlarını (TYT / AYT / GY / GK), her bir dersini ayrı ayrı (Fizik, Kimya, Biyoloji vb.)
 *       ve her dersin alt konularını eksiksiz JSON formatında oluşturur.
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
      console.warn('GEMINI_API_KEY bulunamadı, yerel müfredat kullanılacak.');
      return res.json({ roadmap: null, source: 'no_api_key' });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      }
    });

    const prompt = `
      Türkiye'deki "${examLabel}" sınavının güncel ÖSYM / MEB müfredatındaki TÜM oturumları, her oturumdaki TÜM dersleri AYRI AYRI ve her dersin altındaki TÜM sınav konularını eksiksiz oluştur.

      ÖNEMLİ YAPISAL KURALLAR:
      1. Dersleri asla birleştirme! Fizik, Kimya, Biyoloji, Tarih, Coğrafya, Felsefe, Din Kültürü, Türkçe, Matematik, Edebiyat her biri AYRI bir ders nesnesi olmalı.
      2. Eğer sınav YKS ise:
         - "category" değeri "TYT" olan dersler: TYT Türkçe, TYT Matematik, TYT Geometri, TYT Fizik, TYT Kimya, TYT Biyoloji, TYT Tarih, TYT Coğrafya, TYT Felsefe, TYT Din Kültürü.
         - "category" değeri "AYT" olan dersler: Seçilen alana (${track || 'Sayısal'}) uygun AYT dersleri (örneğin Sayısal ise AYT Matematik, AYT Geometri, AYT Fizik, AYT Kimya, AYT Biyoloji; Eşit Ağırlık ise AYT Matematik, AYT Edebiyat, AYT Tarih-1, AYT Coğrafya-1; Sözel ise AYT Edebiyat, AYT Tarih-1, AYT Tarih-2, AYT Coğrafya-1, AYT Coğrafya-2, AYT Felsefe Grubu, AYT Din).
      3. Eğer sınav KPSS ise "category" değerleri "Genel Yetenek" ve "Genel Kültür" olsun; dersler Türkçe, Matematik, Geometri, Tarih, Coğrafya, Vatandaşlık şeklinde ayrı ayrı olsun.
      4. Her dersin "topics" dizisinde o dersten sınavda çıkan TÜM gerçek konular (en az 8-15 konu) yer alsın.
      5. Hiçbir yerde EMOJİ kullanma.

      Döndüreceğin JSON formatı birebir şu şemada bir dizi olmalı:
      [
        {
          "id": "tyt-turkce",
          "category": "TYT",
          "subject": "Türkçe",
          "topics": [
            { "id": "tyt-tr-1", "title": "Sözcükte Anlam", "status": "todo" },
            { "id": "tyt-tr-2", "title": "Cümlede Anlam", "status": "todo" },
            { "id": "tyt-tr-3", "title": "Paragrafta Anlam", "status": "todo" }
          ]
        }
      ]
    `;

    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(result.response.text());

    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('AI boş müfredat döndürdü.');
    }

    res.json({ roadmap: parsed, source: 'ai' });
  } catch (err) {
    console.error('AI Roadmap Üretim Hatası:', err?.message || err);
    res.json({ roadmap: null, source: 'fallback', error: err?.message });
  }
});

export default router;