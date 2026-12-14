/**
 * Live phone audio from Exotel's Voicebot applet (WebSocket).
 *
 * Exotel connects to  wss://YOUR-SERVER/voice/exotel?secret=CALLING_WEBHOOK_SECRET
 * and streams the caller's voice as 8 kHz 16-bit PCM. For each thing the
 * customer says:   voice → Sarvam speech-to-text → AI agent → Sarvam
 * text-to-speech → audio back to Exotel. If the customer talks while the AI is
 * speaking, the AI stops (barge-in).
 *
 * When the AI is done (or hands over), this socket closes and the Exotel flow
 * moves to the Passthru applet (/api/hooks/exotel/route).
 */
import type { Server } from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { prisma } from '../services/prisma.js';
import { callingEnv } from './env.js';
import { CallSession } from './session.js';
import { speechToText, textToSpeech } from './providers/speech.js';
import { normalizePhone } from './util.js';
import type { Lang } from './prompts.js';

const FRAME_BYTES = 320; // 20 ms at 8 kHz, 16-bit
const CHUNK_BYTES = 3200; // 200 ms – Exotel wants ≥ 3.2 KB, multiple of 320
const SILENCE_MS = 700; // pause that ends a sentence
const MAX_UTTERANCE_MS = 15000;
const ENERGY = 700; // RMS above this counts as speech (tune for your lines)

function rms(buf: Buffer) {
  let sum = 0;
  const n = Math.floor(buf.length / 2);
  for (let i = 0; i < n; i++) {
    const v = buf.readInt16LE(i * 2);
    sum += v * v;
  }
  return n ? Math.sqrt(sum / n) : 0;
}

function okSecret(url: URL) {
  const want = callingEnv.webhookSecret;
  const got = url.searchParams.get('secret') ?? '';
  return !!want && got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export function attachExotelStream(server: Server) {
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/voice/exotel') return; // other upgrades (none today) are left alone
    if (!okSecret(url)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => new StreamCall(ws).listen());
  });
}

class StreamCall {
  private streamSid = '';
  private session: CallSession | null = null;
  private heard: Buffer[] = [];
  private speaking = false;
  private speechMs = 0;
  private silenceMs = 0;
  private aiTalking = false;
  private busy = false;
  private closeAfterPlayback = false;
  private markCount = 0;
  private pendingMarks = new Set<string>();
  private started = Date.now();

  constructor(private ws: WebSocket) {}

  listen() {
    this.ws.on('message', (raw) => void this.onMessage(raw.toString()).catch((e) => console.warn('[calling] stream error:', (e as Error).message)));
    this.ws.on('close', () => void this.onClose());
  }

  private send(obj: unknown) {
    if (this.ws.readyState === this.ws.OPEN) this.ws.send(JSON.stringify(obj));
  }

  private async onMessage(text: string) {
    const msg = JSON.parse(text) as { event: string; stream_sid?: string; start?: { call_sid?: string; from?: string; to?: string; stream_sid?: string }; media?: { payload?: string }; mark?: { name?: string } };
    if (msg.event === 'start') return this.onStart(msg.stream_sid ?? msg.start?.stream_sid ?? '', msg.start ?? {});
    if (msg.event === 'media' && msg.media?.payload) return this.onAudio(Buffer.from(msg.media.payload, 'base64'));
    if (msg.event === 'mark' && msg.mark?.name) {
      this.pendingMarks.delete(msg.mark.name);
      if (!this.pendingMarks.size) {
        this.aiTalking = false;
        if (this.closeAfterPlayback) this.ws.close();
      }
    }
    if (msg.event === 'stop') this.ws.close();
  }

