/** Ngày lịch (YYYY-MM-DD) theo giờ Việt Nam (+07:00). Cắt chuỗi giờ UTC thì 0–7 giờ sáng ra ngày hôm trước. */
export function vnTodayIso(clockIso?: string | null): string {
  const ms = Date.parse(clockIso || '');
  return new Date((Number.isFinite(ms) ? ms : Date.now()) + 7 * 3600_000).toISOString().slice(0, 10);
}
