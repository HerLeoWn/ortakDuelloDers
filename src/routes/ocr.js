import express from 'express';
import multer from 'multer';
import { GoogleGenerativeAI } from '@google/generative-ai';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

const FALLBACK_BANK = [
  {
    stem: 'Aşağıdaki cümlelerin hangisinde bir kavramın temel özelliğini doğrudan vurgulayan nesnel bir yargı vardır?',
    options: [
      'A) Bu konu sınavlarda öğrencilerin en çok sevdiği bölümlerden biridir.',
      'B) Metin, üç ana başlık ve on iki alt maddeden oluşmaktadır.',
      'C) Yazarın anlatımı okuru ilk cümleden itibaren büyülüyor.',
      'D) Bu yöntemle çalışmak her zaman daha keyifli sonuçlar verir.',
      'E) Konuyu en anlaşılır şekilde özetleyen kaynak kesinlikle budur.'
    ],
    correctIndex: 1,
    explanation: 'B seçeneği kişisel görüş içermez, sayılabilir ve doğrulanabilir bir bilgi verdiği için nesneldir.'
  },
  {
    stem: 'Bir parçada anlatımın akıcılığını sağlamak için aşağıdakilerden hangisi öncelikle yapılmalıdır?',
    options: [
      'A) Tüm cümleleri olabildiğince uzun tutmak',
      'B) Aynı kelimeleri her cümlede tekrar etmek',
      'C) Düşünceleri mantıksal bir sıralama ve uygun geçiş ifadeleriyle bağlamak',
      'D) Yalnızca yabancı kökenli terimler kullanmak',
      'E) Ana düşünceyi metnin hiçbir yerinde hissettirmemek'
    ],
    correctIndex: 2,
    explanation: 'Akıcılık ve bağdaşıklık, düşüncelerin mantıklı sırayla ve doğru bağlaç/geçiş ifadeleriyle kurulmasıyla sağlanır.'
  },
  {
    stem: 'Aşağıdakilerden hangisi bir konuyu öğrenirken kalıcılığı en çok artıran yöntemlerden biridir?',
    options: [
      'A) Konuyu yalnızca bir kez sessizce okuyup bırakmak',
      'B) Başkasına kendi cümleleriyle anlatıp ardından soru çözmek',
      'C) Tüm sayfaları hiç durmadan altını çizerek geçmek',
      'D) Soru çözerken doğru cevaba bakıp nedeni incelememek',
      'E) Sadece ezberlenecek başlıkları listelemek'
    ],
    correctIndex: 1,
    explanation: 'Kendi cümleleriyle anlatma ve uygulama (soru çözme) aktif öğrenme sağladığı için kalıcılığı artırır.'
  },
  {
    stem: 'Verilen bir problem ya da soru kökünde "öncelikle / asıl / en temel" gibi ifadeler yer aldığında nasıl hareket edilmelidir?',
    options: [
      'A) Metinde geçen ilk ayrıntı doğrudan doğru cevap kabul edilmelidir.',
      'B) Yalnızca şıklardaki en uzun seçenek işaretlenmelidir.',
      'C) Yardımcı fikirler elenip tüm parçayı kapsayan ana yargıya odaklanılmalıdır.',
      'D) Soru kökü okunmadan son cümleye bakılmalıdır.',
      'E) Metinde hiç geçmeyen genel bilgiler tercih edilmelidir.'
    ],
    correctIndex: 2,
    explanation: 'Vurgulu soru kökleri yardımcı düşünceleri değil, parçanın bütününe hâkim olan temel yargıyı ister.'
  },
  {
    stem: 'Bir metinde veya anlatımda çelişki oluşmasını önlemek için aşağıdakilerden hangisine dikkat edilmelidir?',
    options: [
      'A) Başlangıçta kurulan temel ilkeyle sonuç yargısının tutarlı olmasına',
      'B) Her paragrafta farklı bir konu başlığı açılmasına',
      'C) Kavramların anlamını sürekli değiştirmeye',
      'D) Örneklerle kuralın birbirinden bağımsız olmasına',
      'E) Gereksiz dolaylı anlatımlara yer vermeye'
    ],
    correctIndex: 0,
    explanation: 'Tutarlılık, ileri sürülen iddia ile örnekler ve sonuç yargısı arasında uyum olmasını gerektirir.'
  },
  {
    stem: 'Aşağıdaki yaklaşımlardan hangisi hatalı çözülen bir sorudan en yüksek verimi almayı sağlar?',
    options: [
      'A) Yanlış yapılan soruyu hemen kapatıp yenisine geçmek',
      'B) Sadece doğru şıkkın harfini not etmek',
      'C) Yanlış yapılan şıkkın neden çeldirici olduğunu ve doğru kuralı incelemek',
      'D) Aynı konuyla ilgili bir daha soru çözmemek',
      'E) Süre tutmadan rastgele şık işaretlemek'
    ],
    correctIndex: 2,
    explanation: 'Çeldiricinin neden yanlış olduğunu görmek aynı hatanın tekrarlanmasını engeller.'
  }
];

