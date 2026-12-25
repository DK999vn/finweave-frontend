import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Database, EyeOff, UserCheck } from 'lucide-react';
import { eventSourceLabel } from '../domain/event-view';
import { dataMode } from '../services/api';
import { changeSupportAccess, fetchSupportAccess, type SupportAccessState } from '../services/privacy-api';
import { Badge, Button } from './ui';

export const DEFAULT_MASKED_OPEN_KEY = 'fw.privacy.default_masked.v1';
const SUPPORT_KEY = 'fw.privacy.support_grant.v1';
const LOCKED: SupportAccessState = { active: false, expiresAtIso: null, logs: [] };
const isBackend = dataMode === 'backend';
const supportTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }) : '');

function loadSupport(): SupportAccessState {
  if (isBackend) return LOCKED;
  try {
    const raw = JSON.parse(localStorage.getItem(SUPPORT_KEY) ?? 'null');
    return raw ?? LOCKED;
  } catch {
    return LOCKED;
  }
}

export function PrivacyLineageSupportPanel({
  lineage,
  masked,
  setMasked,
  onNotice,
}: {
  /** Cùng một bộ đếm với mục Nguồn gốc dữ liệu phía trên, để hai chỗ không ra hai con số. */
  lineage: { totalEvents: number; bySource: { source: string; count: number }[] };
  masked: boolean;
  setMasked: (next: boolean) => void;
  onNotice: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [defaultMaskedOnOpen, setDefaultMaskedOnOpen] = useState(() => {
    try {
      return localStorage.getItem(DEFAULT_MASKED_OPEN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [support, setSupport] = useState<SupportAccessState>(() => loadSupport());
  const [supportKnown, setSupportKnown] = useState(!isBackend);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isBackend) return;
    let alive = true;
    fetchSupportAccess().then((state) => { if (alive) { setSupport(state); setSupportKnown(true); } }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const toggleSupportGrant = async (grant: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const next = isBackend
        ? await changeSupportAccess(grant)
        : { active: grant, expiresAtIso: grant ? new Date(Date.now() + 86_400_000).toISOString() : null, logs: support.logs };
      setSupport(next);
      setSupportKnown(true);
      if (!isBackend) try { localStorage.setItem(SUPPORT_KEY, JSON.stringify(next)); } catch {}
      onNotice(next.active ? 'Đã cho phép hỗ trợ xem trong 24 giờ, chỉ đọc.' : 'Đã thu hồi quyền hỗ trợ ngay.');
    } catch (e) {
      onNotice((grant ? 'Chưa cấp được quyền hỗ trợ. ' : 'Chưa thu hồi được quyền hỗ trợ. ') + (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <section id="lineage-quality" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="row" style={{ gap: 6 }}>
            <Database size={16} /> <h2>Nguồn gốc &amp; chất lượng dữ liệu</h2>
          </span>
          <Link className="btn small" to="/data/review">
            Mở Kiểm tra dữ liệu
          </Link>
        </div>
        <p className="small muted">
          Sổ có {lineage.totalEvents} giao dịch đang có hiệu lực{lineage.bySource.length > 0 && <>: {lineage.bySource.map((x) => `${eventSourceLabel(x.source)} (${x.count})`).join(' · ')}</>}.
        </p>
        <p className="small muted">Tên cửa hàng đã nhớ nằm ở mục 3 phía trên. Quy tắc phân loại khi nhập ảnh nằm ở trang Giao dịch.</p>
      </section>

      <section id="support-access" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="row" style={{ gap: 6 }}>
            <UserCheck size={16} /> <h2>Quyền hỗ trợ có hạn (24 giờ · chỉ đọc)</h2>
          </span>
          <Badge tone={support.active ? 'warning' : 'positive'}>
            {!supportKnown ? 'Đang kiểm tra…' : support.active ? `Đang mở tới ${supportTime(support.expiresAtIso)}` : 'Đang khóa'}
          </Badge>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {!support.active ? (
            <Button disabled={busy || !supportKnown} onClick={() => void toggleSupportGrant(true)}>Cho phép hỗ trợ xem tài khoản (24h)</Button>
          ) : (
            <Button variant="danger" disabled={busy} onClick={() => void toggleSupportGrant(false)}>Thu hồi quyền hỗ trợ</Button>
          )}
        </div>
        {support.logs.length > 0 && (
          <div className="stack" style={{ gap: 4 }}>
            <strong className="small">Nhật ký hỗ trợ đã xem:</strong>
            {support.logs.map((l) => (
              <span key={l.id} className="meta muted small">{supportTime(l.accessedAtIso)} · {l.actorLabel}</span>
            ))}
          </div>
        )}
      </section>

      <section className="card row between" style={{ padding: 12, gap: 8, flexWrap: 'wrap' }}>
        <span className="row small" style={{ gap: 6 }}>
          <EyeOff size={16} />
          <strong>Ẩn số tiền mặc định mỗi lần mở app</strong>
        </span>
        <label className="row small" style={{ gap: 6 }}>
          <input
            type="checkbox"
            checked={defaultMaskedOnOpen}
            onChange={(e) => {
              const v = e.target.checked;
              setDefaultMaskedOnOpen(v);
              try {
                localStorage.setItem(DEFAULT_MASKED_OPEN_KEY, String(v));
              } catch {}
              setMasked(v);
              onNotice(v ? 'Đã bật ẩn số tiền mặc định khi mở app.' : 'Đã tắt ẩn số tiền mặc định khi mở app.');
            }}
          />
          {masked ? 'Đang ẩn số tiền' : 'Đang hiện số tiền'}
        </label>
      </section>
    </div>
  );
}
