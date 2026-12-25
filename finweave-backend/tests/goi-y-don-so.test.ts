// UAT 25/12/2026 trên bản thật: "UAT trả tiền điện" được gợi ý chuyển sang Ăn uống, vì "trả" bỏ dấu thành "tra" rồi bị hiểu là trà.
import assert from 'node:assert/strict';
import test from 'node:test';
import { detectOutlierAndQualityIssues } from '../src/runtime/data-hygiene.ts';

const suggest = (description: string, kind = 'expense', category = 'Chưa phân loại') =>
  detectOutlierAndQualityIssues([{ id: 'x', date: '2026-12-10', kind, amountVnd: 50_000, category, description }], { clockIso: '2026-12-25T08:00:00Z' })
    .issues.find((i) => i.type === 'uncategorized')?.suggestedCategory;

test('Dọn sổ: "trả" không phải trà, tiền nước không phải đồ uống', () => {
  assert.equal(suggest('UAT trả tiền điện'), 'Hóa đơn');
  assert.equal(suggest('Tiền nước tháng 12'), 'Hóa đơn');
  assert.equal(suggest('Trả tiền nhà'), 'Nhà ở');
  assert.equal(suggest('Trả nợ bạn'), 'Khác');
  assert.equal(suggest('Gửi đồ ra phố'), 'Khác');
  assert.equal(suggest('An ninh chung cư'), 'Khác');
  assert.equal(suggest('Trả nợ bạn', 'expense', 'Khác'), undefined, 'đang là Khác và không chắc thì để yên');
});

test('Dọn sổ: ghi chú gõ không dấu và chữ tách dấu vẫn hiểu đúng', () => {
  assert.equal(suggest('tra tien dien'), 'Hóa đơn');
  assert.equal(suggest('tra tien nha'), 'Nhà ở');
  assert.equal(suggest('tra sua'), 'Ăn uống');
  assert.equal(suggest('an trua'), 'Ăn uống');
  assert.equal(suggest('Trả tiền nhà'.normalize('NFD')), 'Nhà ở');
  assert.equal(suggest('Trà đá'.normalize('NFD')), 'Ăn uống');
});

test('Dọn sổ: các gợi ý đang đúng thì giữ nguyên', () => {
  for (const [note, category] of [
    ['Trà sữa', 'Ăn uống'], ['Cơm trưa', 'Ăn uống'], ['Mua nước', 'Ăn uống'], ['Tiền nhà hàng', 'Ăn uống'], ['Đổ xăng', 'Đi lại'], ['Vé gửi xe tháng', 'Đi lại'],
    ['Tiền điện tháng 11', 'Hóa đơn'], ['Nạp điện thoại', 'Hóa đơn'], ['Khám răng', 'Sức khỏe'], ['Mua nước rửa chén', 'Mua sắm'], ['Mua quần áo', 'Mua sắm'],
  ]) assert.equal(suggest(note), category, note);
});

test('Dọn sổ: khoản chi không bị gợi ý thành Thu nhập, khoản thu không bị gợi ý danh mục chi', () => {
  assert.equal(suggest('Trả lương giúp việc'), 'Khác');
  assert.equal(suggest('Hoàn tiền mua hàng', 'income'), 'Thu nhập');
  assert.equal(suggest('Bán bánh cuối tuần', 'income'), 'Thu nhập');
});
