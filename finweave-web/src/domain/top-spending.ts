/** Nhóm chi lớn nhất trong kỳ; nhiều nhóm bằng nhau thì trả về tất cả. Danh sách vào đã xếp giảm dần theo `net`. */
export function topSpending(cats: readonly { name: string; net: string }[]): { names: string[]; net: string } | null {
  if (!cats.length) return null;
  const net = cats[0].net;
  return { names: cats.filter((c) => c.net === net).map((c) => c.name), net };
}
