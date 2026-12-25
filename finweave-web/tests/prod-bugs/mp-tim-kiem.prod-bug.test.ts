// MP · L-C10: tìm "pho" ra cả "Cơm trưa văn phòng" vì khớp chuỗi con sau khi bỏ dấu.
// Test lấy NGUYÊN biểu thức lọc tìm kiếm trong Transactions.tsx ra chạy, nên kiểm đúng code đang chạy trên giao diện.
import { describe, expect, it } from 'vitest';
import { listCategory } from '../../src/domain/event-view';
import { foldVi } from '../../src/domain/vi-text';
import { read } from './ui-scan';

const src = read('finweave-web/src/features/Transactions.tsx');
const expr = src.match(/\(!search\|\|([^&]*?\.includes\([^)]*\([^)]*\)\))\)/)?.[1];

type Ev = { id: string; description: string; reference?: string; category: string };
const matches = (e: Ev, search: string): boolean =>
  // eslint-disable-next-line no-new-func
  new Function('foldVi', 'listCategory', 'e', 'search', `return ${expr};`)(foldVi, listCategory, e, search);

const EVENTS: Ev[] = [
  { id: 'e1', description: 'Phở bò tái', category: 'Ăn uống' },
  { id: 'e2', description: 'Phở gà Hà Nội', category: 'Ăn uống' },
  { id: 'e3', description: 'Cơm trưa văn phòng', category: 'Ăn uống' },
  { id: 'e4', description: 'Thuê phòng gym', category: 'Sức khỏe' },
];
const found = (q: string) => EVENTS.filter(e => matches(e, q)).map(e => e.description);

describe('[MP][L-C10] Tìm giao dịch theo từ, không theo chuỗi con', () => {
  it('[gác] lấy được biểu thức lọc tìm kiếm trong Transactions.tsx', () => {
    expect(expr, 'Không tìm thấy biểu thức lọc search trong Transactions.tsx; cập nhật regex của test').toBeTruthy();
  });
  it('[MP][L-C10] "pho" chỉ ra 2 món phở, không ra "văn phòng" hay "phòng gym"', () => {
    expect(found('pho')).toEqual(['Phở bò tái', 'Phở gà Hà Nội']);
  });
  it('[MP][L-C10] gõ có dấu "phở" ra đúng 2 món phở (hiện cũng ra "phòng" vì bỏ dấu cả câu tìm)', () => {
    expect(found('phở')).toEqual(['Phở bò tái', 'Phở gà Hà Nội']);
  });
  it('[MP][L-C10][gác] "văn phòng" vẫn tìm ra bữa trưa văn phòng', () => {
    expect(found('văn phòng')).toEqual(['Cơm trưa văn phòng']);
  });
});
