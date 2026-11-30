// FR-TXN-02: tìm không dấu ("pho" ra "Phở Thìn"). Bỏ dấu tiếng Việt, đ → d, chữ thường.
export function foldVi(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}
