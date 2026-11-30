// FR-TXN-01: nút (+) Ghi nhanh ở giữa thanh điều hướng dưới, mở: form, tiền mặt nhanh, chụp hóa đơn, nói.
// Mỗi mục mở màn đã có; giao diện chỉ đủ dùng, tô ở M10.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { useApp } from '../app/context';
import { useView } from '../app/view';
import { QuickCashModal } from '../components/QuickCashModal';
import './quick-add.css';

export function QuickAddButton() {
  const [open, setOpen] = useState(false);
  const [cash, setCash] = useState(false);
  const { openAction } = useView();
  const { location } = useApp();
  const nav = useNavigate();
  const go = (fn: () => void) => { setOpen(false); fn(); };
  return (
    <div className="quick-add">
      <button type="button" className="quick-add-btn" data-testid="quick-add" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Plus size={20} aria-hidden="true" /><span>Ghi nhanh</span>
      </button>
      {open && (
        <div className="quick-add-menu" role="menu" aria-label="Ghi nhanh">
          <button type="button" role="menuitem" onClick={() => go(() => openAction('event'))}>Ghi giao dịch</button>
          <button type="button" role="menuitem" onClick={() => go(() => setCash(true))}>Tiền mặt nhanh</button>
          <button type="button" role="menuitem" onClick={() => go(() => nav('/data' + location.search))}>Chụp hóa đơn</button>
          <button type="button" role="menuitem" onClick={() => go(() => nav('/ai' + location.search))}>Nói</button>
        </div>
      )}
      <QuickCashModal open={cash} onClose={() => setCash(false)} />
    </div>
  );
}
