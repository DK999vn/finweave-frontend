import React, { useEffect, useState } from 'react';
import { Flag, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { Badge, Button } from '../../src/components/ui';
import { adminDataMode } from '../api';

export interface AdminFeatureFlagItem {
  name: string;
  enabled: boolean;
  rolloutPct: number;
  allowlistSubjects: string[];
  owner: string;
  expiresAtIso: string | null;
  description: string;
  expired?: boolean;
}

const DEFAULT_FLAGS: AdminFeatureFlagItem[] = [
  { name: 'ai.assistant.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'platform-ai', expiresAtIso: null, description: 'Công tắc tổng cho Trợ lý AI' },
  { name: 'ai.ocr.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'platform-ai', expiresAtIso: null, description: 'Công tắc OCR hóa đơn / sao kê' },
  { name: 'ai.voice.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'platform-ai', expiresAtIso: null, description: 'Công tắc giọng nói & đọc câu trả lời' },
  { name: 'demo.sandbox.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'growth', expiresAtIso: null, description: 'Dùng thử sandbox đường chậm' },
  { name: 'commerce.advisor.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'commerce', expiresAtIso: null, description: 'Cố vấn chi tiêu trước khi mua' },
  { name: 'offline.queue.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'core', expiresAtIso: null, description: 'Hàng đợi ghi nhận ngoại tuyến' },
  { name: 'commerce.affiliate.enabled', enabled: false, rolloutPct: 0, allowlistSubjects: [], owner: 'commerce', expiresAtIso: null, description: 'Liên kết đối tác có công bố (mặc định tắt)', expired: false },
];

export function FeatureFlagsPage() {
  const [flags, setFlags] = useState<AdminFeatureFlagItem[]>(DEFAULT_FLAGS);
  const [newName, setNewName] = useState('');
  const [newOwner, setNewOwner] = useState('platform');
  const [newExpires, setNewExpires] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (adminDataMode !== 'backend') return;
    fetch('/v2/ops/feature-flags', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.flags)) setFlags(data.flags);
      })
      .catch(() => {});
  }, []);

  const isExpiredFlag = (item: AdminFeatureFlagItem) => {
    if (typeof item.expired === 'boolean') return item.expired;
    return Boolean(item.expiresAtIso && Date.now() > Date.parse(item.expiresAtIso));
  };

  const persistFlag = async (nextFlag: AdminFeatureFlagItem) => {
    const computedExpired = Boolean(nextFlag.expiresAtIso && Date.now() > Date.parse(nextFlag.expiresAtIso));
    const merged = { ...nextFlag, expired: computedExpired };
    setFlags((prev) => {
      const idx = prev.findIndex((f) => f.name === merged.name);
      return idx >= 0 ? prev.map((f) => (f.name === merged.name ? merged : f)) : [merged, ...prev];
    });
    if (adminDataMode === 'backend') {
      await fetch('/v2/ops/feature-flags', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(merged),
      }).catch(() => {});
    }
    setNotice(`Đã cập nhật cờ "${merged.name}" (${merged.enabled ? 'Bật' : 'Tắt'} · ${merged.rolloutPct}%).`);
  };

  const handleAddFlag = async () => {
    const clean = newName.trim();
    if (!clean) return;
    await persistFlag({
      name: clean,
      enabled: true,
      rolloutPct: 10,
      allowlistSubjects: [],
      owner: newOwner.trim() || 'platform',
      expiresAtIso: newExpires ? new Date(newExpires).toISOString() : null,
      description: 'Cờ tính năng tạo từ cổng quản trị',
    });
    setNewName('');
    setNewExpires('');
  };

  const handleDeleteFlag = async (name: string) => {
    setFlags((prev) => prev.filter((f) => f.name !== name));
    if (adminDataMode === 'backend') {
      await fetch(`/v2/ops/feature-flags/${encodeURIComponent(name)}`, {
        method: 'DELETE',
        credentials: 'include',
      }).catch(() => {});
    }
    setNotice(`Đã xóa cờ "${name}".`);
  };

  return (
    <div className="stack" style={{ gap: 12 }} data-testid="admin-feature-flags-page">
      <section className="card stack" style={{ padding: 14, gap: 10 }}>
        <div className="row between wrap">
          <span className="row" style={{ gap: 8 }}>
            <Flag size={18} />
            <h2>Quản lý cờ tính năng (Feature Flags)</h2>
          </span>
          <Badge tone="neutral">{flags.length} cờ đang theo dõi</Badge>
        </div>
        <p className="small muted">
          Mỗi cờ có chủ sở hữu, tỉ lệ triển khai (%), danh sách thử nghiệm và hạn dùng; cờ quá hạn được cảnh báo để dọn dẹp.
        </p>

        <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
          <label className="stack small" style={{ gap: 4 }}>
            Tên cờ mới
            <input
              aria-label="Tên cờ mới"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="vd: ui.receipt_batch_v2"
            />
          </label>
          <label className="stack small" style={{ gap: 4 }}>
            Chủ sở hữu
            <input
              aria-label="Chủ sở hữu cờ"
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              style={{ width: 130 }}
            />
          </label>
          <label className="stack small" style={{ gap: 4 }}>
            Hết hạn (tùy chọn)
            <input
              aria-label="Hết hạn cờ"
              type="date"
              value={newExpires}
              onChange={(e) => setNewExpires(e.target.value)}
            />
          </label>
          <Button onClick={() => void handleAddFlag()}>
            <Plus size={14} /> Tạo cờ
          </Button>
        </div>

        {notice && <p className="notice info small" role="status">{notice}</p>}
      </section>

      <section className="stack" style={{ gap: 8 }}>
        {flags.map((flag) => {
          const expired = isExpiredFlag(flag);
          return (
            <article className="card stack" key={flag.name} style={{ padding: 12, gap: 8 }}>
              <div className="row between wrap">
                <div className="row wrap" style={{ gap: 8 }}>
                  <strong><code>{flag.name}</code></strong>
                  <Badge tone={flag.enabled ? 'healthy' : 'neutral'}>{flag.enabled ? 'Đang bật' : 'Đang tắt'}</Badge>
                  {expired && (
                    <Badge tone="warning">
                      <AlertTriangle size={12} /> Quá hạn dọn dẹp
                    </Badge>
                  )}
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Button
                    variant="ghost"
                    onClick={() => void persistFlag({ ...flag, enabled: !flag.enabled })}
                  >
                    {flag.enabled ? 'Tắt cờ' : 'Bật cờ'}
                  </Button>
                  <Button
                    variant="danger"
                    aria-label={`Xóa cờ ${flag.name}`}
                    onClick={() => void handleDeleteFlag(flag.name)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
              <p className="small muted">{flag.description || 'Không có mô tả'} · Chủ sở hữu: {flag.owner}</p>
              <div className="row wrap" style={{ gap: 12 }}>
                <label className="row small" style={{ gap: 6 }}>
                  Tỉ lệ bật (%):
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={flag.rolloutPct}
                    onChange={(e) =>
                      void persistFlag({
                        ...flag,
                        rolloutPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    style={{ width: 68 }}
                  />
                </label>
                <span className="small muted">
                  Danh sách riêng: {flag.allowlistSubjects.length ? flag.allowlistSubjects.join(', ') : 'Chưa giới hạn'}
                  {flag.expiresAtIso ? ` · Hạn: ${flag.expiresAtIso.slice(0, 10)}` : ''}
                </span>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
