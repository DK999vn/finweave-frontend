import { dataMode } from './api';
import { realCall, requestOptions } from './real-transport';
import { formatDescriptionWithTag } from '../domain/tag-rules';

export interface ReceiptLineItemDraft {
  lineNo?: number;
  skuCode?: string;
  itemName: string;
  normalizedItem?: string;
  category: string;
  needTier?: 'needs' | 'wants' | 'unexpected';
  quantity?: number;
  unitPriceVnd?: number;
  lineTotalVnd: number;
}

export interface ScreenshotRow {
  index: number;
  amount: string;
  kind: 'income' | 'expense' | 'unknown';
  date: string;
  time: string;
  description: string;
  reference: string;
  bankAccount: string;
  bank: string;
  warnings: string[];
  category?: string;
  customTag?: string;
  counterparty?: string;
  matchedRuleId?: string;
  matchedPattern?: string;
  lineItems?: ReceiptLineItemDraft[];
}

export interface ScreenshotScan {
  id: string;
  accountId: string;
  engine: string;
  language: string;
  imageDigest: string;
  rawText: string;
  expiresAt: string;
  rows: ScreenshotRow[];
  lineItems?: ReceiptLineItemDraft[];
}

export interface ScreenshotResult {
  scanId: string;
  saved: { index: number; eventId: string }[];
  duplicates: { index: number; eventId: string }[];
}

export function screenshotDateError(date:string,earliest:string,today:string):string|null{
  if(!date)return null;
  const display=(value:string)=>value.split('-').reverse().join('/');
  if(date<earliest)return `Ngày ${display(date)} trước ngày bắt đầu ghi nhận ${display(earliest)} của tài khoản. Bỏ chọn giao dịch này để lưu các dòng còn lại, hoặc kiểm tra ngày bắt đầu và số dư đầu kỳ của tài khoản.`;
  if(date>today)return `Ngày ${display(date)} sau ngày hiện tại ${display(today)}. Hãy kiểm tra lại ngày giao dịch.`;
  return null;
}

export async function prepareScreenshot(file: File): Promise<{ mimeType: 'image/jpeg'; imageBase64: string }> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw Error('Chọn ảnh PNG, JPG hoặc WebP tối đa 10 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 24000000) throw Error('Ảnh quá lớn. Hãy cắt vùng chứa giao dịch.');
    for (const maxSide of [2400, 1800, 1440, 1200, 960]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw Error('Không mở được ảnh.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.9, 0.82, 0.72, 0.62, 0.52, 0.42]) {
        const imageBase64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
        if (imageBase64.length <= 218452) return { mimeType: 'image/jpeg', imageBase64 };
      }
    }
    throw Error('Ảnh có quá nhiều nội dung. Hãy cắt ảnh nhỏ hơn để giữ chữ rõ.');
  } finally {
    bitmap.close();
  }
}

export async function fetchLocalOcrStatus(): Promise<{ available: boolean; windowsOcr: boolean; geminiVision: boolean; engines: string[] }> {
  if (dataMode !== 'synthetic_mock') {
    return { available: true, windowsOcr: false, geminiVision: true, engines: ['Server Tesseract OCR (vie+eng)', 'Gemini Vision Multimodal'] };
  }
  try {
    const res = await fetch('/__local/ocr-status');
    if (res.ok) return await res.json();
  } catch {}
  return { available: false, windowsOcr: false, geminiVision: false, engines: [] };
}

export async function scanScreenshot(
  accountId: string,
  file: File,
  signal: AbortSignal,
  context?: { startDate?: string; endDate?: string; geminiKey?: string },
): Promise<ScreenshotScan> {
  const image = await prepareScreenshot(file);
  if (dataMode === 'synthetic_mock') {
    const res = await fetch('/__local/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        mimeType: image.mimeType,
        imageBase64: image.imageBase64,
        startDate: context?.startDate || '2026-01-01',
        endDate: context?.endDate || '2026-11-30',
        ...(context?.geminiKey ? { geminiKey: context.geminiKey } : {}),
      }),
      signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(body.message || 'Không thể đọc ảnh qua bộ OCR cục bộ.');
      err.code = body.code || 'OCR_UNAVAILABLE';
      err.status = res.status;
      throw err;
    }
    return body as ScreenshotScan;
  }
  return (await realCall('scanScreenshot', { accountId, ...image }, { signal })).data as ScreenshotScan;
}

export const saveInput = (
  scan: ScreenshotScan,
  rows: ScreenshotRow[],
  mode: 'auto' | 'reviewed',
  confirmSimilar = false,
) => ({
  scanId: scan.id,
  mode,
  ...(confirmSimilar ? { confirmSimilar: true } : {}),
  rows: rows.map(({ warnings: _w, category, customTag, counterparty: _cp, matchedRuleId: _rid, matchedPattern: _mp, ...fields }) => ({
    ...fields,
    description: formatDescriptionWithTag(fields.description, customTag),
    category: category || 'Chưa phân loại',
  })),
});

export async function saveScreenshot(
  input: ReturnType<typeof saveInput>,
  key: string,
  version: number,
  signal: AbortSignal,
) {
  return (await realCall('saveScreenshot', input, { mutation: requestOptions(key, version), signal })).data as ScreenshotResult;
}
