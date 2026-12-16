/** Che mọi chuỗi số tiền trong văn bản khi bật chế độ Ẩn số tiền (FR-PRIV-08). */
export function maskMoneyInText(value: string, masked = true): string {
  if (!masked || !value) return value;
  return value
    .replace(/\d[\d.,]*\s*(?:₫|vnd|đồng|dong|triệu|trieu|tỷ|ty|tr|đ|k)(?=$|[\s.,;:!?/)\]])/giu, '•••• ₫')
    .replace(/\d{1,3}(?:\.\d{3})+(?=\s|$|[.,;:!?/)])/g, '••••');
}
