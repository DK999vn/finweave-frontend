import React, { useState } from 'react';
import { Button } from '../../src/components/ui';
import { label, time, StatusBadge } from '../labels';
import { AdminSourcesPreservationNotice } from '../components/AdminControlsPanels';
import type { OpsState, OpsActionInput } from '../contracts';

interface SourcesPageProps {
  state: OpsState;
  openAction: (value: Omit<OpsActionInput, 'reason'>) => void;
}

export function SourcesPage({ state, openAction }: SourcesPageProps) {
  const [sourceFilter, setSourceFilter] = useState('all');

  const filtered = state.sources.filter(
    s => sourceFilter === 'all' || s.status === sourceFilter
  );

  return (
    <section className="card stack">
      <div className="field admin-filter">
        <label htmlFor="ops-source-filter">Trạng thái nguồn</label>
        <select
          id="ops-source-filter"
          value={sourceFilter}
          onChange={e => setSourceFilter(e.target.value)}
        >
          <option value="all">Tất cả</option>
          <option value="enabled">Đang bật</option>
          <option value="degraded">Cần kiểm tra</option>
          <option value="disabled">Đã tắt</option>
        </select>
      </div>
      <AdminSourcesPreservationNotice />

      {filtered.map(s => (
        <article className="admin-record stack" key={s.id}>
          <div className="row between">
            <h2>{s.name}</h2>
            <StatusBadge value={s.status} />
          </div>
          <dl className="admin-details">
            <dt>Mã nguồn / package</dt>
            <dd>{s.id} / {s.packageName}</dd>
            <dt>Bộ đọc</dt>
            <dd>{s.parserVersion}</dd>
            <dt>Khả năng tương thích</dt>
            <dd>{s.appCompatibility}</dd>
            <dt>Liên kết bị ảnh hưởng</dt>
            <dd>{s.bindings}</dd>
            <dt>Cập nhật thành công gần nhất</dt>
            <dd>{time(s.lastSuccess)}</dd>
            <dt>Mã lỗi</dt>
            <dd>{s.errorCode ?? 'Không có'}</dd>
          </dl>
          <Button
            disabled={s.status === 'disabled'}
            onClick={() => openAction({ action: 'disable_source', id: s.id, expectedVersion: s.version })}
          >
            Tắt nguồn có xác nhận
          </Button>
        </article>
      ))}

      <p className="small muted">
        Bật lại nguồn, chỉnh parser hoặc phát hành parser mới cần quy trình phát hành riêng.
      </p>
    </section>
  );
}
