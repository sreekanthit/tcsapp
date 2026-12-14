/**
 * Speech for live calls, through Sarvam AI (built for Indian languages):
 *   speech-to-text  – what the customer said, and which language
 *   text-to-speech  – the AI's reply as audio, at the phone line's 8 kHz
 *
 * Audio on the phone line is raw 16-bit little-endian PCM, mono, 8000 Hz.
 */
import { callingEnv } from '../env.js';
import { SPEECH_CODE, type Lang } from '../prompts.js';

export const SAMPLE_RATE = 8000;

export function speechReady() {
  return !!callingEnv.sarvam.apiKey;
}

/** Wraps raw PCM in a WAV header. */
export function pcmToWav(pcm: Buffer, rate = SAMPLE_RATE): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** Returns the PCM samples inside a WAV file (and its sample rate). */
export function wavToPcm(wav: Buffer): { pcm: Buffer; rate: number } {
  if (wav.toString('ascii', 0, 4) !== 'RIFF') return { pcm: wav, rate: SAMPLE_RATE };
  let off = 12;
  let rate = SAMPLE_RATE;
  while (off + 8 <= wav.length) {
    const id = wav.toString('ascii', off, off + 4);
    const size = wav.readUInt32LE(off + 4);
    if (id === 'fmt ') rate = wav.readUInt32LE(off + 12);
    if (id === 'data') return { pcm: wav.subarray(off + 8, Math.min(wav.length, off + 8 + size)), rate };
    off += 8 + size + (size % 2);
  }
  return { pcm: Buffer.alloc(0), rate };
}

/** Simple linear resampling of 16-bit mono PCM. */
export function resample(pcm: Buffer, from: number, to: number): Buffer {
  if (from === to) return pcm;
  const inN = Math.floor(pcm.length / 2);
  const outN = Math.floor((inN * to) / from);
  const out = Buffer.alloc(outN * 2);
  for (let i = 0; i < outN; i++) {
    const x = (i * from) / to;
    const i0 = Math.floor(x);
    const i1 = Math.min(inN - 1, i0 + 1);
    const f = x - i0;
    const v = pcm.readInt16LE(i0 * 2) * (1 - f) + pcm.readInt16LE(i1 * 2) * f;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), i * 2);
  }
  return out;
}

export async function speechToText(pcm: Buffer, hint: Lang | null): Promise<{ text: string; language: Lang | null }> {
  const e = callingEnv.sarvam;
  const form = new FormData();
  form.append('file', new Blob([pcmToWav(pcm)], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', e.sttModel);
  // "unknown" lets Sarvam detect the language, so the customer can switch at any time.
  form.append('language_code', 'unknown');
  const res = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': e.apiKey }, body: form, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Sarvam speech-to-text error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { transcript?: string; language_code?: string | null };
  const code = (json.language_code ?? '').toLowerCase();
  const language: Lang | null = code.startsWith('te') ? 'te' : code.startsWith('hi') ? 'hi' : code.startsWith('en') ? 'en' : hint;
  return { text: (json.transcript ?? '').trim(), language };
}

export async function textToSpeech(text: string, lang: Lang): Promise<Buffer> {
  const e = callingEnv.sarvam;
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': e.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text.slice(0, 2400), language_code: SPEECH_CODE[lang], model: e.ttsModel, speaker: e.ttsSpeaker, speech_sample_rate: SAMPLE_RATE }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Sarvam text-to-speech error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { audios?: string[] };
  const parts = (json.audios ?? []).map((a) => wavToPcm(Buffer.from(a, 'base64'))).map(({ pcm, rate }) => resample(pcm, rate, SAMPLE_RATE));
  return Buffer.concat(parts);
}
