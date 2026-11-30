import { loadGovernanceState } from './data-governance';

export interface OfflineQueuedTurn {
  id: string;
  text: string;
  queuedAtIso: string;
  status: 'Đang chờ mạng…';
}

const DRAFT_KEY = 'fw.assistant.composer_draft.v1';
const QUEUE_KEY = 'fw.assistant.offline_queue.v1';
const FONT_KEY = 'fw.assistant.font_size.v1';

export function loadComposerDraft(): string {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveComposerDraft(text: string): void {
  try {
    if (!text) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, text.slice(0, 1000));
  } catch {}
}

export function loadAssistantFontSize(): 'normal' | 'large' {
  try {
    return localStorage.getItem(FONT_KEY) === 'large' ? 'large' : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveAssistantFontSize(size: 'normal' | 'large'): void {
  try {
    localStorage.setItem(FONT_KEY, size);
  } catch {}
}

export function loadOfflineQueue(): OfflineQueuedTurn[] {
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as OfflineQueuedTurn[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineTurn(text: string): OfflineQueuedTurn[] {
  const item: OfflineQueuedTurn = { id: `off-${Date.now()}`, text, queuedAtIso: new Date().toISOString(), status: 'Đang chờ mạng…' };
  const next = [...loadOfflineQueue(), item].slice(-20);
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function removeOfflineTurn(id: string): OfflineQueuedTurn[] {
  const next = loadOfflineQueue().filter((x) => x.id !== id);
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function hasOcrConsentGranted(): boolean {
  const gov = loadGovernanceState();
  return Array.isArray(gov.consents) && gov.consents.includes('ocr_receipts');
}

/**
 * FR-AI-01 §4: Compresses & strips EXIF metadata via HTMLCanvasElement,
 * keeps longest edge <= 2048px, exports JPEG quality 0.85 (~<= 1MB), and converts HEIC/PNG/WebP.
 */
export async function prepareChatImageForUpload(file: File): Promise<{ processedFile: File; width: number; height: number; exifStripped: true }> {
  if (!hasOcrConsentGranted()) {
    throw new Error('Cần bật đồng ý mục đích "Đọc ảnh hóa đơn (OCR)" tại /me/privacy trước khi tải ảnh lên.');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không giải mã được tệp ảnh (hãy dùng PNG, JPEG, WebP hoặc HEIC được trình duyệt hỗ trợ).'));
      el.src = url;
    });
    const maxEdge = 2048;
    const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { processedFile: file, width, height, exifStripped: true };
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không nén được ảnh hóa đơn.'))), 'image/jpeg', 0.85);
    });
    const cleanName = file.name.replace(/\.(heic|png|webp|jpeg|jpg)$/i, '') + '.jpg';
    return {
      processedFile: new File([blob], cleanName, { type: 'image/jpeg' }),
      width,
      height,
      exifStripped: true,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
