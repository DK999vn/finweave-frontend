// Lượt rà soát chức năng chính ngày 25/12/2026 trên bản thật (UAT/ra-soat-chuc-nang-chinh-25-12.md): mỗi test là một lỗi đã gặp.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupChanges } from '../src/components/HygieneCleanupModal';
import { computeLocalAssistantHomeSummary } from '../src/domain/ai-proactive';
import { cashflowGraph } from '../src/domain/cashflow';
import { holdingReasonLabel, productLabel, withSignedAdjustments } from '../src/domain/event-view';
import { fixture } from '../src/domain/fixtures';
import { fieldIssues } from '../src/domain/form-rules';
import type { Event, PlanItem } from '../src/domain/model';
import { matchingPlanCandidates, yearFrom } from '../src/domain/planning';
import { parseQuantity, quantityField, quantityIssue } from '../src/domain/quantity-input';
import { costMatchesQuantity, periodEvents, periodPreset } from '../src/domain/selectors';
import { categoriesFor } from '../src/domain/tag-rules';
import { historyEnd } from '../src/domain/transaction-history';
import { computeFinancialBaseline } from '../src/services/ai-advisor';
import { askAiAgent } from '../src/services/ai-agent';
import { toolIdempotencyKey, toolStatesFromHistory, type AssistantActionHistoryEntry } from '../src/services/ai-stage-a-bridge';
import { occurrenceForEvent } from '../src/services/presentation';
import { downloadPrivacyExport } from '../src/services/privacy-api';

const source = (path: string) => readFileSync(path, 'utf8');
const at = (clock: string) => ({ ...fixture(), clock });
const spend = (over: Partial<Event>): Event => ({ id: 'e', kind: 'expense', amount: '100000', date: '2026-12-20', account: 'bank', category: 'Ăn uống', description: 'Ăn trưa', posting: 'posted', reconciliation: 'clear', source: 'manual-owner', version: 1, history: [], ...over });
afterEach(() => vi.unstubAllGlobals());

describe('Kỳ báo cáo và danh sách', () => {
  it('B5: tháng, tháng trước, quý, năm đều theo ngày của sổ', () => {
    const range = (name: string, clock: string) => { const { start, end, label } = periodPreset(name, at(clock)); return [start, end, label]; };
    expect(range('prev', '2027-01-15T08:00:00+07:00')).toEqual(['2026-12-01', '2027-01-01', 'Tháng 12/2026']);
    expect(range('quarter', '2027-02-15T08:00:00+07:00')).toEqual(['2027-01-01', '2027-04-01', 'Quý I/2027']);
    expect(range('quarter', '2026-12-25T08:00:00+07:00')).toEqual(['2026-10-01', '2027-01-01', 'Quý IV/2026']);
    expect(range('year', '2027-02-15T08:00:00+07:00')).toEqual(['2027-01-01', '2028-01-01', 'Năm 2027']);
    expect(range('nov', '2026-12-25T08:00:00+07:00')).toEqual(range('prev', '2026-12-25T08:00:00+07:00'));
  });
  it('B9: khoản ghi nhầm ngày tương lai vẫn nằm trong danh sách và lịch sử để sửa được', () => {
    const store = at('2026-12-25T08:00:00+07:00');
    store.events = [spend({ id: 'today', date: '2026-12-25' }), spend({ id: 'future', date: '2026-12-30' })];
    expect(periodEvents(store, periodPreset('month', store)).map((e) => e.id)).toEqual(['today', 'future']);
    expect(historyEnd(store)).toBe('2026-12-30');
  });
  it('B9: khoản ngày tương lai không được gợi ý gắn vào kế hoạch', () => {
    const store = at('2026-12-25T08:00:00+07:00');
    const plan: PlanItem = { id: 'p', name: 'Ăn', kind: 'expense', amount: '100000', account: 'bank', date: '2026-12-01', end: '2027-11-30', recurrence: 'monthly', day: 1, category: 'Ăn uống', archived: false, version: 1, baselineCash: null, baselineAssets: null, history: [] };
    store.plans = [plan];
    store.events = [spend({ id: 'ok', date: '2026-12-20' }), spend({ id: 'future', date: '2026-12-30' })];
    expect(matchingPlanCandidates(store, plan).map((e) => e.id)).toEqual(['ok']);
  });
  it('B16: phần điều chỉnh trong sơ đồ dòng tiền gọi đúng tên', () => {
    const graph = cashflowGraph([spend({ kind: 'adjustment', amount: '-20000', category: 'Điều chỉnh giảm' })], ['bank']);
    expect(JSON.stringify(graph.nodes)).toContain('Điều chỉnh số dư');
  });
});

