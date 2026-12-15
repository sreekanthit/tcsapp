/**
 * OpenAI or Gemini, asked to reply with one JSON object.
 * Choose with AI_LLM_PROVIDER in server/.env. With "script" (the default)
 * these are never called and the built-in sales script is used.
 */
import { callingEnv } from '../env.js';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function llmAvailable() {
  const e = callingEnv;
  return (e.llmProvider === 'openai' && !!e.openai.apiKey) || (e.llmProvider === 'gemini' && !!e.gemini.apiKey);
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await run(ctrl.signal);
  } finally {
    clearTimeout(t);
  }
}

function parseJson(text: string): Record<string, unknown> {
  const s = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  return JSON.parse(start >= 0 ? s.slice(start, end + 1) : s);
}

export async function chatJson(system: string, messages: ChatMessage[], timeoutMs = 12000): Promise<Record<string, unknown>> {
  const e = callingEnv;
  if (e.llmProvider === 'openai') {
    return withTimeout(timeoutMs, async (signal) => {
      const res = await fetch(`${e.openai.baseUrl}/chat/completions`, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${e.openai.apiKey}` },
        body: JSON.stringify({
          model: e.openai.model,
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: system }, ...messages],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI error ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = (await res.json()) as { choices: { message: { content: string } }[] };
      return parseJson(json.choices[0]?.message?.content ?? '{}');
    });
  }
  if (e.llmProvider === 'gemini') {
    return withTimeout(timeoutMs, async (signal) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(e.gemini.model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': e.gemini.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      return parseJson(json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '{}');
    });
  }
  throw new Error('No AI model is configured (AI_LLM_PROVIDER=script).');
}

/**
 * Reads a picture (a data: URL) and replies with one JSON object.
 * Used to read the words on a scanned floor plan; only when asked.
 */
export async function visionJson(system: string, prompt: string, dataUrl: string, timeoutMs = 60000): Promise<Record<string, unknown>> {
  const e = callingEnv;
  if (e.llmProvider === 'openai') {
    return withTimeout(timeoutMs, async (signal) => {
      const res = await fetch(`${e.openai.baseUrl}/chat/completions`, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${e.openai.apiKey}` },
        body: JSON.stringify({
          model: e.openai.model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } }] },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI error ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = (await res.json()) as { choices: { message: { content: string } }[] };
      return parseJson(json.choices[0]?.message?.content ?? '{}');
    });
  }
  if (e.llmProvider === 'gemini') {
    const m = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
    if (!m) throw new Error('The picture could not be read.');
    return withTimeout(timeoutMs, async (signal) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(e.gemini.model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': e.gemini.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: m[1], data: m[2] } }] }],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      return parseJson(json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '{}');
    });
  }
  throw new Error('No AI model is configured.');
}
