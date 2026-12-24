// Lưu ảnh ở bản dữ liệu mẫu. Bản thật ghi một lần qua máy chủ, xem saveScreenshot.
import type { Store } from '../domain/model';
import { foldText, formatDescriptionWithTag } from '../domain/tag-rules';
import type { ScreenshotItem, ScreenshotResult, ScreenshotRow, ScreenshotScan } from './screenshots';

export async function saveScreenshotToPrototype(
  store: Store,
  perform: (command: any) => Promise<Store>,
  scan: ScreenshotScan,
  rows: ScreenshotRow[],
  options: { items: ScreenshotItem[]; split?: boolean; confirmSimilar?: boolean },
): Promise<ScreenshotResult> {
  let current = store;
  const receipt = rows[0]!;
  const postings = options.split
    ? options.items.map((item) => ({ ...receipt, amount: item.amount, category: item.category, description: `${receipt.description.split(' · ')[0]} · ${item.name}`, reference: receipt.reference && `${receipt.reference}-${item.lineNo}` }))
    : rows;
  const saved: ScreenshotResult['saved'] = [];
  const duplicates: ScreenshotResult['duplicates'] = [];
  for (const row of postings) {
    const description = formatDescriptionWithTag(row.description, row.customTag);
    const candidates = current.events.filter((ev) => ev.posting === 'posted' && !ev.reversal && ev.account === scan.accountId && ev.kind === row.kind && ev.amount === row.amount && !saved.some((s) => s.eventId === ev.id));
    const same = candidates.find((ev) => ev.date === row.date && (foldText(ev.description) === foldText(description) || (row.reference && ev.reference === row.reference)));
    if (same && !options.confirmSimilar) {
      duplicates.push({ index: row.index, eventId: same.id });
      continue;
    }
    const near = !row.reference && candidates.some((ev) => Math.abs(Date.parse(ev.date) - Date.parse(row.date)) <= 86_400_000);
    if (near && !options.confirmSimilar) throw Object.assign(new Error('SCREENSHOT_POSSIBLE_DUPLICATE'), { code: 'SCREENSHOT_POSSIBLE_DUPLICATE' });
    current = await perform({
      kind: 'event',
      data: { kind: row.kind, account: scan.accountId, amount: row.amount, date: row.date, description, category: row.category, posting: 'posted', reference: row.reference },
      version: current.version,
      key: crypto.randomUUID(),
    });
    saved.push({ index: row.index, eventId: current.events.at(-1)!.id });
  }
  return { scanId: scan.id, saved, duplicates };
}
