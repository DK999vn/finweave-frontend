import { Link } from 'react-router';
import { useApp } from '../app/context';
import { dataTabs } from '../features/Devices';

/**
 * Phản hồi 01/12/2026: gộp "Giao dịch" và "Dữ liệu" thành một trang "Data".
 * Các đường dẫn cũ (/transactions/*, /data/*) giữ nguyên để liên kết không gãy; dải tab này nối chúng
 * thành một trang trong thanh điều hướng. Tab con của phần dữ liệu lấy từ dataTabs (gồm Thiết bị khi có).
 */
const TABS = [{ path: '/transactions', label: 'Giao dịch' }, ...dataTabs];

function isCurrent(pathname: string, path: string) {
  if (path === '/transactions') return pathname.startsWith('/transactions');
  if (path === '/data') return pathname === '/data' || pathname.startsWith('/data/sources');
  return pathname.startsWith(path);
}

export function DataHubTabs() {
  const { location } = useApp();
  return (
    <div className="data-hub-head">
      <h1 className="data-hub-title">Data</h1>
      <nav className="subtabs data-hub-tabs" aria-label="Các phần của trang Data">
        {TABS.map(({ path, label }) => {
          const current = isCurrent(location.pathname, path);
          return (
            <Link key={path} to={path + location.search} className={current ? 'active' : ''} aria-current={current ? 'page' : undefined}>
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
