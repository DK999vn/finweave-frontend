// UAT giai đoạn 4 (24/12/2026): đối soát phải đọc được, xử lý được và hết việc thì hàng chờ về 0 (FR-DASH-02, FR-TXN-07, FR-TXN-08).
import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/domain/commands';
import { fixture } from '../src/domain/fixtures';
import type { Review, Store } from '../src/domain/model';
import { cashDifference, describeReview, isDeferred, LATER, walletName } from '../src/domain/review-view';
import { deferredItems, reviewQueue, waitingItems } from '../src/domain/review-queue';
import { sendWithLatest } from '../src/services/latest-version';
import { historyLabel, listCategory, spendingCategory } from '../src/domain/event-view';
import { accountLedgerSummary } from '../src/domain/transaction-history';
import { reviewSpec } from '../src/app/review-actions';
import { errorMessage } from '../src/services/error-messages';
import { errorCodes } from 'virtual:finweave-wire-validators';

const run = (s: Store, kind: string, data: Record<string, string>) => applyCommand(s, { kind, data, version: s.version, key: crypto.randomUUID() });
const cashBook = (s: Store) => BigInt(accountLedgerSummary(s, 'cash').balance);
const count = (s: Store, delta: bigint) => run(s, 'cashCount', { account: 'cash', observed: String(cashBook(s) + delta), reason: 'Đếm tiền' });
const openCash = (s: Store) => s.reviews.filter((r) => r.type === 'cash' && r.status === 'open');
const labels = (s: Store, r: Review) => describeReview(s, r).actions.map((a) => a.label);
const JARGON = /observation|review|\bcase\b|\brow\b|preview|reference|requires owner|candidate|event/i;

describe('thẻ đối soát', () => {
  it('thiếu tiền: nói thiếu bao nhiêu và có đúng ba nút', () => {
    const s = count(fixture(), -50000n), [r] = openCash(s), view = describeReview(s, r);
    expect(view.title.replace(/\s/g, ' ')).toBe('Ví Tiền mặt thiếu 50.000 ₫ so với sổ');
    expect(labels(s, r)).toEqual(['Ghi khoản chi quên', 'Chỉnh số dư cho khớp', 'Để sau']);
  });
  it('thừa tiền: không có nút ghi khoản chi quên', () => {
    const s = count(fixture(), 50000n), [r] = openCash(s);
    expect(describeReview(s, r).title.replace(/\s/g, ' ')).toBe('Ví Tiền mặt thừa 50.000 ₫ so với sổ');
    expect(labels(s, r)).toEqual(['Chỉnh số dư cho khớp', 'Để sau']);
  });
  it('số lệch tính theo sổ hiện tại, giống lúc máy chủ xử lý; ghi tay khoản quên xong thì hết lệch', () => {
    let s = count(fixture(), -50000n);
    s = run(s, 'event', { kind: 'expense', account: 'cash', amount: '50000', date: s.clock.slice(0, 10), description: 'Gửi xe', category: 'Đi lại', posting: 'posted' });
    const [r] = openCash(s);
    expect(cashDifference(s, r)!.difference).toBe('0');
    expect(labels(s, r)).toEqual(['Đóng mục này']);
    const closed = run(s, 'resolve', { id: r.id, action: 'adjust', reason: 'Đóng mục này' });
    expect(cashBook(closed)).toBe(cashBook(s));
    expect(closed.events).toHaveLength(s.events.length);
  });
  it('mục cũ có tiêu đề tiếng Anh vẫn hiện tiếng Việt ở mọi loại', () => {
    const s = fixture('F-PENDING');
    for (const type of ['cash', 'transfer', 'pending', 'refund', 'category', 'duplicate', 'quality', 'invalid'] as const)
      for (const event of [undefined, 'PENDING-01'])
        for (const status of ['open', 'resolved'] as const) {
          const r: Review = { id: 'R-X', type, title: type + ' requires owner review', status, event, account: 'cash', observed: '1000', history: [] };
          for (const masked of [false, true]) {
            const view = describeReview(s, r, masked), text = [view.title, view.explain, ...view.actions.map((a) => a.label)].join(' ');
            expect(text).not.toMatch(JARGON);
            expect(view.actions.length > 0).toBe(status === 'open');
            if (masked) expect(text).not.toMatch(/\d/);
          }
        }
  });
  it('form của từng nút không còn từ kỹ thuật và không gài sẵn lý do thử nghiệm', () => {
    const s = fixture('F-PENDING');
    for (const type of ['cash', 'transfer', 'pending', 'refund', 'category', 'duplicate', 'quality', 'invalid'] as const) {
      const r: Review = { id: 'R-X', type, title: 'x', status: 'open', event: 'PENDING-01', account: 'cash', observed: '1000', history: [] };
      for (const { key } of describeReview(s, r).actions) {
        const spec = reviewSpec(s, r, key);
        const text = [spec.title, spec.description, spec.data?.reason, ...spec.fields.flatMap((f) => [f.label, f.hint, f.initial])].join(' ');
        expect(text).not.toMatch(JARGON);
        expect(text).not.toMatch(/thử nghiệm|dữ liệu giả/i);
        expect(spec.data).toMatchObject({ id: 'R-X', action: key });
        expect(Boolean(spec.skipForm)).toBe(spec.fields.length === 0);
      }
    }
  });
  it('chỉ thêm chữ "Ví" cho tài khoản tên Tiền mặt', () => {
    expect([walletName('Tiền mặt'), walletName('Ví cũ'), walletName('BIDV')]).toEqual(['Ví Tiền mặt', 'Ví cũ', 'BIDV']);
  });
});

