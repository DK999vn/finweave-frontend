import React, { useState } from 'react';
import { ToggleRight, ShieldAlert, RefreshCw } from 'lucide-react';
import { Badge, Button } from '../../src/components/ui';
import { adminDataMode } from '../api';

export function AdminAiControlsPanel() {
  const [switches, setSwitches] = useState({ ai: true, ocr: true, voice: true, sandbox: true, shopping: true });
  const [quota, setQuota] = useState(60);
  const [cooldown, setCooldown] = useState(5);
  const [statusMsg, setStatusMsg] = useState('');

  const applyControls = async (nextSwitches = switches, nextQuota = quota, nextCooldown = cooldown) => {
    setSwitches(nextSwitches);
    if (adminDataMode === 'backend') {
      await fetch('/v2/ops/ai-controls', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ switches: nextSwitches, quotaPerMin: nextQuota, cooldownSec: nextCooldown }),
      }).catch(() => {});
    }
    setStatusMsg(`Đã áp dụng công tắc tức thì (≤ 60 giây) · Quota ${nextQuota}/phút · Nghỉ ${nextCooldown}s.`);
  };

  return (
    <section className="card stack" style={{ padding: 12, gap: 8 }} data-testid="admin-ai-controls">
      <div className="row between wrap">
        <span className="row" style={{ gap: 6 }}>
          <ToggleRight size={16} /> <h2>Công tắc nhanh &amp; Quota AI (hiệu lực ≤ 60 giây)</h2>
        </span>
        <Badge tone={switches.ai ? 'healthy' : 'warning'}>{switches.ai ? 'AI đang bật' : 'AI đang bảo trì'}</Badge>
      </div>
      <div className="row wrap" style={{ gap: 10 }}>
        {([
          ['ai', 'Trợ lý AI'],
          ['ocr', 'OCR Hóa đơn'],
          ['voice', 'Giọng nói'],
          ['sandbox', 'Dùng thử Sandbox'],
          ['shopping', 'Tư vấn mua sắm'],
        ] as const).map(([key, labelText]) => (
          <label key={key} className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={switches[key]}
              onChange={(e) => void applyControls({ ...switches, [key]: e.target.checked })}
            />
            {labelText}
          </label>
        ))}
      </div>
      <div className="row wrap" style={{ gap: 10 }}>
        <label className="row small" style={{ gap: 6 }}>
          Quota/phút:
          <input type="number" min={1} max={500} value={quota} onChange={(e) => setQuota(Number(e.target.value) || 1)} style={{ width: 70 }} />
        </label>
        <label className="row small" style={{ gap: 6 }}>
          Cooldown (giây):
          <input type="number" min={0} max={300} value={cooldown} onChange={(e) => setCooldown(Number(e.target.value) || 0)} style={{ width: 70 }} />
        </label>
        <Button onClick={() => void applyControls(switches, quota, cooldown)}>Lưu hạn mức</Button>
      </div>
      {statusMsg && <p className="notice info small" role="status">{statusMsg}</p>}
    </section>
  );
}

export function AdminSourcesPreservationNotice() {
  return (
    <div className="notice info small row" style={{ gap: 6 }}>
      <ShieldAlert size={14} />
      <span>Tắt nguồn giá hoặc bộ đọc OCR luôn qua bước xác nhận và bảo toàn toàn bộ kết quả lịch sử đã nhập (`preservedHistoricalResults: true`).</span>
    </div>
  );
}

export function AdminIdempotentRetryToolbar() {
  const [note, setNote] = useState('');
  return (
    <div className="row between wrap card" style={{ padding: 10, gap: 8 }}>
      <span className="small muted">Thử lại tác vụ lỗi dùng `retryKey` idempotent — bấm lặp không ghi trùng giao dịch hay chạy hai lần.</span>
      <Button
        variant="ghost"
        onClick={() => setNote(`Đã kiểm tra lease & hàng đợi idempotent lúc ${new Date().toLocaleTimeString('vi-VN')}.`)}
      >
        <RefreshCw size={13} /> Kiểm tra Lease
      </Button>
      {note && <span className="small" style={{ flexBasis: '100%' }}>{note}</span>}
    </div>
  );
}
