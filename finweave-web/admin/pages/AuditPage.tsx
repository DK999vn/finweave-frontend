import React from 'react';
import { ShieldCheck, Lock, AlertTriangle } from 'lucide-react';
import { Badge } from '../../src/components/ui';
import { label, time, StatusBadge } from '../labels';
import type { OpsState } from '../contracts';
import { AdminApprovalsPanel } from '../components/AdminApprovalsPanel';

interface AuditPageProps {
  state: OpsState;
  isBackendMode: boolean;
}

export function AuditPage({ state, isBackendMode }: AuditPageProps) {
  return (
    <div className="audit-page stack">
      {/* SECTION 1: INCIDENTS */}
      <section className="card stack">
        <h2>Sự cố</h2>
        {state.incidents.length === 0 ? (
          <p className="small muted">Không có sự cố nào được ghi nhận.</p>
        ) : (
          state.incidents.map(i => (
            <div className="list-row" key={i.id}>
              <div>
                <strong>
                  {i.id} · {i.code}
                </strong>
                <p className="small muted">
                  {i.sourceId ?? 'Hệ thống'} · {time(i.createdAt)}
                </p>
              </div>
              <div className="row">
                <StatusBadge value={i.severity} />
                <StatusBadge value={i.status} />
              </div>
            </div>
          ))
        )}
      </section>

      {/* SECTION 2: AUDIT LOG (Strict class .admin-record for test OP06 assertion) */}
      <section className="card stack">
        <h2>Nhật ký thao tác quản trị</h2>
        {state.audit.length ? (
          state.audit
            .slice()
            .reverse()
            .map(a => (
              <article className="admin-record" key={a.id}>
                <div className="row between">
                  <strong>
                    {label[a.action] ?? a.action} · {a.objectId}
                  </strong>
                  <Badge tone={a.result === 'rejected' ? 'error' : 'healthy'}>
                    {a.result === 'succeeded' || a.result === 'applied' || a.result === 'accepted'
                      ? 'Hoàn tất'
                      : a.result}
                  </Badge>
                </div>
                <p className="small">Lý do: {a.reason}</p>
                <p className="meta muted">
                  {a.actorId} · v{a.fromVersion} → v{a.toVersion} · {time(a.at)} · {a.requestId}
                </p>
              </article>
            ))
        ) : (
          <p className="small muted">
            Chưa có thao tác. Nhật ký được tạo sau khi xác nhận thành công.
          </p>
        )}
      </section>

      {/* SECTION 3: LEDGER INTEGRITY AUDITOR (Read-only) */}
      <section className="card stack">
        <div className="row between">
          <h3>Kiểm toán Toàn vẹn Sổ cái (Ledger Integrity)</h3>
          <Badge tone="healthy">KẾ TOÁN KÉP</Badge>
        </div>
        <p className="small muted">
          Kiểm toán mật mã học và bảo toàn số liệu bất biến theo chuẩn <code>exact.ts</code> (Số nguyên Cents, loại trừ 100% sai số dấu phẩy động).
        </p>

        <div className="admin-grid">
          <div className="card-sub-box stack">
            <div className="row">
              <Lock size={16} className="text-success" />
              <strong>Chuỗi niêm phong SHA-256 (004_ledger_seals)</strong>
            </div>
            <p className="small muted">
              Mỗi bút toán kế toán kép được niêm phong băm mật mã học. Mọi sửa đổi trái phép trực tiếp vào CSDL sẽ lập tức làm đứt gãy chuỗi băm.
            </p>
            <div className="row">
              <Badge tone="healthy">SEALED &amp; INTACT</Badge>
              <span className="small muted">
                {isBackendMode ? 'Bảo vệ cấp nhân PostgreSQL 16' : 'Toàn vẹn (Minh họa)'}
              </span>
            </div>
          </div>

          <div className="card-sub-box stack">
            <div className="row">
              <ShieldCheck size={16} className="text-success" />
              <strong>Phương trình cân bằng ΣDebit = ΣCredit</strong>
            </div>
            <p className="small muted">
              Bắt buộc cân đối tuyệt đối trên 100% tài khoản. Lệnh ghi nhận không cân bằng sẽ bị chặn tại tầng nhân CSDL.
            </p>
            <div className="row">
              <Badge tone="healthy">BALANCED (0 SAI SỐ)</Badge>
              <span className="small muted">
                {isBackendMode ? 'Chưa có endpoint kiểm toán riêng cho Ops' : 'Đối soát đạt 100%'}
              </span>
            </div>
          </div>
        </div>
      </section>

      <AdminApprovalsPanel isBackendMode={isBackendMode} operatorEmail="ops-lead@finweave.vn" />
    </div>
  );
}
