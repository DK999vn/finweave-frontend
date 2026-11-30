// FR-DASH-05: chọn danh mục và #Tag cho Tổng quan; giá trị nằm trong URL nên dán link vào tab mới ra cùng kết quả.
import { useMemo } from 'react';
import { useApp } from '../app/context';
import { Button } from '../components/ui';
import { dashboardFilterOptions } from '../domain/dashboard-filter';

export function DashboardFilters() {
  const { store, period, params, setFilter } = useApp();
  const options = useMemo(() => (store ? dashboardFilterOptions(store, period) : { categories: [], tags: [] }), [store, period]);
  const category = params.get('category') ?? '';
  const tag = params.get('tag') ?? '';
  if (!store || (!options.categories.length && !options.tags.length && !category && !tag)) return null;
  return (
    <div className="row dashboard-filters" data-testid="dashboard-filters" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <label className="small" htmlFor="dash-category">Danh mục</label>
      <select id="dash-category" value={category} onChange={e => setFilter({ category: e.target.value || undefined })}>
        <option value="">Tất cả</option>
        {[...new Set([...options.categories, ...(category ? [category] : [])])].map(c => <option key={c} value={c}>{c}</option>)}
      </select>
      <label className="small" htmlFor="dash-tag">#Tag</label>
      <select id="dash-tag" value={tag} onChange={e => setFilter({ tag: e.target.value || undefined })}>
        <option value="">Tất cả</option>
        {[...new Set([...options.tags, ...(tag ? [tag] : [])])].map(t => <option key={t} value={t}>#{t}</option>)}
      </select>
      {(category || tag) && <Button variant="ghost" onClick={() => setFilter({ category: undefined, tag: undefined })}>Bỏ lọc</Button>}
    </div>
  );
}