function buildFallbackQuestions(ownerName, topicName, countOrFiles, excludeTexts = []) {
  const count = Math.max(1, Math.min(20, Number(countOrFiles) || 5));
  const excludedSet = new Set(
    (Array.isArray(excludeTexts) ? excludeTexts : []).map((t) =>
      String(t || "").toLowerCase().replace(/\[.*?\]/g, "").trim().slice(0, 60)
    )
  );
  const available = FALLBACK_BANK.filter((item) => {
    const key = String(item.stem || "").toLowerCase().trim().slice(0, 60);
    return !excludedSet.has(key);
  });
  const pool = available.length > 0 ? available : FALLBACK_BANK;
  const shuffled = [...pool].sort(() => Math.random() - 0.5);

  return Array.from({ length: count }).map((_, i) => {
    const item = shuffled[i % shuffled.length];
    return {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${i}`,
      sourceOwner: `${ownerName} (Yedek Havuz)`,
      subject: topicName,
      text: `[${topicName} • Soru #${i + 1}] ${item.stem}`,
      options: item.options,
      correctIndex: item.correctIndex,
      explanation: item.explanation
    };
  });
}


async function generateWithFallback(genAI, promptOrParts, generationConfig = undefined) {
  const models = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.5-flash-lite"];
  let lastErr = null;
  for (const modelName of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const opts = generationConfig ? { model: modelName, generationConfig } : { model: modelName };
        const model = genAI.getGenerativeModel(opts);
        const result = await model.generateContent(promptOrParts);
        return { result, modelName };
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || "");
        const isTransient = msg.includes("503") || msg.includes("429") || msg.includes("overloaded") || msg.includes("high demand");
        if (isTransient && attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        break;
      }
    }
  }
  throw lastErr;
}


async function generateQuestionsWithOpenRouter(topicName, count, excludeTexts = []) {
  const orKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!orKey) throw new Error("OPENROUTER_API_KEY tanimli degil");

  const excludeBlock = excludeTexts.length > 0
    ? "\nDaha önce sorulan şu soruları KESİNLİKLE tekrar sorma:\n- " + excludeTexts.map((t) => String(t).slice(0, 110)).join("\n- ")
    : "";

  const prompt = `Türkiye KPSS/YKS düzeyinde "${topicName}" konusuyla ilgili tam ${count} adet BİRBİRİNDEN TAMAMEN FARKLI, özgün çoktan seçmeli soru üret.
Her soru farklı bir alt kazanımı ölçsün, 5 şıklı (A, B, C, D, E) olsun ve kısa öğretici bir "explanation" içersin.${excludeBlock}
Sadece geçerli JSON dizisi döndür, başka açıklama yazma:
[{"text":"Soru metni","options":["A) ...","B) ...","C) ...","D) ...","E) ..."],"correctIndex":0,"explanation":"Açıklama"}]`;

  const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${orKey}`
    },
    body: JSON.stringify({
      model: "google/gemma-3-27b-it:free",
      temperature: 0.9,
      messages: [{ role: "user", content: prompt }]
    })
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OpenRouter HTTP ${resp.status}: ${errText.slice(0, 200)}`);
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content || "";
  return parseJsonArray(content);
}

