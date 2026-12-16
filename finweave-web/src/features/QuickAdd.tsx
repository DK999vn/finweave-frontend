// FR-TXN-01: nút (+) Ghi nhanh ở giữa thanh điều hướng dưới, mở: form, tiền mặt nhanh, chụp hóa đơn, nói.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Banknote, Camera, Mic, PenLine, Plus } from 'lucide-react';
import { useApp } from '../app/context';
import { useView } from '../app/view';
import { QuickCashModal } from '../components/QuickCashModal';
import './quick-add.css';

export function QuickAddButton({ placement = 'bottom' }: { placement?: 'sidebar' | 'bottom' } = {}) {
  const [open, setOpen] = useState(false);
  const [cash, setCash] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { openAction } = useView();
  const { location } = useApp();
  const nav = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (fn: () => void) => { setOpen(false); fn(); };

  return (
    <div className={`quick-add${placement === 'sidebar' ? ' quick-add--sidebar' : ''}`} ref={wrapRef}>
      <button type="button" className="quick-add-btn" data-testid={placement === 'sidebar' ? 'quick-add-desktop' : 'quick-add'} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Plus size={18} aria-hidden="true" /><span>Ghi nhanh</span>
      </button>
      {open && (
        <div className="quick-add-menu" role="menu" aria-label="Ghi nhanh">
          <button type="button" role="menuitem" onClick={() => go(() => openAction('event'))}><PenLine size={16} aria-hidden="true" />Ghi giao dịch</button>
          <button type="button" role="menuitem" onClick={() => go(() => setCash(true))}><Banknote size={16} aria-hidden="true" />Tiền mặt nhanh</button>
          <button type="button" role="menuitem" onClick={() => go(() => nav('/data' + location.search))}><Camera size={16} aria-hidden="true" />Chụp hóa đơn</button>
          <button type="button" role="menuitem" onClick={() => go(() => nav('/ai' + location.search))}><Mic size={16} aria-hidden="true" />Nói</button>
        </div>
      )}
      <QuickCashModal open={cash} onClose={() => setCash(false)} />
    </div>
  );
}
