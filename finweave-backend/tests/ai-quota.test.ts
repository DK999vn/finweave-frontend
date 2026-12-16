// Hạn mức lượt AI: tính mốc ngày/tuần theo giờ Việt Nam và quyết định chặn (src/runtime/ai-quota.ts). Không cần CSDL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aiQuotaPolicy, decideAiQuota, DEFAULT_AI_DAILY_LIMIT, DEFAULT_AI_WEEKLY_LIMIT, formatVnResetTime, vnQuotaWindows } from '../src/runtime/ai-quota.ts';

const vn = (iso: string) => Date.parse(iso + '+07:00');

test('mốc ngày và tuần theo giờ Việt Nam: 01:30 thứ Tư 16/12/2026', () => {
  const w = vnQuotaWindows(vn('2026-12-16T01:30:00'));
  assert.equal(w.dayStart, vn('2026-12-16T00:00:00'));
  assert.equal(w.nextDay, vn('2026-12-17T00:00:00'));
  assert.equal(w.weekStart, vn('2026-12-14T00:00:00'), 'tuần bắt đầu thứ Hai 14/12');
  assert.equal(w.nextWeek, vn('2026-12-21T00:00:00'));
});

test('23:59 Chủ nhật vẫn thuộc tuần cũ; 00:00 thứ Hai sang tuần mới', () => {
  assert.equal(vnQuotaWindows(vn('2026-12-20T23:59:00')).weekStart, vn('2026-12-14T00:00:00'));
  assert.equal(vnQuotaWindows(vn('2026-12-21T00:00:00')).weekStart, vn('2026-12-21T00:00:00'));
});

test('giờ mở lại viết tiếng Việt, dd/mm/yyyy', () => {
  assert.equal(formatVnResetTime(vn('2026-12-17T00:00:00')), '00:00 thứ Năm 17/12/2026');
  assert.equal(formatVnResetTime(vn('2026-12-21T00:00:00')), '00:00 thứ Hai 21/12/2026');
});

test('cấu hình: mặc định, đọc từ môi trường, giá trị sai thì dùng mặc định', () => {
  const d = aiQuotaPolicy({});
  assert.equal(d.daily, DEFAULT_AI_DAILY_LIMIT);
  assert.equal(d.weekly, DEFAULT_AI_WEEKLY_LIMIT);
  const p = aiQuotaPolicy({ FW_AI_DAILY_LIMIT: '5', FW_AI_WEEKLY_LIMIT: 'abc', FW_AI_UNLIMITED_EMAILS: 'Admin@FinWeave.vn, test@x.vn' });
  assert.equal(p.daily, 5);
  assert.equal(p.weekly, DEFAULT_AI_WEEKLY_LIMIT);
  assert.deepEqual([...p.unlimitedEmails], ['admin@finweave.vn', 'test@x.vn']);
});

const policy = { daily: 3, weekly: 10, unlimitedEmails: new Set(['admin@finweave.vn']) };
const now = vn('2026-12-16T15:00:00');

test('còn lượt thì cho qua', () => {
  assert.deepEqual(decideAiQuota(policy, { email: 'u@x.vn', usedToday: 2, usedThisWeek: 2, nowMs: now }), { allowed: true, unlimited: false });
});

test('hết lượt ngày: QUOTA_EXCEEDED 429, báo giờ mở lại 00:00 hôm sau', () => {
  const d = decideAiQuota(policy, { email: 'u@x.vn', usedToday: 3, usedThisWeek: 3, nowMs: now });
  assert.equal(d.allowed, false);
  assert.equal(d.error?.code, 'QUOTA_EXCEEDED');
  assert.equal(d.error?.status, 429);
  assert.match(d.error!.message, /hết 3 lượt hỏi Trợ lý AI hôm nay/);
  assert.match(d.error!.message, /00:00 thứ Năm 17\/12\/2026/);
  assert.equal(d.error?.retryAfterSeconds, 9 * 3600);
});

test('hết lượt tuần: báo mở lại 00:00 thứ Hai, retryAfter không quá 1 ngày (giới hạn hợp đồng)', () => {
  const d = decideAiQuota(policy, { email: 'u@x.vn', usedToday: 0, usedThisWeek: 10, nowMs: now });
  assert.equal(d.allowed, false);
  assert.match(d.error!.message, /hết 10 lượt hỏi Trợ lý AI của tuần này/);
  assert.match(d.error!.message, /00:00 thứ Hai 21\/12\/2026/);
  assert.equal(d.error?.retryAfterSeconds, 86_400);
  assert.ok(d.error!.message.length <= 500, 'thông báo lỗi tối đa 500 ký tự theo hợp đồng');
});

test('tài khoản admin trong danh sách không bị giới hạn (không phân biệt hoa thường)', () => {
  assert.deepEqual(decideAiQuota(policy, { email: 'ADMIN@finweave.vn', usedToday: 999, usedThisWeek: 999, nowMs: now }), { allowed: true, unlimited: true });
});

test('hạn mức 0 nghĩa là tắt AI cho người dùng thường', () => {
  const d = decideAiQuota({ ...policy, daily: 0 }, { email: 'u@x.vn', usedToday: 0, usedThisWeek: 0, nowMs: now });
  assert.equal(d.allowed, false);
});
