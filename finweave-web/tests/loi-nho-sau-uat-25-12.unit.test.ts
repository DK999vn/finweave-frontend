// Các lỗi nhỏ thấy khi kiểm lại bản thật ngày 25/12/2026 (UAT/ra-soat-chuc-nang-chinh-25-12.md, mục 8).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { action } from '../src/app/actions';
import { cleanupChanges, cleanupLeft } from '../src/components/HygieneCleanupModal';
import { detectOutlierAndQualityIssues } from '../src/domain/data-hygiene';
import { fixture } from '../src/domain/fixtures';
import type { Event, Holding, PlanItem, Store } from '../src/domain/model';
import { matchingPlanCandidates, suggestedPlanEvents } from '../src/domain/planning';

const spend = (over: Partial<Event>): Event => ({ id: 'e', kind: 'expense', amount: '2000', date: '2026-12-25', account: 'cash', category: 'Khác', description: 'Trả tiền điện', posting: 'posted', reconciliation: 'clear', source: 'manual', version: 1, history: [], ...over }) as Event;
const plan = (over: Partial<PlanItem>): PlanItem => ({ id: 'p', name: 'Tiền điện', kind: 'expense', amount: '50000', account: 'cash', date: '2026-12-25', end: '2027-12-24', recurrence: 'monthly', day: 25, category: 'Hóa đơn', archived: false, version: 0, baselineCash: null, baselineAssets: null, history: [], ...over });
const store = (events: Event[], plans: PlanItem[]): Store => ({ ...fixture(), clock: '2026-12-25T15:00:00+07:00', events, plans });
const options = (s: Store, kind: string, id: string, key: string) => action(s, kind, id).fields.find((f) => f.key === key)!.options!.map((o) => o.label);

describe('Gắn giao dịch với kế hoạch', () => {
  const plans = [plan({}), plan({ id: 'other', name: 'Tiền mạng', account: 'bank' }), plan({ id: 'old', name: 'Kế hoạch cũ', archived: true }), plan({ id: 'late', name: 'Bắt đầu sau', date: '2027-01-01' }), plan({ id: 'in', name: 'Lương', kind: 'income' })];
  it('chỉ đưa ra kế hoạch gắn được, không kèm số phiên bản và không mặc định là gỡ', () => {
    const s = store([spend({})], plans);
    expect(options(s, 'planLink', 'e', 'plan')).toEqual(['Tiền điện']);
    expect(action(s, 'planLink', 'e').fields[0].initial).toBe('p');
  });
  it('không có kế hoạch nào khớp thì nói rõ', () => {
    const s = store([spend({ account: 'momo' })], plans);
    expect(options(s, 'planLink', 'e', 'plan')).toEqual(['Không có kế hoạch phù hợp']);
    expect(action(s, 'planLink', 'e').fields[0]).toMatchObject({ initial: '', required: true });
    expect(action(s, 'planLink', 'e').description).toContain('Chưa có kế hoạch');
  });
  it('đang gắn rồi thì chỉ có thể gỡ, và nói đang gắn với kế hoạch nào', () => {
    const s = store([spend({ plan: 'p' })], plans);
    expect(action(s, 'planLink', 'e').fields[0].options).toEqual([{ value: 'unlink', label: 'Gỡ khỏi “Tiền điện”' }]);
  });
  it('chỉ gợi ý khoản đúng số tiền, hoặc cùng danh mục và số tiền gần kế hoạch; danh sách chọn tay vẫn đủ', () => {
    const s = store([spend({ id: 'tra-da', category: 'Ăn uống', amount: '5000', description: 'Trà đá' }), spend({ id: 'internet', category: 'Hóa đơn', amount: '220000' }), spend({ id: 'dien', category: 'Hóa đơn', amount: '48000' }), spend({ id: 'dung-tien', amount: '50000' })], plans);
    expect(suggestedPlanEvents(s, plans[0]).map((e) => e.id)).toEqual(['dung-tien', 'dien']);
    expect(matchingPlanCandidates(s, plans[0]).map((e) => e.id)).toEqual(['dung-tien', 'dien', 'tra-da', 'internet']);
  });
});

describe('Hộp xác nhận nói rõ đang làm với cái gì', () => {
  const s = store([], [plan({})]);
  it('lưu trữ kế hoạch, tài khoản, tài sản đều ghi tên', () => {
    expect(action(s, 'planArchive', 'p').description).toContain('“Tiền điện”');
    expect(action(s, 'accountArchive', s.accounts[0].id).description).toContain(`“${s.accounts[0].name}”`);
    expect(action(s, 'holdingArchive', s.holdings[0].id).description).toContain(`“${s.holdings[0].name}”`);
  });
  it('vàng không có đơn vị cổ phiếu, cổ phiếu không có chỉ và lượng', () => {
    const gold = { ...s.holdings[0], id: 'gold', kind: 'gold', unit: 'chi' } as Holding, stock = { ...s.holdings[0], id: 'stock', kind: 'stock', unit: 'share' } as Holding;
    const both = { ...s, holdings: [gold, stock] };
    for (const kind of ['quantity', 'quote']) {
      expect(options(both, kind, 'gold', 'unit').join(' ')).not.toMatch(/cổ phiếu/i);
      expect(options(both, kind, 'gold', 'unit')).toHaveLength(2);
      expect(options(both, kind, 'stock', 'unit')).toHaveLength(1);
    }
  });
});

describe('Dọn sổ', () => {
  const suggest = (description: string, kind = 'expense') => detectOutlierAndQualityIssues([{ id: 'x', date: '2026-12-10', kind, amountVnd: 50_000, category: 'Chưa phân loại', description }], { clockIso: '2026-12-25T15:00:00+07:00' }).issues.find((i) => i.type === 'uncategorized')?.suggestedCategory;
  it('"trả" không phải trà, tiền nước không phải đồ uống', () => {
    expect(['UAT trả tiền điện', 'Tiền nước tháng 12', 'Trả tiền nhà', 'tra tien nha', 'Trả nợ bạn', 'Trà đá', 'tra sua'].map((d) => suggest(d)))
      .toEqual(['Hóa đơn', 'Hóa đơn', 'Nhà ở', 'Nhà ở', 'Khác', 'Ăn uống', 'Ăn uống']);
    expect(suggest('Bán bánh cuối tuần', 'income')).toBe('Thu nhập');
  });
  it('bản web và bản máy chủ gợi ý danh mục bằng cùng một đoạn mã', () => {
    const part = (path: string) => readFileSync(path, 'utf8').replace(/\r/g, '').match(/const CATEGORY_WORDS[\s\S]*?\n}\n/)?.[0];
    expect(part('src/domain/data-hygiene.ts')).toBeTruthy();
    expect(part('src/domain/data-hygiene.ts')).toBe(part('../finweave-backend/src/runtime/data-hygiene.ts'));
  });
  it('mỗi lần tối đa 5 khoản, còn khoản nào thì báo số còn lại', () => {
    const issues = Array.from({ length: 7 }, (_, i) => ({ id: `i${i}`, type: 'uncategorized', suggestedCategory: 'Hóa đơn' })) as never;
    expect(cleanupChanges(issues)).toHaveLength(5);
    expect(cleanupLeft(issues)).toBe(2);
    expect(cleanupLeft([])).toBe(0);
  });
});

describe('Lịch sử hội thoại', () => {
  it('đổi tên và xóa dùng hộp thoại của app, không dùng hộp của trình duyệt', () => {
    expect(readFileSync('src/components/AssistantHistoryDrawer.tsx', 'utf8')).not.toMatch(/window\.(prompt|confirm)/);
  });
});
