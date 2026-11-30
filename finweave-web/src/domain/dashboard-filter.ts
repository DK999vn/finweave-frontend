// FR-DASH-05: bộ lọc danh mục và #Tag của Tổng quan, lưu trong URL (`category`, `tag`, cùng tên với trang Giao dịch).
// Chỉ lọc phần thu chi và biểu đồ; số dư, tài sản vẫn tính trên toàn bộ sổ (lọc số dư theo danh mục là vô nghĩa).
import type { Event, Period, Store } from './model';
import { snapshot } from './selectors';
import { extractTagFromDescription } from './tag-rules';

export interface DashboardFilter { category?: string | null; tag?: string | null }

export function matchesDashboardFilter(e: Event, f: DashboardFilter): boolean {
  if (f.category && e.category !== f.category) return false;
  if (f.tag && extractTagFromDescription(e.description) !== f.tag) return false;
  return true;
}

export function dashboardSnapshot(store: Store, period: Period, filter: DashboardFilter) {
  const full = snapshot(store, period);
  if (!filter.category && !filter.tag) return full;
  const part = snapshot({ ...store, events: store.events.filter(e => matchesDashboardFilter(e, filter)) }, period);
  return { ...part, cash: full.cash, balances: full.balances, holdings: full.holdings, known: full.known, assets: full.assets };
}

/** Danh sách để chọn: danh mục và #Tag có trong kỳ đang xem. */
export function dashboardFilterOptions(store: Store, period: Period): { categories: string[]; tags: string[] } {
  const events = snapshot(store, period).events;
  const categories = [...new Set(events.filter(e => e.kind === 'expense' || e.kind === 'income' || e.kind === 'refund').map(e => e.category))].sort((a, b) => a.localeCompare(b, 'vi'));
  const tags = [...new Set(events.map(e => extractTagFromDescription(e.description)).filter((t): t is string => Boolean(t)))].sort((a, b) => a.localeCompare(b, 'vi'));
  return { categories, tags };
}