describe('kiểm đếm và hàng chờ', () => {
  it('đếm khớp thì không tạo mục; đếm lại thì thay mục cũ', () => {
    const start = fixture();
    expect(openCash(count(start, 0n))).toEqual([]);
    const twice = count(count(start, -50000n), -30000n);
    expect(openCash(twice)).toHaveLength(1);
    expect(cashDifference(twice, openCash(twice)[0])!.difference).toBe('-30000');
    expect(openCash(count(twice, 0n))).toEqual([]);
    expect(cashBook(twice)).toBe(cashBook(start));
  });
  it('"Để sau" thì số đếm bớt một nhưng mục vẫn còn để xử lý', () => {
    let s = count(fixture('F-PENDING'), -50000n);
    const [r] = openCash(s), before = waitingItems(s).length;
    s = run(s, 'resolve', { id: r.id, action: 'ignore', reason: LATER });
    expect(isDeferred(openCash(s)[0])).toBe(true);
    expect(waitingItems(s)).toHaveLength(before - 1);
    expect(deferredItems(s).map((i) => i.id)).toEqual([r.id]);
    expect(openCash(s)[0].status).toBe('open');
  });
  it('khoản đã bấm "Không ghi" không quay lại dưới dạng bản nháp', () => {
    const s = fixture('F-PENDING'), pending = s.reviews.find((r) => r.type === 'pending')!;
    const next = run(s, 'resolve', { id: pending.id, action: 'reject', reason: 'Không phải của mình' });
    expect(next.events.find((e) => e.id === pending.event)!.posting).toBe('draft');
    expect(reviewQueue(next)).toHaveLength(reviewQueue(s).length - 1);
    expect(reviewQueue(next).some((i) => i.id === pending.event)).toBe(false);
  });
});

describe('danh mục của giao dịch chuyển tiền', () => {
  it('không hiện nhóm chi tiêu; lọc và tìm theo "Chuyển tiền"', () => {
    const e = { ...fixture('F-TRANSFER').events[0], category: 'Ăn uống' };
    expect(e.kind).toBe('transfer');
    expect(spendingCategory(e)).toBeNull();
    expect(listCategory(e)).toBe('Chuyển tiền');
    expect(spendingCategory({ ...e, kind: 'adjustment', category: 'unknown-adjustment' })).toBeNull();
    expect(spendingCategory({ ...e, kind: 'expense' })).toBe('Ăn uống');
  });
});

describe('sổ đổi ngầm trong lúc người dùng gõ', () => {
  const conflict = () => Object.assign(Error('x'), { code: 'VERSION_CONFLICT' });
  const attempt = (failures: Error[]) => {
    const sent: number[] = [];
    return { sent, run: () => sendWithLatest(1, async () => ({ version: 5 }), async (version) => { sent.push(version); const e = failures.shift(); if (e) throw e; return 'đã lưu'; }) };
  };
  it('đọc lại sổ rồi gửi lại đúng một lần', async () => {
    const once = attempt([conflict()]), twice = attempt([conflict(), conflict()]);
    await expect(once.run()).resolves.toBe('đã lưu');
    expect(once.sent).toEqual([1, 5]);
    await expect(twice.run()).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(twice.sent).toEqual([1, 5]);
  });
  it('lỗi khác, gồm cả chưa rõ đã lưu hay chưa, thì không tự gửi lại', async () => {
    for (const code of ['OUTCOME_UNKNOWN', 'INSUFFICIENT_CASH']) {
      const other = attempt([Object.assign(Error('x'), { code })]);
      await expect(other.run()).rejects.toMatchObject({ code });
      expect(other.sent).toEqual([1]);
    }
  });
});

describe('thông báo lỗi', () => {
  it('mọi mã lỗi của máy chủ thành câu tiếng Việt có việc cần làm', () => {
    expect(errorCodes.length).toBeGreaterThan(30);
    for (const code of errorCodes) {
      const text = errorMessage(code, code);
      expect(text, code).not.toMatch(/[A-Z]{4,}|_/);
      expect(text.length, code).toBeGreaterThan(20);
    }
    expect(errorMessage('MA_LA_CHUA_BIET')).toMatch(/tải lại/);
    expect(errorMessage('Ngày không được ở tương lai.', 'VALIDATION')).toBe('Ngày không được ở tương lai.');
  });
  it('lịch sử không in tên thao tác bằng mã', () => {
    expect(historyLabel('2026-12-24T15:05:00.000Z resolveReviewCase — Để sau')).toBe('24/12/2026 22:05 · Để sau');
    expect(historyLabel('2026-12-24T15:05:00.000Z cashCountReplaced')).toBe('24/12/2026 22:05 · Đã thay bằng lần kiểm đếm mới hơn');
    expect(historyLabel('2026-12-24T15:05:00.000Z someNewAction')).not.toMatch(/someNewAction/);
  });
});
