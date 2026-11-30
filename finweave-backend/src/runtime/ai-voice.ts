import { getPrimaryModel } from './model-manifest.ts';

const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg']);
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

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

/**
 * Normalizes spoken Vietnamese money expressions ("hai triệu rưỡi", "một trăm năm mươi nghìn", "65k", "4,5 triệu")
 * into standard numeric VND format while keeping surrounding Vietnamese prose intact.
 */
export function normalizeVietnameseMoneySpeech(input: string): string {
  let text = String(input ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  // 0. Digit + tỷ/triệu rưỡi ("2 triệu rưỡi")
  text = text.replace(/(\d+)\s*(tỷ|tỉ|triệu)\s+rưỡi\b/giu, (_full, numStr, unit) => {
    const val = Number(numStr);
    if (!Number.isFinite(val) || val <= 0) return _full;
    const mul = unit.toLowerCase() === 'triệu' ? 1_000_000 : 1_000_000_000;
    return fmtVndText((val + 0.5) * mul);
  });

  // 1. Decimal + unit: "4,5 triệu" or "2.5 tỷ"
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(tỷ|tỉ|triệu|tr|nghìn|ngàn|k)\b/giu, (_full, numStr, unit) => {
    const val = Number(String(numStr).replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return _full;
    const u = unit.toLowerCase();
    const mul = u === 'tỷ' || u === 'tỉ' ? 1_000_000_000 : u === 'triệu' || u === 'tr' ? 1_000_000 : 1_000;
    return fmtVndText(val * mul);
  });

  // 2. Compound words: "<num> tỷ/triệu rưỡi" or "<num> triệu <subWord/digit>"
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

  // 3. Spoken thousands: "<word_num> nghìn/ngàn"
  text = text.replace(new RegExp(`\\b(${WORD_NUM})\\s+(nghìn|ngàn)\\b`, 'giu'), (full, mainPhrase) => {
    const mainVal = parseVietnameseUnder1000(mainPhrase);
    if (mainVal === null || mainVal <= 0) return full;
    return fmtVndText(mainVal * 1_000);
  });

  // 4. Regional 3-region money slang & spoken shorthands (ignoring age/non-money like "Hai lăm tuổi")
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*củ\s+rưỡi\b/giu, (_f, n) => fmtVndText((Number(String(n).replace(',', '.')) + 0.5) * 1_000_000));
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:củ)\b/giu, (_f, n) => fmtVndText(Number(String(n).replace(',', '.')) * 1_000_000));
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:lít|xị)\b/giu, (_f, n) => fmtVndText(Number(String(n).replace(',', '.')) * 100_000));
  text = text.replace(/(\d+)\s*cành\b/giu, (_f, n) => fmtVndText(Number(n) * 1_000));
  text = text.replace(/\btrăm\s+mốt\b(?!\s*(?:tuổi|năm|người))/giu, () => fmtVndText(110_000));
  text = text.replace(/\btrăm\s+rưỡi\b(?!\s*(?:tuổi|năm|người))/giu, () => fmtVndText(150_000));
  text = text.replace(/\b(?:băm\s+lăm|ba\s+lăm)\b(?!\s*(?:tuổi|năm|người))/giu, () => fmtVndText(35_000));
  text = text.replace(/\bhai\s+lăm\b(?!\s*(?:tuổi|năm|người))/giu, () => fmtVndText(25_000));
  text = text.replace(/\btám\s+chục\b(?!\s*(?:tuổi|năm|người))/giu, () => fmtVndText(80_000));

  return text.replace(/\s+/g, ' ').trim();
}

export interface TranscribeAudioResult {
  available: boolean;
  transcript: string;
  rawTranscript: string;
  engine: string;
  reason?: string;
}

export async function transcribeAudioWithGemini(params: {
  audioBase64: string;
  mimeType: string;
  fetcher?: typeof fetch;
}): Promise<TranscribeAudioResult> {
  const cleanMime = String(params.mimeType ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
    throw new Error('AUDIO_MIME_UNSUPPORTED');
  }
  const cleanB64 = String(params.audioBase64 ?? '').trim();
  if (!cleanB64 || !/^[A-Za-z0-9+/=]+$/.test(cleanB64)) {
    throw new Error('AUDIO_PAYLOAD_INVALID');
  }
  const approxBytes = Math.floor((cleanB64.length * 3) / 4);
  if (approxBytes < 32 || approxBytes > MAX_AUDIO_BYTES) {
    throw new Error('AUDIO_SIZE_OUT_OF_RANGE');
  }

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    return {
      available: false,
      transcript: '',
      rawTranscript: '',
      engine: 'none',
      reason: 'SERVER_TRANSCRIBE_NOT_CONFIGURED',
    };
  }

  const model = getPrimaryModel('voice');
  const fetcher = params.fetcher ?? fetch;
  try {
    const res = await fetcher(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: 'Chép lại chính xác lời nói tiếng Việt trong đoạn audio này thành một câu yêu cầu tài chính/mua sắm ngắn gọn, đúng dấu tiếng Việt. Chỉ trả về đúng phần lời nói đã chép, không thêm giải thích.',
                },
                { inlineData: { mimeType: cleanMime, data: cleanB64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0, maxOutputTokens: 256 },
        }),
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!res.ok) {
      return {
        available: false,
        transcript: '',
        rawTranscript: '',
        engine: model,
        reason: `GEMINI_HTTP_${res.status}`,
      };
    }
    const json: any = await res.json();
    const rawTranscript = String(json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '')
      .replace(/^["'`]+|["'`]+$/g, '')
      .trim()
      .slice(0, 500);
    if (!rawTranscript) {
      return { available: false, transcript: '', rawTranscript: '', engine: model, reason: 'EMPTY_TRANSCRIPT' };
    }
    return {
      available: true,
      rawTranscript,
      transcript: normalizeVietnameseMoneySpeech(rawTranscript),
      engine: model,
    };
  } catch {
    return {
      available: false,
      transcript: '',
      rawTranscript: '',
      engine: model,
      reason: 'TRANSCRIBE_REQUEST_FAILED',
    };
  }
}
