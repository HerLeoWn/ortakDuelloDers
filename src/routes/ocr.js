/**
 * DOSYA: server/src/routes/ocr.js
 * AMAÇ: Yüklenen soru bankası sayfalarını Gemini Vision ile tarar.
 *       API anahtarı hatası veya JSON ayrıştırma sorunu yaşanırsa sistemi kilitlemeden
 *       detaylı log basar ve güvenli yedek soru üreticisini devreye alır.
 */

import express from 'express';
import multer from 'multer';
import { GoogleGenerativeAI } from '@google/generative-ai';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // Sayfa başı 15MB limit
});

// Yedek soru oluşturucu (API Key yoksa veya kota/ağ hatası olursa oturumun kilitlenmesini önler)
function buildFallbackQuestions(ownerName, topicName, fileCount) {
  const count = Math.max(3, fileCount * 3);
  return Array.from({ length: count }).map((_, i) => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${i}`,
    sourceOwner: `${ownerName} Kitabından (Sayfa ${Math.floor(i / 3) + 1})`,
    subject: topicName,
    text: `[${topicName} • Soru #${i + 1}] Bir yazarın kalemi, yaşadığı toplumun nabzını tutmadığı sürece o eser sadece kağıt üzerinde kalmış soğuk harfler yığınından ibarettir. Bu parçada asıl vurgulanmak istenen düşünce aşağıdakilerden hangisidir?`,
    options: [
      'A) Edebi eserlerin dili sade ve anlaşılır olmalıdır.',
      'B) Kalıcı eserler, toplumun gerçeklerinden ve yaşamından beslenenlerdir.',
      'C) Yazarlar sadece kendi yaşadıkları olayları kaleme almalıdır.',
      'D) Okur kitlesi zamanla edebi zevklerini değiştirebilir.',
      'E) Toplumsal sorunları ele alan eserler her zaman beğenilir.'
    ],
    correctIndex: 1
  }));
}

router.post('/scan-pages', upload.array('pages', 15), async (req, res) => {
  const { ownerName = 'Öğrenci', topicName = 'Genel Tekrar' } = req.body;
  const files = req.files || [];

  if (files.length === 0) {
    return res.status(400).json({ error: 'Hiçbir test sayfası görseli alınamadı.' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (apiKey) {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

      const imageParts = files.map((file) => ({
        inlineData: {
          data: file.buffer.toString('base64'),
          mimeType: file.mimetype || 'image/jpeg'
        }
      }));

      const prompt = `
        Bu test sayfası görüntülerindeki tüm çoktan seçmeli soruları eksiksiz çıkar.
        Sadece geçerli bir JSON dizisi döndür. Markdown kod bloğu veya açıklama yazma.
        Format:
        [
          {
            "text": "Soru metni ve soru kökü",
            "options": ["A) ...", "B) ...", "C) ...", "D) ...", "E) ..."],
            "correctIndex": 0
          }
        ]
      `;

      const result = await model.generateContent([prompt, ...imageParts]);
      const rawText = result.response.text();

      // Metnin içindeki ilk '[' ile son ']' arasını güvenle ayıkla
      const startIdx = rawText.indexOf('[');
      const endIdx = rawText.lastIndexOf(']');
      if (startIdx === -1 || endIdx === -1) {
        throw new Error('Gemini yanıtında geçerli JSON dizisi bulunamadı: ' + rawText.slice(0, 120));
      }

      const parsedQuestions = JSON.parse(rawText.slice(startIdx, endIdx + 1));

      const formatted = parsedQuestions.map((q, idx) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
        sourceOwner: `${ownerName} Kitabından`,
        subject: topicName,
        text: q.text,
        options: Array.isArray(q.options) && q.options.length >= 4
          ? q.options
          : ['A) Şık A', 'B) Şık B', 'C) Şık C', 'D) Şık D', 'E) Şık E'],
        correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0
      }));

      return res.json({ questions: formatted, mode: 'ai_ocr' });
    }

    // GEMINI_API_KEY tanımlı değilse yedek tarayıcıyı döndür
    return res.json({
      questions: buildFallbackQuestions(ownerName, topicName, files.length),
      mode: 'fallback'
    });
  } catch (err) {
    console.error('OCR Tarama Detaylı Hata:', err?.message || err);
    // API anahtarı geçersizse bile kullanıcıyı 500 ile kilitleme, yedek modla devam ettir
    return res.json({
      questions: buildFallbackQuestions(ownerName, topicName, files.length),
      mode: 'fallback_after_error',
      warning: err?.message
    });
  }
});

export default router;