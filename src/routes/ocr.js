/**
 * DOSYA: server/src/routes/ocr.js
 * AMAÇ: Kullanıcıların yüklediği soru bankası sayfası fotoğraflarını Gemini Vision ile
 *       tarayıp soru metni, 5 şık ve doğru cevap indeksine dönüştürür.
 */

import express from 'express';
import multer from 'multer';
import { GoogleGenerativeAI } from '@google/generative-ai';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post('/scan-pages', upload.array('pages', 10), async (req, res) => {
  const { ownerName, topicName } = req.body;
  const files = req.files || [];

  try {
    // Eğer GEMINI_API_KEY tanımlıysa gerçek sayfaları AI ile oku
    if (process.env.GEMINI_API_KEY && files.length > 0) {
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

      const imageParts = files.map((file) => ({
        inlineData: {
          data: file.buffer.toString('base64'),
          mimeType: file.mimetype
        }
      }));

      const prompt = `
        Bu test sayfası görüntülerindeki tüm çoktan seçmeli soruları eksiksiz çıkar.
        Sadece geçerli bir JSON dizisi döndür, başka hiçbir açıklama veya markdown ekleme.
        Format:
        [
          {
            "text": "Soru metni ve soru kökü",
            "options": ["A) ...", "B) ...", "C) ...", "D) ...", "E) ..."],
            "correctIndex": 0
          }
        ]
        Not: Eğer cevap anahtarı sayfada yoksa soruyu kendin çözüp doğru şıkkın indeksini (0-4) yaz.
      `;

      const result = await model.generateContent([prompt, ...imageParts]);
      const rawText = result.response.text().replace(/```json|```/g, '').trim();
      const parsedQuestions = JSON.parse(rawText);

      const formatted = parsedQuestions.map((q, idx) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
        sourceOwner: `${ownerName} Kitabından`,
        subject: topicName,
        text: q.text,
        options: q.options,
        correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0
      }));

      return res.json({ questions: formatted });
    }

    // API Key henüz girilmediyse test amaçlı dinamik örnek sorular üret
    const fallbackQuestions = Array.from({ length: 5 }).map((_, i) => ({
      id: `${Date.now()}-${i}`,
      sourceOwner: `${ownerName} Kitabından (Sayfa ${i + 1})`,
      subject: topicName,
      text: `[${topicName} - Örnek Tarama #${i + 1}] Aşağıdakilerden hangisi bu parçada vurgulanan temel düşünceyi en doğru şekilde özetler?`,
      options: [
        'A) Plansız ilerlemek başarıyı geciktirir.',
        'B) Süreklilik ve sistemli çalışma kalıcı öğrenmeyi sağlar.',
        'C) Tek bir kaynağa bağlı kalmak yeterlidir.',
        'D) Hızlı okumak anlamayı her zaman artırır.',
        'E) Zor sorular sınavda belirleyici değildir.'
      ],
      correctIndex: 1
    }));

    res.json({ questions: fallbackQuestions });
  } catch (err) {
    console.error('OCR Tarama Hatası:', err);
    res.status(500).json({ error: 'Sayfalar taranırken bir hata oluştu.' });
  }
});

export default router;