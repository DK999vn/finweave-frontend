import { Link } from 'react-router';
import { useApp } from '../app/context';

/**
 * Phản hồi 01/12/2026: gộp "Giao dịch" và "Dữ liệu" thành một trang "Data".
 * Các đường dẫn cũ (/transactions/*, /data/*) vẫn giữ nguyên để liên kết và test không gãy;
 * dải tab này nối chúng thành một trang duy nhất trong thanh điều hướng.
 */
const TABS = [
  { path: '/transactions', label: 'Giao dịch', match: (p: string) => p.startsWith('/transactions') },
  { path: '/data', label: 'Nguồn & quét ảnh', match: (p: string) => p.startsWith('/data') && !p.startsWith('/data/review') },
  { path: '/data/review', label: 'Kiểm tra', match: (p: string) => p.startsWith('/data/review') },
];

export function DataHubTabs() {
  const { location } = useApp();
  return (
    <div className="data-hub-head">
      <h1 className="data-hub-title">Data</h1>
      <nav className="subtabs data-hub-tabs" aria-label="Các phần của trang Data">
        {TABS.map(({ path, label, match }) => {
          const current = match(location.pathname);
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
