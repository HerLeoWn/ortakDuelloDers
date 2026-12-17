import { generateWithKeyPool } from './geminiClient.js';

/**
 * OpenAI-uyumlu herhangi bir çatı servisine (FreeLLMAPI, OpenRouter, Groq, LiteLLM) istek atar.
 */
async function callOpenAICompatible({ url, apiKey, model, prompt, jsonMode = false }) {
  const body = {
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: jsonMode ? 0.2 : 0.4,
  };
  if (jsonMode) body.response_format = { type: 'json_object' };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`${model} HTTP ${res.status}: ${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error(`${model} boş yanıt döndürdü.`);
  return text;
}

/**
 * Tek çatı AI fonksiyonu:
 * 1) GEMINI_API_KEY / GEMINI_API_KEYS
 * 2) AI_GATEWAY_URL + AI_GATEWAY_KEY (FreeLLMAPI vb.)
 * 3) GROQ_API_KEY
 * 4) OPENROUTER_API_KEY
 * Sırayla dener, biri kota/hata verirse otomatik sonrakine geçer.
 */
export async function generateUnifiedText({ prompt, jsonMode = false, modelName = 'gemini-3.5-flash-lite' }) {
  const providers = [];

  if (process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEYS) {
    providers.push({
      name: 'Gemini',
      run: async () => {
        const res = await generateWithKeyPool({
          modelName,
          generationConfig: jsonMode
            ? { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 8192 }
            : { temperature: 0.4 },
          contents: prompt,
        });
        return res.response.text();
      },
    });
  }

  if (process.env.AI_GATEWAY_URL && process.env.AI_GATEWAY_KEY) {
    providers.push({
      name: 'CustomGateway',
      run: () =>
        callOpenAICompatible({
          url: process.env.AI_GATEWAY_URL.trim(),
          apiKey: process.env.AI_GATEWAY_KEY.trim(),
          model: process.env.AI_GATEWAY_MODEL?.trim() || 'auto',
          prompt,
          jsonMode: false,
        }),
    });
  }

  if (process.env.GROQ_API_KEY) {
    providers.push({
      name: 'Groq',
      run: () =>
        callOpenAICompatible({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: process.env.GROQ_API_KEY.trim(),
          model: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b',
          prompt,
          jsonMode: false,
        }),
    });
  }

  if (process.env.OPENROUTER_API_KEY) {
    providers.push({
      name: 'OpenRouter',
      run: () =>
        callOpenAICompatible({
          url: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: process.env.OPENROUTER_API_KEY.trim(),
          model: process.env.OPENROUTER_MODEL?.trim() || 'openrouter/free',
          prompt,
          jsonMode: false,
        }),
    });
  }

  if (providers.length === 0) {
    throw new Error('Hiçbir AI sağlayıcısı tanımlı değil.');
  }

  let lastError = null;
  const errors = [];
  for (const p of providers) {
    try {
      const text = await p.run();
      console.log(`AI yanıtı alındı -> ${p.name}`);
      return text;
    } catch (err) {
      lastError = err;
      const shortErr = String(err?.message || err).slice(0, 140);
      errors.push(`${p.name}: ${shortErr}`);
      console.warn(`AI sağlayıcı atlandı (${p.name}):`, shortErr);
    }
  }

  throw new Error(errors.join(' | ') || lastError?.message || 'Tüm AI sağlayıcıları başarısız oldu.');
}
