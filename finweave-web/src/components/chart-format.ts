/** Số tiền rút gọn cho trục biểu đồ, viết kiểu Việt Nam: 60 tr, 1,5 tr, 2,3 tỷ. */
export function compactVnd(value: number, masked?: boolean): string {
  if (masked) return '••• ₫';
  const abs = Math.abs(value), sign = value < 0 ? '-' : '';
  const short = (n: number, digits: number) => sign + n.toLocaleString('vi-VN', { maximumFractionDigits: digits });
  if (abs >= 1_000_000_000) return `${short(abs / 1_000_000_000, 2)} tỷ`;
  if (abs >= 1_000_000) return `${short(abs / 1_000_000, 1)} tr`;
  if (abs >= 1_000) return `${short(abs / 1_000, 0)}k`;
  return `${short(abs, 0)} ₫`;
}
