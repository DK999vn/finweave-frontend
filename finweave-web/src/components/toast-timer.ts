export type ToastTone = 'success' | 'error';
export const TOAST_MS = 5000;

/** Thông báo thành công tự tắt; câu báo lỗi, hoặc khi người dùng đang rê chuột/đang chọn vào, thì giữ. */
export function scheduleDismiss(tone: ToastTone, held: boolean, dismiss: () => void): (() => void) | undefined {
  if (tone === 'error' || held) return undefined;
  const timer = setTimeout(dismiss, TOAST_MS);
  return () => clearTimeout(timer);
}
