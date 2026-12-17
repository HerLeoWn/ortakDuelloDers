import { GoogleGenerativeAI } from '@google/generative-ai';

function getApiKeys() {
  const multi = (process.env.GEMINI_API_KEYS || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const single = process.env.GEMINI_API_KEY?.trim();
  if (single && !multi.includes(single)) multi.unshift(single);
  return multi;
}

let keyCursor = 0;

/**
 * Verilen prompt / içerik dizisini API anahtarı havuzundan sırayla dener.
 * 429 (kota) veya geçici hata olursa otomatik sonraki anahtara geçer.
 */
export async function generateWithKeyPool({
  modelName = 'gemini-3.5-flash-lite',
  generationConfig = {},
  contents
}) {
  const keys = getApiKeys();
  if (keys.length === 0) {
    throw new Error('Hiçbir GEMINI_API_KEY tanımlı değil.');
  }

  let lastError = null;
  for (let attempt = 0; attempt < keys.length; attempt++) {
    const idx = (keyCursor + attempt) % keys.length;
    const apiKey = keys[idx];
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: modelName, generationConfig });
      const result = await model.generateContent(contents);
      keyCursor = (idx + 1) % keys.length; // Bir sonraki istek diğer anahtarla başlar
      return result;
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '');
      const isQuotaOrKeyErr =
        msg.includes('429') ||
        msg.toLowerCase().includes('quota') ||
        msg.toLowerCase().includes('rate') ||
        msg.toLowerCase().includes('api key');

      console.warn(`Gemini key[${idx}] hata verdi:`, msg.slice(0, 120));
      if (!isQuotaOrKeyErr && attempt === keys.length - 1) break;
    }
  }

  throw lastError || new Error('Tüm Gemini API anahtarları başarısız oldu.');
}
