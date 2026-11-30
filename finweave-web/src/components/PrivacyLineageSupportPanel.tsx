import { useState } from 'react';
import { Link } from 'react-router';
import { Database, EyeOff, Trash2, UserCheck } from 'lucide-react';
import type { Store } from '../domain/model';
import { dataMode } from '../services/api';
import { activeWorkspace } from '../services/real-transport';
import { Badge, Button } from './ui';

export const DEFAULT_MASKED_OPEN_KEY = 'fw.privacy.default_masked.v1';
const SUPPORT_KEY = 'fw.privacy.support_grant.v1';
const MERCHANT_RULES_KEY = 'fw.privacy.merchant_rules_edits.v1';

interface SupportGrantState {
  active: boolean;
  expiresAtIso: string | null;
  logs: { id: string; actorLabel: string; accessedAtIso: string; scope: string }[];
}

function loadSupport(): SupportGrantState {
  try {
    const raw = JSON.parse(localStorage.getItem(SUPPORT_KEY) ?? 'null');
    return raw ?? { active: false, expiresAtIso: null, logs: [] };
  } catch {
    return { active: false, expiresAtIso: null, logs: [] };
  }
}

export function PrivacyLineageSupportPanel({
  store,
  masked,
  setMasked,
  onNotice,
}: {
  store?: Store;
  masked: boolean;
  setMasked: (next: boolean) => void;
  onNotice: (msg: string) => void;
}) {
  const [defaultMaskedOnOpen, setDefaultMaskedOnOpen] = useState(() => {
    try {
      return localStorage.getItem(DEFAULT_MASKED_OPEN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [support, setSupport] = useState<SupportGrantState>(() => loadSupport());
  const [rules, setRules] = useState<{ id: string; pattern: string; category: string }[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MERCHANT_RULES_KEY) ?? 'null');
      return Array.isArray(saved)
        ? saved
        : [
            { id: 'r1', pattern: 'highlands|phuc long', category: 'Ăn uống' },
            { id: 'r2', pattern: 'grab|be|xanh sm', category: 'Đi lại' },
          ];
    } catch {
      return [];
    }
  });

  const events = store?.events ?? [];
  const sourceCounts = events.reduce(
    (acc, ev) => {
      const s = (ev.source || 'manual').toLowerCase();
      if (s.includes('ocr')) acc.ocr++;
      else if (s.includes('chat') || s.includes('ai')) acc.chat++;
      else acc.manual++;
      return acc;
    },
    { manual: 0, chat: 0, ocr: 0 },
  );

  const persistRules = (next: { id: string; pattern: string; category: string }[]) => {
    setRules(next);
    try {
      localStorage.setItem(MERCHANT_RULES_KEY, JSON.stringify(next));
    } catch {}
  };

  const toggleSupportGrant = async (grant: boolean) => {
    if (dataMode === 'backend') {
      const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
      const ws = activeWorkspace();
      await fetch(`${base}/v2/privacy/support-access${!grant && ws ? `?workspaceId=${encodeURIComponent(ws)}` : ''}`, {
        method: grant ? 'POST' : 'DELETE',
        credentials: 'include',
        headers: grant ? { 'Content-Type': 'application/json' } : undefined,
        body: grant ? JSON.stringify({ workspaceId: ws }) : undefined,
      }).catch(() => {});
    }
    const next: SupportGrantState = grant
      ? { active: true, expiresAtIso: new Date(Date.now() + 86_400_000).toISOString(), logs: support.logs }
      : { active: false, expiresAtIso: null, logs: support.logs };
    setSupport(next);
    try {
      localStorage.setItem(SUPPORT_KEY, JSON.stringify(next));
    } catch {}
    onNotice(grant ? 'Đã cấp quyền hỗ trợ chỉ đọc trong 24 giờ.' : 'Đã thu hồi quyền hỗ trợ ngay lập tức.');
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <section id="lineage-quality" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="row" style={{ gap: 6 }}>
            <Database size={16} /> <h2>Nguồn gốc &amp; chất lượng dữ liệu</h2>
          </span>
          <Link className="btn small" to="/data">
            Mở Đối soát (`/data`)
          </Link>
        </div>
        <p className="small muted">
          Phân bố nguồn giao dịch trong sổ: Nhập tay ({sourceCounts.manual}) · Trò chuyện AI ({sourceCounts.chat}) · Quét hóa đơn OCR ({sourceCounts.ocr}).
        </p>
        <div className="stack" style={{ gap: 6 }}>
          <strong className="small">Quy tắc cửa hàng đã học (sửa / xóa):</strong>
          {rules.map((r) => (
            <div key={r.id} className="row between card" style={{ padding: '6px 8px', gap: 8, flexWrap: 'wrap' }}>
              <span className="small"><code>{r.pattern}</code> → <strong>{r.category}</strong></span>
              <Button variant="ghost" onClick={() => persistRules(rules.filter((x) => x.id !== r.id))}>
                <Trash2 size={13} /> Xóa quy tắc
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section id="support-access" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="row" style={{ gap: 6 }}>
            <UserCheck size={16} /> <h2>Quyền hỗ trợ có hạn (24 giờ · chỉ đọc)</h2>
          </span>
          <Badge tone={support.active ? 'warning' : 'positive'}>
            {support.active ? `Đang mở tới ${support.expiresAtIso?.slice(0, 16)}` : 'Đang khóa'}
          </Badge>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {!support.active ? (
            <Button onClick={() => void toggleSupportGrant(true)}>Cho phép hỗ trợ xem tài khoản (24h)</Button>
          ) : (
            <Button variant="danger" onClick={() => void toggleSupportGrant(false)}>Thu hồi quyền hỗ trợ</Button>
          )}
        </div>
        {support.logs.length > 0 && (
          <div className="stack" style={{ gap: 4 }}>
            <strong className="small">Nhật ký hỗ trợ đã xem:</strong>
            {support.logs.map((l) => (
              <span key={l.id} className="meta muted small">{l.accessedAtIso} · {l.actorLabel} ({l.scope})</span>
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
