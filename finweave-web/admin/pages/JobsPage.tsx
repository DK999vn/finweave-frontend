import React, { useState } from 'react';
import { Button } from '../../src/components/ui';
import { label, time, StatusBadge, canRetry, type JobItem } from '../labels';
import { AdminIdempotentRetryToolbar } from '../components/AdminControlsPanels';
import type { OpsState, OpsActionInput } from '../contracts';

interface JobsPageProps {
  state: OpsState;
  openAction: (value: Omit<OpsActionInput, 'reason'>) => void;
  onSelectDetail: (job: JobItem) => void;
}

export function JobsPage({ state, openAction, onSelectDetail }: JobsPageProps) {
  const [jobFilter, setJobFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const filtered = state.jobs.filter(j => {
    const matchState = jobFilter === 'all' || j.state === jobFilter;
    const matchType = typeFilter === 'all' || j.type === typeFilter;
    return matchState && matchType;
  });

  return (
    <section className="card stack">
      <div className="row wrap gap-md">
        <div className="field admin-filter">
          <label htmlFor="ops-job-filter">Trạng thái tác vụ</label>
          <select
            id="ops-job-filter"
            value={jobFilter}
            onChange={e => setJobFilter(e.target.value)}
          >
            <option value="all">Tất cả</option>
            {['queued', 'running', 'failed', 'succeeded', 'paused', 'cancelled'].map(s => (
              <option value={s} key={s}>
                {label[s] ?? s}
              </option>
            ))}
          </select>
        </div>

        <div className="field admin-filter">
          <label htmlFor="ops-type-filter">Loại Worker xử lý</label>
          <select
            id="ops-type-filter"
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
          >
            <option value="all">Tất cả loại worker</option>
            <option value="ingestion">Tiếp nhận dữ liệu (OCR)</option>
            <option value="price_refresh">Cập nhật giá (SJC/VN30)</option>
            <option value="sync">Đồng bộ dữ liệu</option>
            <option value="import">Nhập khẩu CSV</option>
            <option value="agent">Trợ lý AI</option>
            <option value="forecast">Dự báo tài chính</option>
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <caption className="sr-only">Metadata tác vụ vận hành</caption>
          <thead>
            <tr>
              <th>Tác vụ</th>
              <th>Nguồn</th>
              <th>Trạng thái</th>
              <th>Lần thử / lease</th>
              <th>Mã lỗi</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(j => (
              <tr key={j.id}>
                <td>
                  <Button variant="ghost" onClick={() => onSelectDetail(j)}>
                    {j.id}
                  </Button>
                  <p className="meta muted">{label[j.type] ?? j.type}</p>
                </td>
                <td>{j.sourceId}</td>
                <td>
                  <StatusBadge value={j.state} />
                </td>
                <td>
                  {j.attempts}
                  <p className="meta muted">
                    {j.leaseUntil ? `Lease: ${time(j.leaseUntil)}` : 'Không có lease'}
                  </p>
                </td>
                <td>{j.errorCode ? label[j.errorCode] ?? j.errorCode : '—'}</td>
                <td>
                  <Button
                    disabled={!canRetry(j, state.sources)}
                    onClick={() => openAction({ action: 'retry_job', id: j.id, expectedVersion: j.version })}
                  >
                    Thử lại
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdminIdempotentRetryToolbar />
      <p className="small muted">
        Chỉ thử lại tác vụ thất bại, không còn lease và nguồn chưa bị tắt. Không có thao tác ép thành công.
      </p>
    </section>
  );
}
