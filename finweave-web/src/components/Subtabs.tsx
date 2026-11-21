import { Link } from 'react-router';
import { useApp } from '../app/context';

export function Subtabs({ items }: { items: { path: string; label: string }[] }) {
  const { location } = useApp();
  return <nav className="subtabs" aria-label="Mục con">
    {items.map(({ path, label }) => {
      const current = location.pathname === path;
      return <Link key={path} to={path + location.search} className={current ? 'active' : ''}
        aria-current={current ? 'page' : undefined}>{label}</Link>;
    })}
  </nav>;
}
