// UAT 25/12/2026, nhóm V1–V4 và lỗi nhỏ: tên người thật trong quy tắc mặc định, chữ khó hiểu, cảnh báo trùng không nói trùng với khoản nào.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { action } from '../src/app/actions';
import { AssistantWeeklyRecap } from '../src/components/AssistantWeeklyRecap';
import { applyCommand, findSimilarPostedEvent } from '../src/domain/commands';
import { duplicateWarning, similarDescription } from '../src/domain/duplicate-check';
import { fixture } from '../src/domain/fixtures';
import type { Event, Store } from '../src/domain/model';
import { quoteSourceLabel } from '../src/domain/price-label';
import { day } from '../src/domain/selectors';
import { DEFAULT_TAG_RULES, loadTagRules } from '../src/domain/tag-rules';
import { compactVnd } from '../src/components/chart-format';
import { uatStore } from './so-that.fixture';

const run = (s: Store, kind: string, data: Record<string, string>) => applyCommand(s, { kind, data, version: s.version, key: crypto.randomUUID() });
const source = (path: string) => readFileSync(path, 'utf8');

describe('V1: không có tên người thật trong mã', () => {
  it('quy tắc mặc định theo người chuyển chỉ dùng tên mẫu', () => {
    const people = DEFAULT_TAG_RULES.filter((r) => r.matchField === 'counterparty').map((r) => r.pattern);
    expect(people.filter((p) => !/\bMAU\b/.test(p))).toEqual([]);
  });
  it('máy đã lưu quy tắc cũ thì được gỡ khi mở lại', () => {
    const stored = new Map([['finweave.tagRules.v2', JSON.stringify([{ id: 'RULE-KIEN', pattern: 'X', matchField: 'counterparty', category: 'Thu nhập', customTag: '', autoConfirm: true, hits: 2, updatedAt: '' }, { ...DEFAULT_TAG_RULES[0], id: 'RULE-CUA-TOI' }])]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
    expect(loadTagRules().map((r) => r.id)).toEqual(['RULE-CUA-TOI']);
    expect(stored.get('finweave.tagRules.v2')).not.toContain('RULE-KIEN');
    vi.unstubAllGlobals();
  });
});

describe('V2, V3: chữ và ngày bắt đầu', () => {
  it('hộp thoại không tự ghi "Dữ liệu mô phỏng" khi thiếu mô tả', () => {
    expect(source('src/components/ui.tsx')).not.toContain('Dữ liệu mô phỏng');
  });
  it('lịch thu chi và lịch góp được bắt đầu hôm nay, không được lùi về trước', () => {
    const s = fixture(), today = day(s.clock), before = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
    const plan = { name: 'Tiền mạng', kind: 'expense', amount: '200000', account: 'bank', date: today, end: today, recurrence: 'once', reason: 'Lưu kế hoạch' };
    expect(run(s, 'plan', plan).plans.at(-1)).toMatchObject({ name: 'Tiền mạng', date: today });
    expect(() => run(s, 'plan', { ...plan, date: before })).toThrow('Ngày bắt đầu không được trước hôm nay.');
    const due = new Date(Date.parse(today) + 90 * 86_400_000).toISOString().slice(0, 10);
    const goal = { name: 'Mua laptop', target: '20000000', due, contribution: '1000000', contributionAccount: 'bank', contributionStart: today, contributionDay: String(Number(today.slice(-2))), reason: 'Lưu mục tiêu' };
    expect(run(s, 'goal', goal).goals.at(-1)?.contributionSchedule?.start).toBe(today);
    expect(() => run(s, 'goal', { ...goal, contributionStart: before })).toThrow(/không được trước hôm nay/);
  });
  it('câu báo lỗi và form không còn chữ kỹ thuật tiếng Anh', () => {
    const errors = [...source('src/domain/commands.ts').matchAll(/DomainError\('([^']*)'/g)].map((m) => m[1]);
    const jargon = /\b(business clock|horizon|goal|plan|holding|quote|category|transfer|refund|actual|event|snapshot|archive|match|posted|payload|duplicate|cash|quantity|case|reference|pending|clock|row|type|preview|reversal|fixture)\b/i;
    expect(errors.filter((e) => jargon.test(e))).toEqual([]);
    const s = uatStore(), stock = s.holdings[0].id;
    const forms = (['quote', 'quantity', 'cost', 'planLink'] as const).map((k) => action(s, k, stock));
    const words = forms.flatMap((f) => [f.title, f.description ?? '', ...f.fields.flatMap((x) => [x.label, ...(x.options ?? []).map((o) => o.label)])]).join(' | ');
    expect(words).not.toMatch(/\b(quote|quantity|correction|event|actual|match|item|account|type|metadata|FX)\b/i);
  });
  it('chi tiết tài sản dùng tiếng Việt và tên nguồn giá đọc được', () => {
    const detail = source('src/features/Details.tsx');
    for (const word of ['Holding ·', 'provenance', 'half-up', 'cost basis', 'as-of', 'Thiếu quote', '<dt>Quote', 'Nguồn / time', '<dt>FX', 'purity là metadata']) expect(detail, word).not.toContain(word);
    expect(['pnj-official-sjc', 'btmc-official', 'vndirect-official', 'vndirect-client', 'manual-owner'].map(quoteSourceLabel)).toEqual(['PNJ · giá mua vào', 'BTMC · giá mua vào', 'VNDIRECT · giá khớp', 'VNDIRECT · giá khớp', 'Giá bạn khai báo']);
  });
  it('tài khoản tiền ghi số dư khai báo, không ghi "giá"', () => {
    expect(source('src/features/Home.tsx')).not.toMatch(/a\.source==='manual-owner'\?'Giá bạn khai báo'/);
  });
});

describe('V4: cảnh báo trùng (FR-REC-04)', () => {
  const seed = (description: string, date = '2026-10-31'): Event[] => {
    const s = run(fixture(), 'event', { kind: 'expense', account: 'bank', amount: '20000', date, description, category: 'Đi lại', posting: 'posted' });
    return s.events;
  };
  const find = (events: Event[], description: string, date = '2026-10-31') => findSimilarPostedEvent(events, { accountId: 'bank', kind: 'expense', amountVnd: '20000', date, description });

  it('cùng số tiền nhưng khác nội dung thì không báo', () => {
    expect(find(seed('Gửi xe'), 'Trà sữa')).toBeUndefined();
    expect(similarDescription('Chuyển khoản cho Lan', 'Chuyển khoản tiền nhà tháng 12')).toBe(false);
  });
  it('cùng nội dung, hoặc cùng tên cửa hàng, thì báo', () => {
    expect(find(seed('Gửi xe'), 'gui xe')?.description).toBe('Gửi xe');
    expect(find(seed('Siêu thị FujiMart (VnPay) · 6 món'), 'Nhập tay hóa đơn FujiMart')?.description).toContain('FujiMart');
    expect(find(seed('Gửi xe', '2026-10-29'), 'Gửi xe')).toBeUndefined();
  });
  it('chọn khoản gần ngày nhất và nói rõ khoản nào, ngày nào, bao nhiêu', () => {
    const s = run(run(fixture(), 'event', { kind: 'expense', account: 'bank', amount: '20000', date: '2026-10-30', description: 'Gửi xe máy', category: 'Đi lại', posting: 'posted' }), 'event', { kind: 'expense', account: 'bank', amount: '20000', date: '2026-10-31', description: 'Gửi xe', category: 'Đi lại', posting: 'posted' });
    const hit = find(s.events, 'Gửi xe')!;
    expect(hit.date).toBe('2026-10-31');
    expect(duplicateWarning(hit)).toBe('Có thể trùng: ngày 31/10/2026 bạn đã ghi "Gửi xe", 20.000 ₫, cùng tài khoản này. Nếu là hai khoản khác nhau, cứ bấm Xác nhận.');
  });
});

describe('Lỗi nhỏ', () => {
  it('ẩn số liệu thì không để lộ phần trăm chi tiêu', () => {
    const s = uatStore();
    const html = (masked: boolean) => renderToStaticMarkup(createElement(AssistantWeeklyRecap, { store: s, masked, onPickPrompt: () => {} }));
    expect(html(true)).not.toMatch(/%/);
    expect(source('src/components/AiWorkspaceHud.tsx')).toContain('!masked && delta !== null');
  });
  it('trục biểu đồ viết kiểu Việt Nam', () => {
    expect([60_000_000, 1_500_000, -2_300_000_000, 200_000, 0].map((n) => compactVnd(n))).toEqual(['60 tr', '1,5 tr', '-2,3 tỷ', '200k', '0 ₫']);
    expect(compactVnd(5_000_000, true)).toBe('••• ₫');
  });
  it('thông báo thành công không dùng nền đỏ sẫm', () => {
    expect(source('src/design/layout.css')).not.toContain('#381410');
  });
  it('số tháng dự phòng dùng dấu phẩy', () => {
    expect(source('src/services/ai-advisor.ts')).not.toMatch(/toFixed\(1\)\} tháng/);
  });
  it('cách so trùng ở web và ở máy chủ là cùng một mã', () => {
    const same = (path: string) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
      .split('\n').filter(line => !line.startsWith('// Bản giống hệt ở ')).join('\n');
    expect(same('src/domain/duplicate-check.ts')).toBe(same('../finweave-backend/src/engine/duplicate.ts'));
  });
});
