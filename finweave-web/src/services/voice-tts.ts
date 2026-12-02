import { loadGovernanceState, saveGovernanceState } from '../domain/data-governance';
import { dataMode } from './api';
import { getSharedAudioContext } from './voice-recorder';

export type ReadAloudPreference = 'always' | 'when_spoken' | 'never';

const READ_PREF_KEY = 'fw.voice.read_aloud_pref.v1';
const VOICE_PRIVACY_SEEN_KEY = 'fw.voice.privacy_notice_seen.v1';
const PENDING_CONF_KEY = 'fw.voice.handsfree_pending.v1';

let activeTtsAbort: AbortController | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;

export const VOICE_PRIVACY_LINES = [
  'Đoạn thu âm chỉ dùng để chép thành chữ theo yêu cầu và không được lưu trên máy chủ.',
  'Tính năng đọc to câu trả lời dùng bộ tổng hợp giọng nói cục bộ của trình duyệt.',
  'Giọng nói chỉ dùng chép lời, không nhận diện người nói. Xem chính sách tại /me/privacy.',
] as const;

export function hasVoicePrivacyConsent(): boolean {
  const gov = loadGovernanceState();
  return Array.isArray(gov.consents) && gov.consents.includes('voice_recording');
}

export function grantVoicePrivacyConsent(): void {
  const gov = loadGovernanceState();
  if (!gov.consents.includes('voice_recording')) {
    saveGovernanceState({ ...gov, consents: [...gov.consents, 'voice_recording'] });
  }
  try {
    localStorage.setItem(VOICE_PRIVACY_SEEN_KEY, '1');
  } catch {}
}

export function getReadAloudPreference(): ReadAloudPreference | null {
  try {
    const v = localStorage.getItem(READ_PREF_KEY);
    return v === 'always' || v === 'when_spoken' || v === 'never' ? v : null;
  } catch {
    return null;
  }
}

export function setReadAloudPreference(pref: ReadAloudPreference): void {
  try {
    localStorage.setItem(READ_PREF_KEY, pref);
  } catch {}
}

export function listHandsFreePendingConfirmations(): { id: string; summary: string; createdAtIso: string }[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_CONF_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function enqueueHandsFreePendingConfirmation(summary: string): void {
  const next = [{ id: `hp-${Date.now()}`, summary: summary.slice(0, 140), createdAtIso: new Date().toISOString() }, ...listHandsFreePendingConfirmations()].slice(0, 20);
  try {
    localStorage.setItem(PENDING_CONF_KEY, JSON.stringify(next));
  } catch {}
}

export function clearHandsFreePendingConfirmations(): void {
  try {
    localStorage.removeItem(PENDING_CONF_KEY);
  } catch {}
}

/**
 * FR-VOICE-05 §1: Split sentences on . ? ! … or newline without breaking 45.000 or TP.HCM.
 */
export function splitVietnameseSpeechSentences(raw: string): string[] {
  const protectedText = raw
    .replace(/\bTP\.HCM\b/gi, 'TP__HCM')
    .replace(/(\d)\.(\d{3})\b/g, '$1__DOT__$2');
  const parts = protectedText
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.replace(/__DOT__/g, '.').replace(/TP__HCM/g, 'TP.HCM').trim())
    .filter(Boolean);
  return parts;
}

/**
 * FR-VOICE-05 §2: Clean Markdown/emoji, format VND/date/%, mask amounts when masked=true, max 3 sentences -> max 2 TTS batches.
 */
export function buildTtsRequestBatches(rawText: string, masked: boolean): { batches: string[]; fullSpokenText: string } {
  let clean = rawText
    .replace(/[*_`#>]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (masked) {
    clean = clean
      .replace(/\d+(?:[.,]\d+)*\s*(?:₫|đ|vnd|triệu|nghìn|ngàn|k|%)\b/giu, 'con số mình để trên màn hình')
      .replace(/\b\d+(?:[.,]\d+)*\b/g, 'con số mình để trên màn hình');
  } else {
    clean = clean
      .replace(/(\d+(?:[.,]\d+)*)\s*(?:₫|đ)\b/giu, '$1 đồng')
      .replace(/(\d+(?:[.,]\d+)*)%/g, '$1 phần trăm')
      .replace(/\b(\d{1,2})\/(\d{1,2})\b/g, 'ngày $1 tháng $2');
  }

  const allSentences = splitVietnameseSpeechSentences(clean);
  const capped = allSentences.slice(0, 3);
  if (allSentences.length > 3) {
    capped[2] = `${capped[2].replace(/[.!?…]+$/, '')}. Chi tiết mình để trên màn hình nhé.`;
  }
  const batches: string[] = [];
  if (capped[0]) batches.push(capped[0]);
  if (capped.length > 1) batches.push(capped.slice(1).join(' '));
  return { batches: batches.slice(0, 2), fullSpokenText: capped.join(' ') };
}

export function stopTtsImmediately(): void {
  activeTtsAbort?.abort();
  activeTtsAbort = null;
  try {
    activeSourceNode?.stop();
  } catch {}
  activeSourceNode = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

export async function speakVietnameseReply(params: {
  text: string;
  masked: boolean;
  voiceName?: 'HoaiMy' | 'NamMinh';
  onStart?: () => void;
  onFinish?: () => void;
  onNotice?: (msg: string) => void;
}): Promise<void> {
  stopTtsImmediately();
  const { batches } = buildTtsRequestBatches(params.text, params.masked);
  if (batches.length === 0) return;

  const ac = new AbortController();
  activeTtsAbort = ac;
  params.onStart?.();

  const playWithBrowser = (spoken: string) =>
    new Promise<void>((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      if (voices.length > 0 && !voices.some((v) => v.lang.toLowerCase().startsWith('vi'))) {
        params.onNotice?.('Máy bạn chưa có giọng đọc tiếng Việt — chỉ hiển thị chữ.');
        resolve();
        return;
      }
      const u = new SpeechSynthesisUtterance(spoken);
      u.lang = 'vi-VN';
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    });

  try {
    for (const batch of batches) {
      if (ac.signal.aborted) break;
      if (dataMode === 'backend') {
        const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
        const r = await fetch(`${base}/v2/ai/tts`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: batch, voiceName: params.voiceName ?? 'HoaiMy', masked: params.masked }),
          signal: ac.signal,
        }).catch(() => null);
        if (ac.signal.aborted) break;
        const json = r && r.ok ? await r.json().catch(() => null) : null;
        const audioCtx = getSharedAudioContext();
        if (json?.audioBase64 && audioCtx) {
          const bin = Uint8Array.from(atob(json.audioBase64), (c) => c.charCodeAt(0));
          const decoded = await audioCtx.decodeAudioData(bin.buffer.slice(0));
          await new Promise<void>((resolve) => {
            const src = audioCtx.createBufferSource();
            src.buffer = decoded;
            src.connect(audioCtx.destination);
            activeSourceNode = src;
            src.onended = () => resolve();
            src.start(0);
          });
          continue;
        }
      }
      await playWithBrowser(batch);
    }
  } finally {
    if (activeTtsAbort === ac) activeTtsAbort = null;
    params.onFinish?.();
  }
}
