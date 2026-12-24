// Hướng dẫn lần đầu (UAT giai đoạn 1): tạo tài khoản, có số tiền đầu tiên, rồi xem giới thiệu.
import { describe, expect, it } from 'vitest';
import { tutorialStep } from '../src/domain/tutorial';

const book = (accounts: Array<{ opening: string; archived?: boolean }> = [], events: unknown[] = []) =>
  ({ accounts: accounts.map((a) => ({ archived: false, ...a })), events });

describe('tutorialStep', () => {
  it('sổ trống thì bắt tạo tài khoản', () => expect(tutorialStep(null, book())).toBe('account'));
  it('người đã có tài khoản từ trước thì không thấy hướng dẫn', () => expect(tutorialStep(null, book([{ opening: '0' }]))).toBeNull());
  it('tạo tài khoản 0 đồng thì còn phải ghi số tiền đầu tiên', () => expect(tutorialStep('active', book([{ opening: '0' }]))).toBe('money'));
  it('có số dư đầu kỳ thì sang phần giới thiệu', () => expect(tutorialStep('active', book([{ opening: '20000000' }]))).toBe('tour'));
  it('có giao dịch đầu tiên cũng sang phần giới thiệu', () => expect(tutorialStep('active', book([{ opening: '0' }], [{}]))).toBe('tour'));
  it('tài khoản đã lưu trữ không tính', () => expect(tutorialStep('active', book([{ opening: '5', archived: true }]))).toBe('account'));
  it('làm xong thì không hiện lại, kể cả khi sổ trống', () => expect(tutorialStep('done', book())).toBeNull());
});
