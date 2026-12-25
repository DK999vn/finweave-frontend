import { ArrowUpRight, History, RotateCcw, ShieldAlert } from 'lucide-react';
import { Badge, Button } from './ui';
import { PrivateText } from '../app/context';
import type { AssistantActionHistoryEntry } from '../services/ai-stage-a-bridge';

export function AiActionHistoryCard({
  entries,
  masked,
  busyId,
  onUndo,
  onNavigate,
}: {
  entries: AssistantActionHistoryEntry[];
  masked: boolean;
  busyId: string;
  onUndo: (entry: AssistantActionHistoryEntry) => void;
  onNavigate: (deepLink: string) => void;
}) {
  if (entries.length === 0) return null;

  const nowMs = Date.now();
  const hasApplied = entries.some((e) => e.status === 'applied');
  return (
    <details className="card" data-testid="ai-action-history" open={hasApplied || undefined}>
      <summary className="row between" style={{ cursor: 'pointer', gap: 8 }}>
        <span className="row" style={{ gap: 6 }}>
          <History size={16} />
          <strong>Lịch sử việc Trợ lý đã làm</strong>
          <Badge>{entries.length}</Badge>
        </span>
        <span className="meta muted small">Hoàn tác một chạm trong 24 giờ</span>
      </summary>
      <div className="stack" style={{ gap: 8, marginTop: 10 }}>
        {entries.slice(0, 10).map((item) => {
          const within24h = nowMs <= Date.parse(item.undoDeadlineIso);
          return (
            <div key={item.id} className="row between card" style={{ padding: '8px 10px', gap: 8, flexWrap: 'wrap' }}>
              <div className="stack" style={{ gap: 2 }}>
                <span className="row small" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <strong><PrivateText replacement="Thao tác đã ẩn">{item.title}</PrivateText></strong>
                  <Badge tone={item.status === 'undone' ? 'unknown' : 'positive'}>
                    {item.status === 'undone' ? 'Đã hoàn tác' : 'Đã áp dụng'}
                  </Badge>
                  {!item.undoable && (
                    <Badge tone="warning">
                      <ShieldAlert size={12} /> Không hoàn tác được
                    </Badge>
                  )}
                </span>
                <span className="meta muted small">
                  {({
                    assistant_add_transaction: 'Ghi giao dịch mới',
                    assistant_update_transaction: 'Cập nhật giao dịch',
                    assistant_reverse_transaction: 'Xóa giao dịch',
                    assistant_upsert_budget: 'Đặt ngân sách tháng',
                    assistant_delete_budget: 'Xóa ngân sách',
                    assistant_update_plan_goal: 'Sửa kế hoạch hoặc mục tiêu',
                    assistant_save_plan_aim: 'Lưu kế hoạch dài hạn',
                    assistant_manage_shared_funds: 'Ghi nợ hoặc quỹ chung',
                    assistant_manage_automation: 'Đặt quy tắc tự động',
                    assistant_configure_wallet: 'Đổi hạn mức Ví AI',
                  } as Record<string, string>)[item.operationId] ?? 'Thao tác Trợ lý'} ·{' '}
                  {new Date(item.createdAtIso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                </span>
                {item.nonUndoableNotice && (
                  <span className="small" style={{ color: 'var(--color-warning)' }}><PrivateText replacement="Lưu ý đã ẩn">{item.nonUndoableNotice}</PrivateText></span>
                )}
              </div>
              <div className="row" style={{ gap: 6 }}>
                {item.status === 'applied' && item.undoable && within24h && (
                  <Button
                    disabled={masked || busyId === item.id}
                    onClick={() => onUndo(item)}
                  >
                    <RotateCcw size={13} />
                    Hoàn tác
                  </Button>
                )}
                {item.status === 'applied' && item.undoable && !within24h && (
                  <Button variant="ghost" disabled={masked} onClick={() => onNavigate('/transactions')}>
                    Đảo thủ công
                  </Button>
                )}
                {item.deepLink && (
                  <Button variant="ghost" disabled={masked} onClick={() => onNavigate(item.deepLink!)}>
                    Mở màn hình <ArrowUpRight size={13} />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </details>
  );
}