function parseJsonArray(rawText) {
  const cleaned = String(rawText || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const startIdx = cleaned.indexOf('[');
  const endIdx = cleaned.lastIndexOf(']');
  if (startIdx === -1 || endIdx === -1) throw new Error('Geçerli JSON dizisi bulunamadı.');
  return JSON.parse(cleaned.slice(startIdx, endIdx + 1));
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
      const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

      const imageParts = files.map((file) => ({
        inlineData: {
          data: file.buffer.toString('base64'),
          mimeType: file.mimetype || 'image/jpeg'
        }
      }));

      const prompt = `Bu test sayfası görüntülerindeki tüm çoktan seçmeli soruları eksiksiz çıkar.
Her soru için kısa, öğretici bir "explanation" yaz.
Sadece geçerli JSON dizisi döndür:
[{"text":"Soru metni","options":["A) ...","B) ...","C) ...","D) ...","E) ..."],"correctIndex":0,"explanation":"Açıklama"}]`;

      const result = await model.generateContent([prompt, ...imageParts]);
      const parsedQuestions = parseJsonArray(result.response.text());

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
      questions: buildFallbackQuestions(ownerName, topicName, Math.max(3, files.length * 3)),
      mode: 'fallback'
    });
  } catch (err) {
    console.error('OCR Tarama Detaylı Hata:', err?.message || err);
    return res.json({
      questions: buildFallbackQuestions(ownerName, topicName, Math.max(3, files.length * 3)),
      mode: 'fallback_after_error'
    });
  }
});

router.post('/explain', async (req, res) => {
  const { questionText, options, correctOption, user1Choice, user2Choice } = req.body;
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.json({
        explanation: `Doğru cevap: ${correctOption}. Soru kökündeki anahtar kelimelere odaklanarak şıkları tekrar eleyebilirsiniz.`
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

    const prompt = `İki öğrenci birlikte KPSS/YKS çalışırken bu soruyu ikisi de yanlış yaptı. Kısa ve öğretici açıkla:
Soru: ${questionText}
Şıklar: ${options.join(' | ')}
Doğru Cevap: ${correctOption}
1. Öğrencinin Seçimi: ${user1Choice}
2. Öğrencinin Seçimi: ${user2Choice}
Maksimum 4 cümle olsun.`;

    const result = await model.generateContent(prompt);
    res.json({ explanation: result.response.text().trim() });
  } catch {
    res.json({
      explanation: `Doğru cevap: ${correctOption}. Soru kökündeki temel yargıyı doğrudan karşılayan seçenek budur.`
    });
  }
});

async function fetchChatJsonQuestions(url, apiKey, model, prompt, providerLabel) {
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.9,
      messages: [{ role: "user", content: prompt }]
    })
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`${providerLabel} HTTP ${resp.status}: ${t.slice(0, 180)}`);
  }
  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content || "";
  return parseJsonArray(content);
}