  private async onStart(streamSid: string, start: { call_sid?: string; from?: string; to?: string }) {
    this.streamSid = streamSid;
    const callSid = start.call_sid ?? '';
    // Outbound: we placed the call, so its log has Exotel's call id.
    const log = callSid ? await prisma.callLog.findFirst({ where: { providerCallId: callSid }, include: { lead: true } }) : null;
    if (log) {
      this.session = await CallSession.create(log.lead, { mode: 'live', direction: 'outbound', triggeredBy: log.triggeredBy ?? 'auto', provider: 'exotel', providerCallId: callSid, callId: log.id });
    } else {
      // Inbound: someone called our ExoPhone.
      const phone = normalizePhone(start.from);
      if (!phone) return this.ws.close();
      let lead = await prisma.lead.findUnique({ where: { phone } });
      lead ??= await prisma.lead.create({ data: { name: 'Caller', phone, source: 'inbound_call', consentNote: `Called us on ${new Date().toISOString().slice(0, 10)}` } });
      // Someone who opted out can still call us; we just never call them back.
      this.session = await CallSession.create(lead, { mode: 'live', direction: 'inbound', triggeredBy: 'inbound', provider: 'exotel', providerCallId: callSid || null });
    }
    await this.say(await this.session.open());
  }

  private onAudio(pcm: Buffer) {
    for (let off = 0; off + FRAME_BYTES <= pcm.length; off += FRAME_BYTES) {
      const frame = pcm.subarray(off, off + FRAME_BYTES);
      const loud = rms(frame) > ENERGY;
      if (loud) {
        if (!this.speaking && this.aiTalking) this.bargeIn();
        this.speaking = true;
        this.silenceMs = 0;
      }
      if (this.speaking) {
        this.heard.push(frame);
        this.speechMs += 20;
        if (!loud) this.silenceMs += 20;
        if (this.silenceMs >= SILENCE_MS || this.speechMs >= MAX_UTTERANCE_MS) void this.endOfUtterance();
      }
    }
  }

  /** The customer started talking over the AI: stop playing. */
  private bargeIn() {
    if (this.closeAfterPlayback) return;
    this.send({ event: 'clear', stream_sid: this.streamSid });
    this.pendingMarks.clear();
    this.aiTalking = false;
  }

  private async endOfUtterance() {
    const audio = Buffer.concat(this.heard);
    const voiced = this.speechMs - this.silenceMs;
    this.heard = [];
    this.speaking = false;
    this.speechMs = 0;
    this.silenceMs = 0;
    if (voiced < 300 || !this.session || this.busy || this.session.ended) return; // a cough or a click
    this.busy = true;
    try {
      const heard = await speechToText(audio, (this.session.state.language ?? null) as Lang | null);
      if (!heard.text) return;
      const r = await this.session.turn(heard.text, heard.language);
      if (r.action === 'handover') {
        await prisma.callLog.update({ where: { id: this.session.callId }, data: { outcome: 'handover', handoverReason: this.session.state.handoverReason ?? null } });
      }
      await this.say(r.reply, r.language);
      if (r.action !== 'continue') this.closeAfterPlayback = true;
      if (!this.pendingMarks.size && this.closeAfterPlayback) this.ws.close();
    } catch (e) {
      console.warn('[calling] turn failed:', (e as Error).message);
    } finally {
      this.busy = false;
    }
  }

  /** Speaks text to the caller in chunks Exotel accepts, then a mark to know when it finished. */
  private async say(text: string, lang?: Lang) {
    const pcm = await textToSpeech(text, (lang ?? this.session?.state.language ?? 'en') as Lang);
    let pad = CHUNK_BYTES - (pcm.length % CHUNK_BYTES);
    if (pad === CHUNK_BYTES) pad = 0;
    const all = Buffer.concat([pcm, Buffer.alloc(pad)]);
    this.aiTalking = true;
    for (let off = 0; off < all.length; off += CHUNK_BYTES) {
      this.send({ event: 'media', stream_sid: this.streamSid, media: { payload: all.subarray(off, off + CHUNK_BYTES).toString('base64') } });
    }
    const name = `m${++this.markCount}`;
    this.pendingMarks.add(name);
    this.send({ event: 'mark', stream_sid: this.streamSid, mark: { name } });
  }

  private async onClose() {
    if (!this.session) return;
    const s = this.session;
    this.session = null;
    await s.finish({ durationSec: Math.round((Date.now() - this.started) / 1000) }).catch((e) => console.warn('[calling] could not save call:', (e as Error).message));
  }
}
