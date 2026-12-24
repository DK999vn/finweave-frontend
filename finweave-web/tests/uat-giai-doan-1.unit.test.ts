// Lỗi ghi nhận ở UAT giai đoạn 1 (24/12/2026): nhập mã báo hết thời gian, câu báo là mã kỹ thuật,
// thông báo không tự tắt, ô tích bị bóp nhỏ.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock('../src/services/real-transport');
  vi.resetModules();
});

/** fetch giả: trả lời sau `ms`, bị hủy đúng như fetch thật khi hết giờ. */
const slowFetch = (ms: number) => vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
  const fail = () => reject(new DOMException('Aborted', 'AbortError'));
  init.signal!.addEventListener('abort', fail, { once: true });
  setTimeout(() => reject(new TypeError('server answered')), ms);
}));

describe('máy chủ chậm ở bước nhập mã', () => {
  for (const operation of ['verifyIdentityChallenge', 'createWorkspace']) {
    it(`${operation} chờ quá 20 giây, không bỏ cuộc sớm`, async () => {
      vi.stubGlobal('window', {});
      vi.stubGlobal('document', { cookie: '' });
      const { realCall } = await import('../src/services/real-transport');
      const { loadValidators } = await import('virtual:finweave-wire-validators' as string);
      await loadValidators[operation]();
      vi.stubGlobal('fetch', slowFetch(30_000));
      vi.useFakeTimers();
      const input = operation === 'createWorkspace'
        ? { trackingStart: '2026-01-01', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh' }
        : { challengeId: 'challenge', code: '123456' };
      const result = realCall(operation, input, { workspaceId: null }).catch((e) => e);
      await vi.advanceTimersByTimeAsync(31_000);
      expect((await result).code).toBe('OFFLINE'); // tới được lúc máy chủ trả lời, không phải TIMEOUT
    });
  }

  it('quá giờ thì tự thử lại một lần với cùng khóa chống trùng', async () => {
    vi.stubEnv('VITE_DATA_MODE', 'backend');
    vi.stubGlobal('window', {});
    const { ApiError } = await import('../src/services/api-error');
    const realCall = vi.fn()
      .mockRejectedValueOnce(new ApiError('quá giờ', 'TIMEOUT', 0, true))
      .mockResolvedValueOnce({ data: { session: { workspaceIds: ['w1'] } } });
    vi.doMock('../src/services/real-transport', () => ({ realCall, selectWorkspace: vi.fn(), activeWorkspace: () => null, requestOptions: (key: string) => ({ idempotencyKey: key }) }));
    const { identityServices, identityOptions } = await import('../src/services/api');
    await identityServices.verifyIdentityChallenge({ challengeId: 'challenge', code: '123456' }, identityOptions());
    expect(realCall).toHaveBeenCalledTimes(2);
    expect(realCall.mock.calls[1][2].mutation).toEqual(realCall.mock.calls[0][2].mutation);
  });
});

describe('câu báo ở màn đăng nhập, đăng ký', () => {
  it.each(['CHALLENGE_INVALID', 'CHALLENGE_EXPIRED', 'REAUTH_REQUIRED', 'RATE_LIMITED', 'TIMEOUT'])('%s hiện tiếng Việt, có bước tiếp theo', async (code) => {
    const { authErrorMessage } = await import('../src/services/auth-errors');
    const text = authErrorMessage({ code, message: code }, 'verify');
    expect(text).not.toContain(code);
    expect(text).toMatch(/bấm|đăng nhập lại|thử lại/i);
  });
});

describe('thông báo nổi', () => {
  it('thành công thì tự tắt sau 5 giây; lỗi hoặc đang rê chuột thì giữ', async () => {
    const { scheduleDismiss } = await import('../src/components/toast-timer');
    vi.useFakeTimers();
    const dismissed = vi.fn(), kept = vi.fn();
    scheduleDismiss('success', false, dismissed);
    scheduleDismiss('error', false, kept);
    scheduleDismiss('success', true, kept);
    vi.advanceTimersByTime(4_999);
    expect(dismissed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dismissed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(kept).not.toHaveBeenCalled();
  });
});

describe('ô tích', () => {
  it('không bị chữ dài bóp nhỏ', () => {
    const css = readFileSync(new URL('../src/design/base.css', import.meta.url), 'utf8');
    expect(css.match(/\.check input \{[^}]*\}/)?.[0]).toContain('flex: none');
  });
});
