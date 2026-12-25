// Máy chủ trả mã lỗi (VERSION_CONFLICT, NOT_FOUND…). Người dùng chỉ thấy câu tiếng Việt nói rõ phải làm gì tiếp (FR-TXN-07, NFR về thông báo lỗi).
const RELOAD = 'Hãy tải lại dữ liệu rồi làm lại thao tác này.';
const SIGN_IN = 'Hãy đăng nhập lại để tiếp tục.';
const MESSAGES: Record<string, string> = {
  BAD_REQUEST: 'Thông tin gửi lên chưa đúng. Kiểm tra lại các ô vừa nhập rồi thử lại.',
  VALIDATION: 'Có thông tin chưa hợp lệ. Kiểm tra lại số tiền, ngày và các ô vừa nhập rồi thử lại.',
  UNIT_INCOMPATIBLE: 'Đơn vị, loại tiền hoặc thời điểm chưa khớp với tài sản này. Kiểm tra lại rồi thử lại.',
  INSUFFICIENT_CASH: 'Tài khoản không đủ tiền cho thao tác này. Giảm số tiền hoặc chọn tài khoản khác.',
  VERSION_CONFLICT: 'Số liệu trong sổ vừa thay đổi nên chưa lưu gì. ' + RELOAD,
  STALE_PROPOSAL: 'Số liệu đã thay đổi sau khi bạn xem trước nên chưa lưu gì. ' + RELOAD,
  PREVIEW_EXPIRED: 'Bản xem trước đã hết hạn nên chưa lưu gì. Bấm xem trước lại rồi xác nhận.',
  PREVIEW_MISMATCH: 'Thông tin đã khác với bản xem trước nên chưa lưu gì. Bấm xem trước lại rồi xác nhận.',
  IDEMPOTENCY_CONFLICT: 'Thao tác này đã được gửi trước đó với nội dung khác. ' + RELOAD,
  REPLAY_EXPIRED: 'Thao tác này đã được lưu từ trước. Tải lại dữ liệu để xem kết quả, không cần làm lại.',
  CURSOR_INVALID: 'Danh sách vừa thay đổi trong lúc tải. Hãy tải lại dữ liệu.',
  ACTION_NOT_ALLOWED: 'Không làm được thao tác này với mục đang chọn, có thể mục đã được xử lý rồi. Hãy tải lại dữ liệu để xem trạng thái mới nhất.',
  NOT_FOUND: 'Không tìm thấy mục này, có thể nó đã bị xóa hoặc đã xử lý. Hãy tải lại dữ liệu.',
  FORBIDDEN: 'Bạn chưa được phép làm thao tác này. Hãy tải lại trang; nếu vẫn bị, đăng nhập lại.',
  UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. ' + SIGN_IN,
  REAUTH_REQUIRED: 'Cần xác nhận lại đó là bạn. ' + SIGN_IN,
  REFRESH_REUSE: 'Phiên đăng nhập không còn hiệu lực. ' + SIGN_IN,
  DEVICE_REVOKED: 'Thiết bị này đã bị đăng xuất khỏi tài khoản. ' + SIGN_IN,
  BINDING_CHANGED: 'Kết nối của thiết bị đã thay đổi. ' + SIGN_IN,
  EPOCH_CHANGED: 'Phiên làm việc vừa thay đổi. Hãy tải lại trang rồi thử lại.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu chưa đúng. Kiểm tra lại rồi thử lại.',
  CHALLENGE_INVALID: 'Mã chưa đúng hoặc không còn dùng được. Xem lại thư mới nhất hoặc gửi lại mã.',
  CHALLENGE_EXPIRED: 'Mã đã hết hạn. Bấm gửi lại mã để nhận mã mới.',
  RESET_INVALID: 'Yêu cầu đặt lại mật khẩu không còn dùng được. Hãy gửi yêu cầu mới.',
  PASSWORD_POLICY: 'Mật khẩu chưa đủ mạnh. Dùng ít nhất 15 ký tự và tránh mật khẩu dễ đoán.',
  PASSWORD_MISMATCH: 'Hai lần nhập mật khẩu chưa giống nhau. Hãy nhập lại.',
  CONSENT_REQUIRED: 'Bạn cần đồng ý chia sẻ dữ liệu cho tính năng này trước. Mở mục Quyền riêng tư để bật.',
  ENTITLEMENT_REQUIRED: 'Tính năng này chưa mở cho tài khoản của bạn.',
  PAYLOAD_TOO_LARGE: 'File hoặc nội dung quá lớn. Hãy chọn file nhỏ hơn rồi thử lại.',
  UNSUPPORTED_MEDIA_TYPE: 'Loại file này chưa được hỗ trợ. Hãy chọn file khác.',
  PARSER_UNSUPPORTED: 'Chưa đọc được định dạng này. Hãy chọn file khác hoặc nhập tay.',
  CSV_INVALID: 'File CSV bị lỗi dấu ngoặc kép. Mở file bằng Excel, lưu lại dạng CSV UTF-8 rồi thử lại.',
  CSV_LIMIT: 'File cần một dòng tên cột và từ 1 đến 1.000 giao dịch.',
  CSV_MAPPING_INVALID: 'Tên cột trong file chưa khớp. Mở "Ghép cột" để chọn lại.',
  PREVIEW_ALREADY_CONFIRMED: 'File này vừa được nhập rồi. Tải lại dữ liệu để xem kết quả.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Đợi một lúc rồi thử lại.',
  QUOTA_EXCEEDED: 'Bạn đã dùng hết lượt hôm nay. Hãy thử lại vào ngày mai.',
  SERVICE_UNAVAILABLE: 'Máy chủ đang bận. Vui lòng thử lại sau ít phút.',
  UPSTREAM_UNAVAILABLE: 'Dịch vụ bên ngoài đang không phản hồi. Vui lòng thử lại sau ít phút.',
  RECOVERY_FENCE: 'Hệ thống đang khôi phục dữ liệu nên tạm dừng ghi. Vui lòng thử lại sau ít phút.',
  OUTCOME_UNKNOWN: 'Chưa rõ đã lưu hay chưa. Tải lại dữ liệu để kiểm tra trước khi làm lại.',
  CONTRACT_VERSION_UNSUPPORTED: 'Bạn đang mở bản cũ của ứng dụng. Hãy tải lại trang để dùng bản mới.',
  UPDATE_REQUIRED: 'Bạn đang mở bản cũ của ứng dụng. Hãy cập nhật rồi thử lại.',
  SECURITY_TRANSPORT_NOT_VERIFIED: 'Chưa xác minh được kết nối an toàn. Hãy tải lại trang rồi thử lại.',
  ENDPOINT_NOT_CONFIGURED: 'Ứng dụng chưa kết nối được máy chủ. Hãy thử lại sau.',
  NATIVE_UNAVAILABLE: 'Ứng dụng trên máy chưa sẵn sàng. Hãy đóng ứng dụng, mở lại rồi thử lại.',
  CANCELLED: 'Đã hủy yêu cầu.',
};
const FALLBACK = 'Chưa thực hiện được thao tác này. Hãy tải lại dữ liệu rồi thử lại.';
const isCode = (value: string) => /^[A-Z][A-Z0-9_]{4,}$/.test(value);

/** Câu báo cho người dùng: giữ nguyên câu tiếng Việt có sẵn, đổi mã thô thành câu có bước tiếp theo. */
export function errorMessage(message: string | null | undefined, code?: string | null): string {
  const text = message?.trim() ?? '';
  if (text && !isCode(text)) return text;
  return MESSAGES[text] ?? MESSAGES[code ?? ''] ?? FALLBACK;
}
