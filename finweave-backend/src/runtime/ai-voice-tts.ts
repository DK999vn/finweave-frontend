import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';

export const VOICE_ACCENT_SYSTEM_HINT =
  'Câu này chép từ giọng nói tiếng Việt, có thể nhầm hỏi/ngã, s/x, tr/ch, d/gi/r, l/n, an/ang, v/d. Suy ra ý đúng từ ngữ cảnh. Chỉ hỏi lại khi hai cách hiểu dẫn tới hai số tiền hoặc hai hành động khác nhau.';

export function buildVoiceAccentHint(fromVoice: boolean): string {
  return fromVoice ? VOICE_ACCENT_SYSTEM_HINT : '';
}

const ttsMinuteTimestamps: number[] = [];
const handsFreePendingByWs = new Map<string, { id: string; summary: string; createdAtIso: string }[]>();

function checkAzureF0RateLimit(nowMs: number): boolean {
  while (ttsMinuteTimestamps.length > 0 && nowMs - ttsMinuteTimestamps[0] > 60_000) {
    ttsMinuteTimestamps.shift();
  }
  if (ttsMinuteTimestamps.length >= 20) return false;
  ttsMinuteTimestamps.push(nowMs);
  return true;
}

export function registerAiVoiceTtsRoutes(
  app: FastifyInstance,
  deps: {
    config: { profile: string; origin: string };
    pool: Pool;
    identity: { actor: (tx: Tx, env: any, http: FastifyRequest) => Promise<any> };
    authorizeWorkspace: (tx: Tx, actor: any, req: any) => Promise<any>;
    ownedWorkspaceIds: (tx: Tx, identityId: string) => Promise<string[]>;
  },
): void {
  const env = (mutate: boolean) => ({ mutate, actorRequired: true });

  app.post('/v2/ai/tts', async (http, res) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) {
      fail('FORBIDDEN', 403);
    }
    const body = (http.body ?? {}) as { text?: string; voiceName?: 'HoaiMy' | 'NamMinh'; rate?: number; masked?: boolean };
    let text = String(body.text ?? '').trim().slice(0, 600);
    if (!text) fail('VALIDATION', 400);
    if (body.masked) {
      text = text.replace(/\d+(?:[.,]\d+)*/g, 'con số mình để trên màn hình');
    }
    if (!checkAzureF0RateLimit(Date.now())) {
      return res.code(429).send({ ok: false, code: 'TTS_QUOTA_EXCEEDED', useBrowserFallback: true });
    }
    const azureKey = process.env.AZURE_SPEECH_KEY?.trim();
    const azureRegion = process.env.AZURE_SPEECH_REGION?.trim() || 'southeastasia';
    if (!azureKey) {
      return { ok: true, engine: 'browser_fallback', voiceName: body.voiceName === 'NamMinh' ? 'NamMinh' : 'HoaiMy', text, audioBase64: null };
    }
    try {
      const voiceFull = body.voiceName === 'NamMinh' ? 'vi-VN-NamMinhNeural' : 'vi-VN-HoaiMyNeural';
      const ratePct = `${Math.round(((Number(body.rate) || 1) - 1) * 100)}%`;
      const ssml = `<speak version='1.0' xml:lang='vi-VN'><voice name='${voiceFull}'><prosody rate='${ratePct}'>${text.replace(/[<>&]/g, ' ')}</prosody></voice></speak>`;
      const r = await fetch(`https://${azureRegion}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': azureKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-16khz-32kbitrate-mono-mp3',
        },
        body: ssml,
        signal: AbortSignal.timeout(4000),
      });
      if (r.status === 429 || !r.ok) {
        return res.code(429).send({ ok: false, code: 'TTS_QUOTA_EXCEEDED', useBrowserFallback: true });
      }
      const buf = Buffer.from(await r.arrayBuffer());
      return { ok: true, engine: 'azure_f0', voiceName: body.voiceName === 'NamMinh' ? 'NamMinh' : 'HoaiMy', audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg' };
    } catch {
      return { ok: true, engine: 'browser_fallback', voiceName: body.voiceName === 'NamMinh' ? 'NamMinh' : 'HoaiMy', text, audioBase64: null };
    }
  });

  app.get('/v2/ai/voice-confirmations', async (http) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    const q = (http.query ?? {}) as { workspaceId?: string };
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(false), http);
      const wsId = (q.workspaceId ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      return { workspaceId: wsId, items: handsFreePendingByWs.get(wsId) ?? [] };
    });
  });

  app.post('/v2/ai/voice-confirmations', async (http) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string; summary?: string };
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(true), http);
      const wsId = (body.workspaceId ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      const list = handsFreePendingByWs.get(wsId) ?? [];
      const next = [{ id: `vp-${Date.now()}`, summary: String(body.summary ?? 'Giao dịch giọng nói chờ xác nhận').slice(0, 140), createdAtIso: new Date(actor.now).toISOString() }, ...list].slice(0, 20);
      handsFreePendingByWs.set(wsId, next);
      return { queued: true, count: next.length };
    });
  });
}
