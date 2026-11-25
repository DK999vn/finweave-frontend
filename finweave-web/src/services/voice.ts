import { dataMode } from './api';

export type VoiceCapability = 'speech_recognition' | 'media_recorder' | 'none';

const VN_DIGIT_WORDS: Record<string, number> = {
  không: 0,
  linh: 0,
  lẻ: 0,
  một: 1,
  mốt: 1,
  hai: 2,
  ba: 3,
  bốn: 4,
  tư: 4,
  năm: 5,
  lăm: 5,
  sáu: 6,
  bảy: 7,
  bẩy: 7,
  tám: 8,
  chín: 9,
  mười: 10,
};

function parseVietnameseUnder1000(phrase: string): number | null {
  const words = phrase.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  if (words.length === 1 && words[0] in VN_DIGIT_WORDS) return VN_DIGIT_WORDS[words[0]];

  let total = 0;
  let i = 0;
  if (words[1] === 'trăm' && words[0] in VN_DIGIT_WORDS) {
    total += VN_DIGIT_WORDS[words[0]] * 100;
    i = 2;
  }
  if (i < words.length) {
    const rest = words.slice(i);
    if (rest.length === 1 && rest[0] in VN_DIGIT_WORDS) {
      total += VN_DIGIT_WORDS[rest[0]];
      return total;
    }
    if (rest[0] === 'mười') {
      total += 10 + (rest[1] && rest[1] in VN_DIGIT_WORDS ? VN_DIGIT_WORDS[rest[1]] : 0);
      return total;
    }
    if (rest[1] === 'mươi' && rest[0] in VN_DIGIT_WORDS) {
      total += VN_DIGIT_WORDS[rest[0]] * 10 + (rest[2] && rest[2] in VN_DIGIT_WORDS ? VN_DIGIT_WORDS[rest[2]] : 0);
      return total;
    }
    if ((rest[0] === 'linh' || rest[0] === 'lẻ') && rest[1] && rest[1] in VN_DIGIT_WORDS) {
      total += VN_DIGIT_WORDS[rest[1]];
      return total;
    }
    if (rest[0] in VN_DIGIT_WORDS && rest[1] && rest[1] in VN_DIGIT_WORDS && rest.length === 2) {
      total += VN_DIGIT_WORDS[rest[0]] * 10 + VN_DIGIT_WORDS[rest[1]];
      return total;
    }
    return null;
  }
  return total > 0 ? total : null;
}

const fmtVndText = (amount: number): string =>
  `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))} đ`;

const WORD_NUM =
  '(?:(?:không|linh|lẻ|một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|bẩy|tám|chín|mười|mươi|trăm)(?:\\s+(?:không|linh|lẻ|một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|bẩy|tám|chín|mười|mươi|trăm))*)';

export function normalizeVietnameseMoneySpeech(input: string): string {
  let text = String(input ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  text = text.replace(/(\d+)\s*(tỷ|tỉ|triệu)\s+rưỡi\b/giu, (_full, numStr, unit) => {
    const val = Number(numStr);
    if (!Number.isFinite(val) || val <= 0) return _full;
    const mul = unit.toLowerCase() === 'triệu' ? 1_000_000 : 1_000_000_000;
    return fmtVndText((val + 0.5) * mul);
  });

  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(tỷ|tỉ|triệu|tr|nghìn|ngàn|k)\b/giu, (_full, numStr, unit) => {
    const val = Number(String(numStr).replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return _full;
    const u = unit.toLowerCase();
    const mul = u === 'tỷ' || u === 'tỉ' ? 1_000_000_000 : u === 'triệu' || u === 'tr' ? 1_000_000 : 1_000;
    return fmtVndText(val * mul);
  });

  text = text.replace(
    new RegExp(`\\b(${WORD_NUM})\\s+(tỷ|tỉ|triệu)(?:\\s+(rưỡi|${WORD_NUM}))?\\b`, 'giu'),
    (full, mainPhrase, unit, tailPhrase) => {
      const mainVal = parseVietnameseUnder1000(mainPhrase);
      if (mainVal === null || mainVal <= 0) return full;
      const baseMul = unit.toLowerCase() === 'triệu' ? 1_000_000 : 1_000_000_000;
      let total = mainVal * baseMul;
      if (tailPhrase) {
        const t = tailPhrase.trim().toLowerCase();
        if (t === 'rưỡi') {
          total += baseMul * 0.5;
        } else {
          const tailVal = parseVietnameseUnder1000(t);
          if (tailVal !== null && tailVal > 0 && tailVal < 10) {
            total += tailVal * (baseMul / 10);
          } else if (tailVal !== null && tailVal >= 10) {
            total += tailVal * (baseMul / 100);
          } else {
            return `${fmtVndText(total)} ${tailPhrase}`;
          }
        }
      }
      return fmtVndText(total);
    },
  );

  text = text.replace(new RegExp(`\\b(${WORD_NUM})\\s+(nghìn|ngàn)\\b`, 'giu'), (full, mainPhrase) => {
    const mainVal = parseVietnameseUnder1000(mainPhrase);
    if (mainVal === null || mainVal <= 0) return full;
    return fmtVndText(mainVal * 1_000);
  });

  return text.replace(/\s+/g, ' ').trim();
}

export function getSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export function detectVoiceCapability(): VoiceCapability {
  if (getSpeechRecognitionCtor()) return 'speech_recognition';
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  ) {
    return 'media_recorder';
  }
  return 'none';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result ?? '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Không đọc được dữ liệu âm thanh.'));
    reader.readAsDataURL(blob);
  });
}

export async function transcribeAudioClip(
  blob: Blob,
  apiBase = '',
): Promise<{ available: boolean; transcript: string; reason?: string }> {
  const audioBase64 = await blobToBase64(blob);
  const csrf =
    typeof document === 'undefined'
      ? undefined
      : document.cookie
          .split('; ')
          .find((part) => part.startsWith('fw_csrf=') || part.startsWith('fw_test_csrf='))
          ?.split('=')[1];
  const base = apiBase || ((import.meta as any).env?.VITE_API_URL ?? '');
  const endpoint = dataMode === 'backend' ? `${base}/v2/ai/transcribe` : '/v2/ai/transcribe';
  const res = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'X-FW-CSRF': decodeURIComponent(csrf) } : {}),
    },
    body: JSON.stringify({
      audioBase64,
      mimeType: blob.type || 'audio/webm',
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    return { available: false, transcript: '', reason: `HTTP_${res.status}` };
  }
  return res.json();
}