describe('Form nhập', () => {
  it('B2: danh mục đi theo loại giao dịch', () => {
    expect(categoriesFor('income')).toContain('Lương');
    expect(categoriesFor('income')).not.toContain('Ăn uống');
    expect(categoriesFor('expense')).toContain('Ăn uống');
    expect(categoriesFor('investment')).toEqual(['Đầu tư', 'Chưa phân loại']);
    expect(categoriesFor('income', 'Tiền thuê nhà')).toContain('Tiền thuê nhà');
  });
  it('B14: số lượng viết kiểu Việt Nam được đổi đúng trước khi gửi', () => {
    expect(['1,5', '1.5', '12.500.000', '1.234,56', '0.125', ' 2 '].map(parseQuantity)).toEqual(['1.5', '1.5', '12500000', '1234.56', '0.125', '2']);
    expect(['', 'abc', '1,2,3', '1.23.4'].map(parseQuantity)).toEqual([null, null, null, null]);
    expect(quantityIssue('-1')).toMatch(/số âm/);
    expect(quantityIssue('1,5')).toBe('');
    expect(parseQuantity(quantityField('1.5'))).toBe('1.5');
    expect(fieldIssues([{ key: 'quantity', label: 'Số lượng', type: 'quantity' } as never], { quantity: 'một chỉ' })).toHaveLength(1);
  });
  it('B8: lịch hàng tháng điền sẵn đúng 12 lần từ ngày bắt đầu', () => {
    expect(['2026-12-25', '2028-02-29', '2027-01-01'].map(yearFrom)).toEqual(['2027-12-24', '2029-02-27', '2027-12-31']);
  });
});

describe('Tài sản và kế hoạch', () => {
  it('B10: mã kỳ hạn lấy từ máy chủ, chọn kỳ gần nhất đã đến', () => {
    const items = [{ item: { id: 'p' }, occurrenceId: 'o1', date: '2026-11-05' }, { item: { id: 'p' }, occurrenceId: 'o2', date: '2026-12-05' }, { item: { id: 'q' }, occurrenceId: 'x', date: '2026-12-06' }];
    expect([occurrenceForEvent(items, 'p', '2026-12-20'), occurrenceForEvent(items, 'p', '2026-11-20'), occurrenceForEvent(items, 'p', '2026-11-01')]).toEqual(['o2', 'o1', undefined]);
  });
  it('B15: đổi số lượng sau khi khai giá vốn thì chưa tính lãi lỗ', () => {
    const cost = { amount: '10000000', quantity: '1' };
    expect([costMatchesQuantity({ cost, quantityAt: '1' }), costMatchesQuantity({ cost, quantityAt: '3' }), costMatchesQuantity({ cost, quantityAt: null })]).toEqual([true, false, false]);
  });
  it('B13: tên loại vàng và lý do đổi số lượng là tiếng Việt', () => {
    expect(productLabel('ring')).toBe('Nhẫn trơn');
    expect(holdingReasonLabel('Investment purchase')).toBe('Mua đầu tư');
    expect(holdingReasonLabel('[ĐÃ XÓA] Đảo giao dịch đầu tư abc')).not.toContain('Đảo');
    expect(withSignedAdjustments([spend({ category: 'fee', description: 'Transfer fee' })])[0]).toMatchObject({ category: 'Phí', description: 'Phí chuyển tiền' });
  });
  it('B3: mức chi tháng lấy từ tháng này, không lấy tổng của kỳ đang xem', () => {
    const store = at('2026-12-25T08:00:00+07:00');
    store.tracking = '2026-10-01';
    store.events = [spend({ id: 'a', date: '2026-10-10', amount: '9000000' }), spend({ id: 'b', date: '2026-12-10', amount: '1000000' })];
    const year = computeFinancialBaseline(store, periodPreset('year', store)), month = computeFinancialBaseline(store, periodPreset('month', store));
    expect(year.monthlyExpenseAvg).toBe(month.monthlyExpenseAvg);
  });
});

