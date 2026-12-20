/**
 * DOSYA: server/src/routes/ocr.js
 * AMAÇ: Yüklenen test sayfalarından soruları, şıkları, doğru cevabı ve detaylı
 *       AI çözüm açıklamasını çıkarır. Ayrıca iki öğrenci de yanlış yaparsa
 *       anlık yapay zeka öğretmen açıklaması üretir.
 */

import express from 'express';
import multer from 'multer';
import { GoogleGenerativeAI } from '@google/generative-ai';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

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
    correctIndex: 1,
    explanation: 'Parçada yazarın yaşadığı toplumun nabzını tutması ve okurun kendi yaşamından izler bulması gerektiği vurgulanmaktadır. Bu nedenle doğru cevap B seçeneğidir.'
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
        Her soru için doğru şıkkın neden doğru olduğunu ve diğer şıkların neden elendiğini açıklayan kısa, öğretici bir "explanation" yaz.
        Sadece geçerli bir JSON dizisi döndür. Markdown kod bloğu veya açıklama yazma.
        Format:
        [
          {
            "text": "Soru metni ve soru kökü",
            "options": ["A) ...", "B) ...", "C) ...", "D) ...", "E) ..."],
            "correctIndex": 0,
            "explanation": "Doğru cevabın A olmasının nedeni..."
          }
        ]
      `;

      const result = await model.generateContent([prompt, ...imageParts]);
      const rawText = result.response.text();

      const startIdx = rawText.indexOf('[');
      const endIdx = rawText.lastIndexOf(']');
      if (startIdx === -1 || endIdx === -1) {
        throw new Error('Geçerli JSON dizisi bulunamadı.');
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
        correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
        explanation: q.explanation || 'Doğru şık metindeki ana düşünceyle doğrudan örtüşmektedir.'
      }));

      return res.json({ questions: formatted, mode: 'ai_ocr' });
    }

    return res.json({
      questions: buildFallbackQuestions(ownerName, topicName, files.length),
      mode: 'fallback'
    });
  } catch (err) {
    console.error('OCR Tarama Detaylı Hata:', err?.message || err);
    return res.json({
      questions: buildFallbackQuestions(ownerName, topicName, files.length),
      mode: 'fallback_after_error'
    });
  }
});

// İki öğrenci de soruyu yanlış yaparsa detaylı AI açıklaması üretir
router.post('/explain', async (req, res) => {
  const { questionText, options, correctOption, user1Choice, user2Choice } = req.body;
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.json({
        explanation: `Doğru cevap: ${correctOption}. İkiniz de bu soruda farklı çeldiricilere yöneldiniz. Soru kökündeki anahtar kelimelere odaklanarak şıkları tekrar eleyebilirsiniz.`
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
      İki öğrenci birlikte KPSS/YKS çalışırken bu soruyu ikisi de yanlış yaptı. Onlara samimi, net ve öğretici bir dille soruyu açıkla:
      Soru: ${questionText}
      Şıklar: ${options.join(' | ')}
      Doğru Cevap: ${correctOption}
      1. Öğrencinin Seçimi: ${user1Choice}
      2. Öğrencinin Seçimi: ${user2Choice}

      Lütfen:
      1) Doğru cevabın neden "${correctOption}" olduğunu adım adım anlat.
      2) İki öğrencinin seçtiği yanlış şıkların neden çeldirici olduğunu kısaca belirt.
      Maksimum 4-5 cümle olsun, doğrudan açıklamaya gir.
    `;

    const result = await model.generateContent(prompt);
    res.json({ explanation: result.response.text().trim() });
  } catch (err) {
    res.json({
      explanation: `Doğru cevap: ${correctOption}. Soru kökündeki temel yargıyı doğrudan karşılayan seçenek budur.`
    });
  }
});


// Konu başlığına göre opsiyonel olarak yapay zekadan çoktan seçmeli soru üretir
router.post('/generate', async (req, res) => {
  const { ownerName = 'Öğrenci', topicName = 'Genel Tekrar', count = 5 } = req.body || {};
  const safeCount = Math.max(1, Math.min(20, Number(count) || 5));

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (apiKey) {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

      const prompt = [
        "Türkiye KPSS/YKS düzeyinde \"" + topicName + "\" konusuyla ilgili tam " + safeCount + " adet özgün, kaliteli çoktan seçmeli soru üret.",
        "Her soru 5 şıklı (A, B, C, D, E) olsun, birbirinden farklı alt kazanımları ölçsün ve kısa, öğretici bir explanation içersin.",
        "Sadece geçerli bir JSON dizisi döndür. Markdown kod bloğu veya başka açıklama yazma.",
        "Format: [{\"text\":\"Soru metni\",\"options\":[\"A) ...\",\"B) ...\",\"C) ...\",\"D) ...\",\"E) ...\"],\"correctIndex\":0,\"explanation\":\"Açıklama\"}]"
      ].join("\n");

      const result = await model.generateContent(prompt);
      const rawText = result.response.text();
      const startIdx = rawText.indexOf('[');
      const endIdx = rawText.lastIndexOf(']');
      if (startIdx === -1 || endIdx === -1) throw new Error('Geçerli JSON dizisi bulunamadı.');

      const parsedQuestions = JSON.parse(rawText.slice(startIdx, endIdx + 1));
      const formatted = parsedQuestions.slice(0, safeCount).map((q, idx) => ({
        id: "ai-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) + "-" + idx,
        sourceOwner: "Yapay Zeka (" + ownerName + ")",
        subject: topicName,
        text: q.text,
        options: Array.isArray(q.options) && q.options.length >= 4 ? q.options : ['A) Şık A', 'B) Şık B', 'C) Şık C', 'D) Şık D', 'E) Şık E'],
        correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
        explanation: q.explanation || 'Doğru şık soru kökündeki temel yargıyla doğrudan örtüşmektedir.'
      }));

      return res.json({ questions: formatted, mode: 'ai_generated' });
    }

    return res.json({
      questions: buildFallbackQuestions(ownerName, topicName, Math.ceil(safeCount / 3)).slice(0, safeCount),
      mode: 'fallback'
    });
  } catch (err) {
    console.error('AI Soru Üretim Hatası:', err?.message || err);
    return res.json({
      questions: buildFallbackQuestions(ownerName, topicName, Math.ceil(safeCount / 3)).slice(0, safeCount),
      mode: 'fallback_after_error'
    });
  }
});

export default router;