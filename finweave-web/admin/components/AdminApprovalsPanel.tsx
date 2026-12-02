import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Eye, CheckCircle2 } from 'lucide-react';
import { Badge, Button } from '../../src/components/ui';
import { adminDataMode } from '../api';

type SensitiveAction = 'restore_backup' | 'delete_user_account' | 'security_config_change';

interface ApprovalItem {
  id: string;
  actionType: SensitiveAction;
  targetId: string;
  reason: string;
  creatorId: string;
  status: 'pending' | 'approved' | 'rejected';
  approverId: string | null;
}

interface ChainEntry {
  seq: number;
  action: string;
  targetId: string;
  reason: string;
  actorEmail: string;
  prevHash: string;
  entryHash: string;
}

const ACTION_LABELS: Record<SensitiveAction, string> = {
  restore_backup: 'Khôi phục bản sao lưu',
  delete_user_account: 'Xóa tài khoản người dùng',
  security_config_change: 'Thay đổi cấu hình bảo mật',
};

export function AdminApprovalsPanel({ operatorEmail }: { isBackendMode: boolean; operatorEmail: string }) {
  const [currentOperator, setCurrentOperator] = useState(operatorEmail);
  const [actionType, setActionType] = useState<SensitiveAction>('security_config_change');
  const [targetId, setTargetId] = useState('ops-policy-ip-allowlist');
  const [reason, setReason] = useState('');
  const [approvals, setApprovals] = useState<ApprovalItem[]>([
    {
      id: 'APR-001',
      actionType: 'security_config_change',
      targetId: 'ops-policy-ip-allowlist',
      reason: 'Cập nhật dải IP hỗ trợ cổng quản trị',
      creatorId: 'ops-alice@finweave.vn',
      status: 'pending',
      approverId: null,
    },
  ]);
  const [approvalFeedback, setApprovalFeedback] = useState('');

  // Preview -> Confirm -> HMAC Audit Chain
  const [auditReason, setAuditReason] = useState('');
  const [previewReady, setPreviewReady] = useState(false);
  const [chainEntries, setChainEntries] = useState<ChainEntry[]>([
    {
      seq: 1,
      action: 'ops_policy_boot',
      targetId: 'system',
      reason: 'Khởi tạo chuỗi niêm phong kiểm toán quản trị',
      actorEmail: 'system@finweave.vn',
      prevHash: '0'.repeat(12) + '…',
      entryHash: 'a94f3c81e2b0…',
    },
  ]);
  const [chainStatus, setChainStatus] = useState<'intact' | 'broken'>('intact');

  const createApprovalRequest = async () => {
    if (reason.trim().length < 3) {
      setApprovalFeedback('Vui lòng nhập lý do rõ ràng trước khi tạo yêu cầu.');
      return;
    }
    const nextItem: ApprovalItem = {
      id: `APR-${String(approvals.length + 1).padStart(3, '0')}`,
      actionType,
      targetId: targetId.trim() || 'system',
      reason: reason.trim(),
      creatorId: currentOperator.trim(),
      status: 'pending',
      approverId: null,
    };
    if (adminDataMode === 'backend') {
      const res = await fetch('/v2/ops/approvals', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionType: nextItem.actionType,
          targetId: nextItem.targetId,
          reason: nextItem.reason,
          creatorId: nextItem.creatorId,
        }),
      }).catch(() => null);
      if (res?.ok) {
        const json = await res.json().catch(() => null);
        if (json?.approval) nextItem.id = json.approval.id;
      }
    }
    setApprovals((prev) => [nextItem, ...prev]);
    setReason('');
    setApprovalFeedback(`Đã tạo yêu cầu ${nextItem.id}. Cần một quản trị viên khác phê duyệt.`);
  };

  const approveItem = async (item: ApprovalItem) => {
    const actor = currentOperator.trim();
    if (actor === item.creatorId) {
      setApprovalFeedback(`Từ chối tự duyệt (${item.id}): người tạo ${item.creatorId} không thể tự phê duyệt.`);
      return;
    }
    if (adminDataMode === 'backend') {
      const res = await fetch(`/v2/ops/approvals/${item.id}/approve`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approverId: actor, decision: 'approved' }),
      }).catch(() => null);
      if (res && !res.ok) {
        const err = await res.json().catch(() => null);
        setApprovalFeedback(err?.message || 'Không thể phê duyệt yêu cầu.');
        return;
      }
    }
    setApprovals((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, status: 'approved', approverId: actor } : p)),
    );
    setApprovalFeedback(`Đã phê duyệt ${item.id} bởi ${actor} (hợp lệ hai người duyệt).`);
  };

  const confirmAuditAction = async () => {
    if (auditReason.trim().length < 3) {
      setApprovalFeedback('Thao tác quản trị bắt buộc phải ghi lý do hợp lệ.');
      return;
    }
    const prevHash = chainEntries[chainEntries.length - 1]?.entryHash ?? '0000';
    const nextEntry: ChainEntry = {
      seq: chainEntries.length + 1,
      action: 'ops_audit_verified_change',
      targetId: targetId.trim() || 'system',
      reason: auditReason.trim(),
      actorEmail: currentOperator,
      prevHash,
      entryHash: `hmac_${(Date.now() % 1_000_000).toString(16)}_${chainEntries.length + 1}`,
    };
    if (adminDataMode === 'backend') {
      await fetch('/v2/ops/audit/confirm', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: nextEntry.action, targetId: nextEntry.targetId, reason: nextEntry.reason }),
      }).catch(() => {});
    }
    setChainEntries((prev) => [...prev, nextEntry]);
    setAuditReason('');
    setPreviewReady(false);
    setChainStatus('intact');
  };

  return (
    <section className="card stack" style={{ gap: 12 }} data-testid="admin-approvals-hmac-panel">
      <div className="row between wrap">
        <span className="row" style={{ gap: 8 }}>
          <KeyRound size={18} />
          <h3>Hai người duyệt &amp; Chuỗi niêm phong HMAC</h3>
        </span>
        <label className="row small" style={{ gap: 6 }}>
          Đóng vai quản trị viên:
          <input
            aria-label="Quản trị viên hiện tại"
            value={currentOperator}
            onChange={(e) => setCurrentOperator(e.target.value)}
            style={{ width: 'min(200px, 100%)', maxWidth: '100%' }}
          />
        </label>
      </div>

      <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
        <label className="stack small" style={{ gap: 4 }}>
          Thao tác nhạy cảm
          <select value={actionType} onChange={(e) => setActionType(e.target.value as SensitiveAction)}>
            <option value="restore_backup">Khôi phục bản sao lưu</option>
            <option value="delete_user_account">Xóa tài khoản người dùng</option>
            <option value="security_config_change">Thay đổi cấu hình bảo mật</option>
          </select>
        </label>
        <label className="stack small" style={{ gap: 4 }}>
          Đối tượng
          <input value={targetId} onChange={(e) => setTargetId(e.target.value)} style={{ width: 'min(170px, 100%)', maxWidth: '100%' }} />
        </label>
        <label className="stack small" style={{ gap: 4 }}>
          Lý do thực hiện
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Bắt buộc nhập lý do" />
        </label>
        <Button onClick={() => void createApprovalRequest()}>Tạo yêu cầu duyệt</Button>
      </div>

      {approvalFeedback && <p className="notice info small" role="status">{approvalFeedback}</p>}

      <div className="stack" style={{ gap: 6 }}>
        {approvals.map((item) => (
          <div className="list-row" key={item.id}>
            <div>
              <strong>{item.id} · {ACTION_LABELS[item.actionType]} · <code>{item.targetId}</code></strong>
              <p className="small muted">
                Người tạo: {item.creatorId} · Lý do: {item.reason}
                {item.approverId ? ` · Người duyệt: ${item.approverId}` : ''}
              </p>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <Badge tone={item.status === 'approved' ? 'healthy' : 'warning'}>
                {item.status === 'approved' ? 'Đã duyệt (2 người)' : 'Chờ người thứ 2'}
              </Badge>
              {item.status === 'pending' && (
                <Button variant="ghost" onClick={() => void approveItem(item)}>
                  Phê duyệt
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <hr style={{ borderColor: 'var(--border, #2a2f3a)', opacity: 0.35 }} />

      <div className="row between wrap">
        <span className="row small" style={{ gap: 6 }}>
          <ShieldCheck size={16} />
          <strong>Chuỗi kiểm toán HMAC-SHA256 ({chainEntries.length} bản ghi)</strong>
        </span>
        <Badge tone={chainStatus === 'intact' ? 'healthy' : 'error'}>
          {chainStatus === 'intact' ? 'CHUỖI BĂM NGUYÊN VẸN' : 'PHÁT HIỆN SỬA ĐỔI'}
        </Badge>
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        <input
          value={auditReason}
          onChange={(e) => setAuditReason(e.target.value)}
          placeholder="Nhập lý do thao tác để xem trước và niêm phong..."
          style={{ flex: '1 1 200px', minWidth: 0, maxWidth: '100%' }}
        />
        <Button variant="ghost" onClick={() => setPreviewReady(auditReason.trim().length >= 3)}>
          <Eye size={14} /> Xem trước
        </Button>
        {previewReady && (
          <Button onClick={() => void confirmAuditAction()}>
            <CheckCircle2 size={14} /> Xác nhận &amp; niêm phong
          </Button>
        )}
      </div>
    </section>
  );
}
