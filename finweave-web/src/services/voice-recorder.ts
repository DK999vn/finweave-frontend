let sharedAudioCtx: AudioContext | null = null;
let lastBufferedAudioBlob: Blob | null = null;

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function detectInAppBrowser(): 'zalo' | 'messenger' | null {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/Zalo/i.test(ua)) return 'zalo';
  if (/FBAN|FBAV|Messenger/i.test(ua)) return 'messenger';
  return null;
}

export function getBufferedRetryAudio(): Blob | null {
  return lastBufferedAudioBlob;
}

export function clearBufferedRetryAudio(): void {
  lastBufferedAudioBlob = null;
}

/** Resamples Float32 PCM from srcRate to 16 kHz mono 16-bit PCM WAV. */
export function encodeMonoWav16k(samples: Float32Array, srcRate: number): Blob {
  const targetRate = 16_000;
  const ratio = Math.max(1, srcRate / targetRate);
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(samples.length - 1, Math.floor(i * ratio));
    const clamped = Math.max(-1, Math.min(1, samples[idx]));
    pcm[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
  }
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, pcm[i], true);
  return new Blob([buffer], { type: 'audio/wav' });
}

export async function requestMicPermissionOnly(): Promise<{ ok: boolean; error?: string }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { ok: false, error: 'Trình duyệt không hỗ trợ ghi âm micro.' };
  }
  try {
    getSharedAudioContext();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
    });
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true };
  } catch {
    return { ok: false, error: 'Quyền micro bị từ chối. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để bật lại Micro.' };
  }
}

export interface VadSessionControls {
  stop: (discard?: boolean) => void;
}

export async function startVadRecorderSession(opts: {
  handsFree: boolean;
  silenceCutMs?: number;
  onRms: (rms: number) => void;
  onNoisyEnvironment: () => void;
  onCountdownSec: (secLeft: number | null) => void;
  onSegmentReady: (wavBlob: Blob) => void;
  onAutoOff: (reason: string) => void;
  onError: (msg: string) => void;
}): Promise<VadSessionControls | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    opts.onError('Trình duyệt không hỗ trợ ghi âm micro.');
    return null;
  }
  const ctx = getSharedAudioContext();
  if (!ctx) {
    opts.onError('Không khởi tạo được AudioContext.');
    return null;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
    });
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const chunks: Float32Array[] = [];
    const silenceMs = Math.min(600, Math.max(400, opts.silenceCutMs ?? 450));
    const startedAt = Date.now();
    let lastSpeechAt = Date.now();
    let speechMsTotal = 0;
    let ambientMeasured = false;
    let ambientRmsSum = 0;
    let ambientFrames = 0;
    let stopped = false;

    const flushSegment = () => {
      if (!chunks.length) return;
      const total = chunks.reduce((s, c) => s + c.length, 0);
      const durMs = (total / ctx.sampleRate) * 1000;
      const merged = new Float32Array(total);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.length;
      }
      chunks.length = 0;
      speechMsTotal = 0;
      opts.onCountdownSec(null);
      if (durMs < 300) return; // FR-VOICE-02: ignore segments < 0.3s
      const wav = encodeMonoWav16k(merged, ctx.sampleRate);
      lastBufferedAudioBlob = wav;
      opts.onSegmentReady(wav);
    };

    const cleanup = () => {
      if (stopped) return;
      stopped = true;
      try { processor.disconnect(); } catch {}
      try { source.disconnect(); } catch {}
      stream.getTracks().forEach((t) => t.stop());
      opts.onCountdownSec(null);
    };

    processor.onaudioprocess = (ev) => {
      if (stopped) return;
      const input = ev.inputBuffer.getChannelData(0);
      let sq = 0;
      for (let i = 0; i < input.length; i++) sq += input[i] * input[i];
      const rms = Math.sqrt(sq / input.length);
      opts.onRms(rms);

      const now = Date.now();
      if (!ambientMeasured && now - startedAt <= 500) {
        ambientRmsSum += rms;
        ambientFrames++;
      } else if (!ambientMeasured) {
        ambientMeasured = true;
        if (ambientFrames > 0 && ambientRmsSum / ambientFrames > 0.08) {
          opts.onNoisyEnvironment();
        }
      }

      const isSpeech = rms > 0.015;
      if (isSpeech) {
        lastSpeechAt = now;
        speechMsTotal += (input.length / ctx.sampleRate) * 1000;
      }
      chunks.push(new Float32Array(input));

      const segDurSec = chunks.reduce((s, c) => s + c.length, 0) / ctx.sampleRate;
      if (segDurSec >= 18 && segDurSec < 20) {
        opts.onCountdownSec(Math.ceil(20 - segDurSec));
      } else if (segDurSec >= 20) {
        if (speechMsTotal >= 300) flushSegment();
        else chunks.length = 0;
        return;
      }

      if (opts.handsFree) {
        if (now - lastSpeechAt >= silenceMs && speechMsTotal >= 300) {
          flushSegment();
        } else if (now - lastSpeechAt >= 60_000) {
          cleanup();
          opts.onAutoOff('Đã tự tắt Rảnh tay sau 60 giây không có giọng nói.');
        }
      }
    };

    source.connect(processor);
    processor.connect(ctx.destination);

    return {
      stop: (discard = false) => {
        if (!discard && speechMsTotal >= 300) flushSegment();
        cleanup();
      },
    };
  } catch {
    opts.onError('Không thể truy cập micro. Vui lòng cấp quyền micro trong cài đặt trình duyệt.');
    return null;
  }
}
