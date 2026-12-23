// Đăng ký/đăng nhập hỏng khi backend Render Free đang ngủ (báo cáo 22/12/2026, mục 10).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  AWAKE_FOR_MS, ensureServerAwake, isServerUnavailable, markServerAlive, resetServerWakeup, serverLikelyAwake,
  SERVER_UNREACHABLE_MESSAGE,
} from '../src/services/server-wakeup';

const backend = () => new Response('{"healthy":true}', { status: 200, headers: { 'X-FW-Contract-Revision': 'FW-API-T1-D1J2-005' } });
const renderEdge = (status: number) => new Response('Too Many Requests', { status });

beforeEach(() => {
  vi.useFakeTimers();
  resetServerWakeup();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('máy chủ đang dậy trả 429, 502 rồi mới tới FinWeave: chờ tới khi đúng backend trả lời', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(renderEdge(429))
    .mockResolvedValueOnce(renderEdge(502))
    .mockResolvedValueOnce(backend());
  vi.stubGlobal('fetch', fetch);
  const ready = ensureServerAwake();
  await vi.advanceTimersByTimeAsync(10_000);
  await expect(ready).resolves.toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(serverLikelyAwake()).toBe(true);
});

it('200 không có header phiên bản (trang chờ của Render, index.html) không được coi là máy chủ đã dậy', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(renderEdge(200)).mockResolvedValueOnce(backend());
  vi.stubGlobal('fetch', fetch);
  const ready = ensureServerAwake();
  await vi.advanceTimersByTimeAsync(4_000);
  await ready;
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('nhiều nơi gọi cùng lúc dùng chung một lượt đánh thức; đang thức thì không gọi thêm', async () => {
  const fetch = vi.fn().mockResolvedValue(backend());
  vi.stubGlobal('fetch', fetch);
  await Promise.all([ensureServerAwake(), ensureServerAwake()]);
  await ensureServerAwake();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('quá 90 giây không dậy thì báo lỗi tiếng Việt và cho thử lại', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => renderEdge(502)));
  const failed = expect(ensureServerAwake()).rejects.toMatchObject({ message: SERVER_UNREACHABLE_MESSAGE, code: 'SERVICE_UNAVAILABLE', retryable: true });
  await vi.advanceTimersByTimeAsync(95_000);
  await failed;
  expect(serverLikelyAwake()).toBe(false);
});

it('phản hồi cũ hơn 10 phút thì phải kiểm lại trước khi gửi', () => {
  markServerAlive(1_000);
  expect(serverLikelyAwake(1_000 + AWAKE_FOR_MS - 1)).toBe(true);
  expect(serverLikelyAwake(1_000 + AWAKE_FOR_MS)).toBe(false);
});

it('chỉ lỗi kết nối mới được giữ phiên; phiên hết hạn thật vẫn phải xóa', () => {
  for (const code of ['SERVICE_UNAVAILABLE', 'TIMEOUT', 'OFFLINE', 'OUTCOME_UNKNOWN']) expect(isServerUnavailable({ code })).toBe(true);
  for (const error of [{ code: 'UNAUTHENTICATED' }, { code: 'FORBIDDEN' }, new Error('SESSION_CHANGED'), null]) expect(isServerUnavailable(error)).toBe(false);
});
