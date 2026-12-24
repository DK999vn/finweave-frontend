// Câu báo của màn đăng nhập, đăng ký, nhập mã (FR-AUTH-15: mọi câu báo lỗi có bước tiếp theo).
import { errorMessage } from './error-messages';
import { TURNSTILE_ENABLED } from './turnstile';

type Failure = { code?: unknown; message?: string } | null | undefined;

export function authErrorMessage(error: unknown, screen: string): string {
  const { code, message = '' } = (error as Failure) ?? {};
  const verify = screen === 'verify';
  if (code === 'FORBIDDEN' && TURNSTILE_ENABLED && (screen === 'register' || screen === 'forgot')) {
    return 'Chưa xác minh được kết nối an toàn. Đợi ô kiểm tra hiện dấu tích rồi gửi lại.';
  }
  if (code === 'INVALID_CREDENTIALS') return 'Email hoặc mật khẩu chưa đúng. Nếu chưa có tài khoản, hãy chọn Tạo tài khoản.';
  if (code === 'CHALLENGE_EXPIRED') return 'Mã đã hết hạn sau 10 phút. Bấm "Gửi lại mã" để nhận mã mới.';
  if (code === 'CHALLENGE_INVALID') return 'Mã chưa đúng hoặc không còn dùng được. Xem lại thư mới nhất, hoặc bấm "Gửi lại mã".';
  if (code === 'REAUTH_REQUIRED') return 'Phiên xác nhận đã hết hạn. Hãy đăng nhập lại để nhận mã mới.';
  if (code === 'RATE_LIMITED') return 'Bạn thao tác quá nhiều lần. Đợi một lúc rồi thử lại.';
  if (code === 'TIMEOUT') {
    return verify
      ? 'Máy chủ phản hồi chậm, không phải do mã sai. Mã bạn nhập vẫn được giữ, hãy bấm "Xác nhận mã" lần nữa.'
      : 'Máy chủ phản hồi chậm. Thông tin bạn nhập vẫn được giữ, hãy bấm lại để thử lại.';
  }
  if (code === 'SERVICE_UNAVAILABLE' && errorMessage(message) === errorMessage('SERVICE_UNAVAILABLE') && ['login', 'register', 'forgot'].includes(screen)) {
    return 'Máy chủ chưa gửi được email. Vui lòng thử lại. Nếu lỗi tiếp tục, cần kiểm tra cấu hình dịch vụ email.';
  }
  return message && errorMessage(message);
}