router.post('/generate', async (req, res) => {
  const { ownerName = 'Öğrenci', topicName = 'Genel Tekrar', count = 5, excludeTexts = [] } = req.body || {};
  const safeCount = Math.max(1, Math.min(20, Number(count) || 5));
  const safeExclude = Array.isArray(excludeTexts) ? excludeTexts.slice(-25) : [];

  const excludeBlock = safeExclude.length > 0
    ? "\nDaha önce sorulmuş şu soruları KESİNLİKLE tekrar sorma:\n- " + safeExclude.map((t) => String(t).slice(0, 110)).join("\n- ")
    : "";

  const prompt = `Türkiye KPSS/YKS düzeyinde "${topicName}" konusuyla ilgili tam ${safeCount} adet BİRBİRİNDEN TAMAMEN FARKLI, özgün çoktan seçmeli soru üret.
Her soru farklı bir alt kazanımı ölçsün, 5 şıklı (A, B, C, D, E) olsun ve kısa öğretici bir "explanation" içersin.${excludeBlock}
Sadece geçerli JSON dizisi döndür, başka açıklama yazma:
[{"text":"Soru metni","options":["A) ...","B) ...","C) ...","D) ...","E) ..."],"correctIndex":0,"explanation":"Açıklama"}]`;

  const formatList = (list, tag, prefix) =>
    list.slice(0, safeCount).map((q, idx) => ({
      id: `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
      sourceOwner: `${tag} (${ownerName})`,
      subject: topicName,
      text: q.text,
      options: Array.isArray(q.options) && q.options.length >= 4
        ? q.options
        : ['A) Şık A', 'B) Şık B', 'C) Şık C', 'D) Şık D', 'E) Şık E'],
      correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
      explanation: q.explanation || 'Doğru şık soru kökündeki temel yargıyla örtüşmektedir.'
    }));

  // 1) Groq (Hızlı ve ücretsiz)
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    try {
      const parsed = await fetchChatJsonQuestions(
        "https://api.groq.com/openai/v1/chat/completions",
        groqKey,
        "openai/gpt-oss-120b",
        prompt,
        "Groq"
      );
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ questions: formatList(parsed, "Yapay Zeka / Groq", "groq"), mode: "ai_groq" });
      }
    } catch (e) {
      console.error("Groq Soru Hatası:", e?.message || e);
    }
  }

  // 2) OpenRouter
  const orKey = process.env.OPENROUTER_API_KEY?.trim();
  if (orKey) {
    try {
      const parsed = await fetchChatJsonQuestions(
        "https://openrouter.ai/api/v1/chat/completions",
        orKey,
        "google/gemma-3-27b-it:free",
        prompt,
        "OpenRouter"
      );
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ questions: formatList(parsed, "Yapay Zeka / OpenRouter", "or"), mode: "ai_openrouter" });
      }
    } catch (e) {
      console.error("OpenRouter Soru Hatası:", e?.message || e);
    }
  }

  // 3) Gemini
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({
        model: "gemini-3.5-flash-lite",
        generationConfig: { responseMimeType: "application/json", temperature: 1.0, topP: 0.95 }
      });
      const result = await model.generateContent(prompt);
      const parsed = parseJsonArray(result.response.text());
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ questions: formatList(parsed, "Yapay Zeka / Gemini", "gem"), mode: "ai_generated" });
      }
    } catch (e) {
      console.error("Gemini Soru Hatası:", e?.message || e);
    }
  }

  // 4) En son çare yedek havuz
  return res.json({
    questions: buildFallbackQuestions(ownerName, topicName, safeCount, safeExclude),
    mode: "fallback_after_error"
  });
});

router.post('/group-doubts', async (req, res) => {
  const { doubts = [] } = req.body || {};
  if (!Array.isArray(doubts) || doubts.length === 0) return res.json({ groups: [] });

  const fallbackGroup = () => smartGroupDoubts(doubts);

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || doubts.length === 1) return res.json({ groups: fallbackGroup(), mode: 'simple' });

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash-lite", generationConfig: { responseMimeType: "application/json" } });
    const prompt = `Aşağıdaki öğrenci notlarını/sorularını analiz et. "anlamadım", "kafam karıştı", "burayı kaçırdım" gibi dolgu ifadelerini ve kelime sırası farklarını yok say; ana kavram/konu başlığına odaklan (örnek: "anlamadım - sözcükte anlam" ve "sözcükte anlam anlamadım" -> TEK grup: "Sözcükte Anlam"). Aynı veya çok benzer anlamdaki soruları tek bir başlık altında grupla.
Sadece JSON dizisi döndür: [{"title":"Gruplanmış kısa soru","indices":[0,1]}].
Sorular: ${JSON.stringify(doubts.map((d, i) => ({ i, text: d.text, topic: d.topic })))}`;

    const result = await model.generateContent(prompt);
    const parsed = parseJsonArray(result.response.text());
    const groups = parsed.map((g, gi) => {
      const idxs = Array.isArray(g.indices) ? g.indices : [];
      const items = idxs.map((idx) => doubts[idx]).filter(Boolean);
      return {
        id: `aigrp_${gi}_${Date.now()}`,
        title: g.title || (items[0]?.text || 'Soru Grubu'),
        topic: items[0]?.topic || '',
        count: items.length || 1,
        askers: Array.from(new Set(items.map((x) => x.userName).filter(Boolean))),
        understoodIds: [],
        notUnderstoodIds: Array.from(new Set(items.map((x) => String(x.userId)).filter(Boolean)))
      };
    }).sort((a, b) => b.count - a.count);

    return res.json({ groups: groups.length ? groups : fallbackGroup(), mode: 'ai' });
  } catch (err) {
    console.error('AI doubt group error:', err?.message || err);
    return res.json({ groups: fallbackGroup(), mode: 'fallback' });
  }
});

export default router;
