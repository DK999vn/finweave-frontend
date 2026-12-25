export const UNCLASSIFIED = 'Chưa phân loại';
/** Mã mà bản nhập file cũ đã ghi vào sổ. Dòng đã niêm phong không sửa được, nên đổi tên khi đọc ra. */
export const LEGACY_UNCLASSIFIED = 'uncategorized';

/** Đổi danh mục cũ sang tên tiếng Việt cho toàn bộ giao dịch vừa đọc từ sổ. */
export function readableCategories<T extends { events?: { payload: any }[] }>(facts: T): T {
  for (const event of facts.events ?? []) if (event.payload?.category === LEGACY_UNCLASSIFIED) event.payload.category = UNCLASSIFIED;
  return facts;
}