describe('Trợ lý AI', () => {
  const entry = (over: Partial<AssistantActionHistoryEntry>): AssistantActionHistoryEntry => ({ id: 'act-1', toolName: 'add_transaction', operationId: 'assistant_add_transaction', title: 'Bún chả', status: 'applied', idempotencyKey: toolIdempotencyKey('nat-1'), createdAtIso: '2026-12-25T08:00:00Z', undoDeadlineIso: '2026-12-26T08:00:00Z', undoable: true, deepLink: null, ...over });
  it('B29: mở lại hội thoại thì thẻ đã ghi vẫn hiện đã ghi, thẻ đã hoàn tác hiện đã hoàn tác', () => {
    expect(toolIdempotencyKey('nat-1')).toBe(toolIdempotencyKey('nat-1'));
    const saved = toolStatesFromHistory(['nat-1', 'nat-2', 'nat-3', 'ocr-1'], [entry({}), entry({ id: 'act-2', idempotencyKey: toolIdempotencyKey('nat-2'), status: 'undone' }), entry({ id: 'act-3', idempotencyKey: toolIdempotencyKey('ocr-1-split-1') })]);
    expect(saved.executed).toEqual({ 'nat-1': true, 'nat-2': true, 'ocr-1': true });
    expect(saved.undone).toEqual({ 'nat-1': false, 'nat-2': true });
    expect(saved.entries['nat-1'].id).toBe('act-1');
    expect(saved.entries['ocr-1']).toBeUndefined();
  });
  it('B31, B33, B37: câu hỏi gửi kèm mã lượt và ngày lương; hết lượt thì báo rõ bằng tiếng Việt', async () => {
    const values: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k.startsWith('finweave.payday') ? '{"day":5}' : values[k] ?? null), setItem: () => {}, removeItem: () => {} });
    const calls: RequestInit[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => { calls.push(init); return new Response(JSON.stringify({ code: 'QUOTA_EXCEEDED', message: 'QUOTA_EXCEEDED' }), { status: 429 }); });
    const abort = new AbortController();
    await expect(askAiAgent({ mode: 'backend', workspaceId: 'w', actorId: 'u', store: fixture(), question: 'Tháng này chi bao nhiêu?', turnId: 'web-12345678', signal: abort.signal })).rejects.toThrow('Bạn đã dùng hết lượt hôm nay');
    expect(JSON.parse(String(calls[0].body))).toMatchObject({ turnId: 'web-12345678', paydayOfMonth: 5 });
    expect(calls[0].signal).toBe(abort.signal);
  });
  it('B31, B33: nút Dừng hủy đúng lượt; lỗi hiện ra và câu hỏi trở lại ô nhập', () => {
    const page = source('src/features/Assistant.tsx');
    expect(page).not.toContain('turns/active/cancel');
    expect(page).not.toContain('}catch{return null;}');
    expect(page).toContain('chat.setDraft(value);setActionError(');
  });
  it('B36: mức góp tính theo mục tiêu gần hạn nhất còn hiệu lực và số tháng còn lại', () => {
    const store = at('2026-12-25T08:00:00+07:00');
    const goal = { name: 'Quỹ', target: '12000000', due: '2027-12-25', status: 'active' as const, allocations: [], history: [] };
    store.goals = [{ ...goal, id: 'old', name: 'Đã lưu trữ', status: 'archived', due: '2027-01-25' }, { ...goal, id: 'g' }];
    const signal = computeLocalAssistantHomeSummary(store, store.clock).radarSignals.find((r) => r.modelId === 'goal_on_track');
    expect(signal?.title).toContain('Quỹ');
    expect(signal?.summary).toContain('trong 12 tháng');
  });
});

describe('Quyền riêng tư', () => {
  it('B20: dọn sổ chỉ đưa ra các thay đổi rõ ràng để người dùng xác nhận', () => {
    const issue = (over: object) => ({ id: 'i', eventId: 'e', type: 'uncategorized', severity: 'medium', title: '', currentDescription: 'GRAB*XYZ', date: '2026-12-20', amountVnd: 50000, ...over }) as never;
    expect(cleanupChanges([issue({ id: 'a', suggestedCategory: 'Đi lại' }), issue({ id: 'b' }), issue({ id: 'c', type: 'possible_duplicate' }), issue({ id: 'd', type: 'dirty_merchant', suggestedCanonicalMerchant: 'Grab' })]).map((i) => i.id)).toEqual(['a', 'd']);
    const page = source('src/features/PrivacyCenter.tsx');
    expect(page).toContain('onClick={openCleanup}');
    expect(page).toContain('onConfirm={(selected) => void handleCleanLedger(selected)}');
  });
  it('B38: tải tệp hỏng thì báo lỗi, không báo đã tải', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 410 }));
    await expect(downloadPrivacyExport('/v2/privacy/export/download/x')).rejects.toThrow('hết hạn');
    vi.stubGlobal('fetch', async () => new Response('a,b', { status: 200, headers: { 'content-type': 'text/csv' } }));
    expect(await downloadPrivacyExport('/v2/privacy/export/download/x')).toEqual({ text: 'a,b', type: 'text/csv' });
  });
  it('B22, B39: cấp quyền hỗ trợ và hủy xóa tài khoản không nuốt lỗi', () => {
    for (const file of ['src/components/PrivacyLineageSupportPanel.tsx', 'src/components/PrivacyExportDeletePanel.tsx']) expect(source(file)).not.toMatch(/await fetch\([\s\S]{0,400}\.catch\(\(\) => \{\}\)/);
  });
  it('B21, B23: trang không còn quy tắc viết cứng và chữ kỹ thuật', () => {
    const text = ['src/features/PrivacyCenter.tsx', 'src/components/PrivacyLineageSupportPanel.tsx', 'src/components/PrivacySections.tsx'].map(source).join('\n');
    for (const word of ['TLS 1.3', 'PII Gate', 'Kill-Switch', 'Merchant Alias', 'Lưu Alias', 'Right to be Forgotten', '(Undo)', 'RFC-4180', 'PostgreSQL', 'Read-Only', 'MERCHANT_RULES_KEY', "({src.scope})"]) expect(text, word).not.toContain(word);
  });
});

describe('Khung ứng dụng', () => {
  it('B24, B25: thanh dưới không chừa cột trống, nền tối đổi cả ô chọn ngày', () => {
    expect(source('src/features/quick-add.css')).not.toContain('repeat(6');
    expect(source('src/design/tokens.css')).toMatch(/\[data-theme='dark'\] \{\s+color-scheme: dark;/);
  });
});
