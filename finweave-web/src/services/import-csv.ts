// Nhập sao kê CSV: xem trước trên máy chủ, rồi chuẩn bị lệnh xác nhận cho đúng các dòng đã chọn (FR-TXN-06, UC-14).
import type { Store } from '../domain/model';
import { guessMapping, readCsv, rowProblems, rowValues, viDate, type ChosenColumns, type ImportAmount } from '../domain/import-view';
import { dataMode, queryOptions, services } from './api';

/** Số dòng nhập được trong một lần xác nhận (hợp đồng máy chủ: 100; bản giả lập: 20). */
export const IMPORT_LIMIT = dataMode === 'backend' ? 100 : 20;
export const IMPORT_MAX_BYTES = 65_536;
export type CsvRow = { id: string; index: number; status: 'valid' | 'invalid' | 'duplicate'; title: string; date: string; note: string; money: ImportAmount | null };
export type CsvPreview = { id: string; previewToken: string; workspaceVersion: number; accountId: string; rows: CsvRow[] };

export async function previewCsv({ store, accountId, csv, fileName, chosen, signal }: { store: Store; accountId: string; csv: string; fileName: string; chosen: ChosenColumns; signal?: AbortSignal }): Promise<CsvPreview> {
  const text = csv.replace(/^\uFEFF/, '');
  if (new TextEncoder().encode(text).length > IMPORT_MAX_BYTES) throw Error('File lớn hơn 64 KB. Tách file thành nhiều phần rồi nhập từng phần.');
  const cells = readCsv(text), mapping = guessMapping(cells, chosen), headers = cells[0];
  const account = store.accounts.find((a) => a.id === accountId);
  const limits = { from: [account?.date ?? '', store.tracking].sort().at(-1)!, today: store.clock.slice(0, 10) };
  const { data } = await services.previewImport({ accountId, fileName: fileName.slice(0, 200) || 'sao-ke.csv', csv: text, mapping: { ...mapping, amount: mapping.amount ?? 'amount' }, expectedWorkspaceVersion: store.version }, queryOptions(signal));
  const rows = data.rows.map((row): CsvRow => {
    const raw = rowValues(headers, cells[row.index] ?? [], mapping), known = store.events.find((e) => e.id === row.matchedEventId);
    const note = row.status === 'valid' ? ''
      : row.status === 'duplicate' ? (known ? `Trùng với "${known.description}" ngày ${viDate(known.date)} đã có trong sổ.` : row.matchedEventId ? 'Khoản này đã có trong sổ.' : 'Giống hệt một dòng phía trên trong file.')
      : rowProblems(headers, cells[row.index] ?? [], mapping, limits).join(' ') || 'Dòng này chưa đúng định dạng.';
    return {
      id: row.id, index: row.index, status: row.status, note,
      title: row.normalized?.description || raw.description || 'Chưa có nội dung',
      date: row.normalized ? viDate(row.normalized.date) : raw.date,
      money: row.normalized ? { kind: row.normalized.kind === 'income' ? 'income' : 'expense', amount: row.normalized.amount.value } : null,
    };
  });
  return { id: data.id, previewToken: data.previewToken, workspaceVersion: data.workspaceVersion, accountId, rows };
}

/** Dữ liệu của lệnh nhập. `rows` chỉ dùng để tính bản xem trước trên máy; máy chủ ghi theo bản nó đã giữ. */
export function importCommandData(preview: CsvPreview, selectedRowIds: string[]): Record<string, string> {
  const money = preview.rows.filter((r) => selectedRowIds.includes(r.id)).map((r) => r.money);
  return { batch: preview.id, previewId: preview.id, previewToken: preview.previewToken, workspaceVersion: String(preview.workspaceVersion), selectedRowIds: JSON.stringify(selectedRowIds), rows: JSON.stringify(money) };
}
