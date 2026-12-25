// Số lượng và giá người dùng gõ theo cách viết Việt Nam: dấu phẩy là phần lẻ, dấu chấm ngăn hàng nghìn
// ("1,5" chỉ, "12.500.000" đồng). Máy chủ chỉ nhận dạng "1.5", "12500000" nên phải đổi trước khi gửi (UAT 25/12, B14).
import { D, quantityLabel } from './selectors';

/** Đổi về dạng máy chủ nhận; không đọc được thì trả null. Giữ dấu âm để báo đúng lý do. */
export function parseQuantity(raw: string): string | null {
  const text = raw.replace(/[\s₫đ]/g, '');
  const grouped = /^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text);
  const plain = grouped ? text.replace(/\./g, '').replace(',', '.') : text.replace(',', '.');
  if (!/^-?\d{1,18}(\.\d+)?$/.test(plain)) return null;
  return D(plain).toFixed();
}

/** Câu báo lỗi cho ô số lượng hoặc giá; rỗng là dùng được. */
export function quantityIssue(raw: string): string {
  const value = parseQuantity(raw);
  if (value === null) return 'Nhập một số, ví dụ 1,5 hoặc 12.500.000.';
  if (D(value).lt(0)) return 'Không nhận số âm. Nhập số từ 0 trở lên.';
  if (D(value).decimalPlaces() > 8) return 'Tối đa 8 chữ số sau dấu phẩy.';
  return '';
}

/** Giá trị điền sẵn trong ô: viết như người dùng sẽ gõ. */
export const quantityField = (value?: string) => (value && parseQuantity(value.replace('.', ',')) !== null ? quantityLabel(value) : value ?? '');
