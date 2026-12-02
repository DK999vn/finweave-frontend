import { useMemo, useState } from 'react';
import { Search, Trash2, Edit3 } from 'lucide-react';
import { Button } from './ui';
import { PrivateText } from '../app/context';

export interface ConversationRow {
  id: string;
  title: string;
  updatedAt?: string;
}

function formatConvTime(iso?: string): string {
  if (!iso) return 'hôm nay';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'hôm nay';
  const today = new Date().toISOString().slice(0, 10);
  const dIso = d.toISOString().slice(0, 10);
  if (dIso === today) {
    return `hôm nay ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}`;
  }
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
}

export function AssistantHistoryDrawer({
  conversations,
  hasMore,
  fetching,
  masked,
  openDefault,
  disabled,
  onSelect,
  onLoadMore,
  onRename,
  onDelete,
  onDeleteNotice,
}: {
  conversations: ConversationRow[];
  hasMore: boolean;
  fetching: boolean;
  masked: boolean;
  openDefault: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
  onRename?: (id: string, title: string) => void;
  onDelete?: (id: string) => void;
  onDeleteNotice: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [renames, setRenames] = useState<Record<string, string>>({});
  const [deletedIds, setDeletedIds] = useState<string[]>([]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations
      .filter((c) => !deletedIds.includes(c.id))
      .map((c) => ({ ...c, displayTitle: renames[c.id] || c.title.slice(0, 40) }))
      .filter((c) => !q || c.displayTitle.toLowerCase().includes(q));
  }, [conversations, search, renames, deletedIds]);

  const handleDeleteOne = (c: ConversationRow) => {
    const ok = typeof window !== 'undefined' && typeof window.confirm === 'function'
      ? window.confirm('Xóa cuộc trò chuyện này? Các khoản đã ghi vẫn còn trong sổ. Lịch sử việc Trợ lý đã làm được giữ theo FR-AI-GOV-06 để bạn hoàn tác.')
      : true;
    if (!ok) return;
    setDeletedIds((prev) => [...prev, c.id]);
    onDelete?.(c.id);
    onDeleteNotice('Đã xóa hội thoại. Các khoản đã ghi trong sổ vẫn được giữ nguyên.');
  };

  return (
    <details className="assistant-history" open={openDefault || undefined} data-testid="assistant-history-drawer">
      <summary>Lịch sử hội thoại ({visible.length})</summary>
      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
        <div className="row" style={{ gap: 6 }}>
          <Search size={14} />
          <input
            aria-label="Tìm theo tiêu đề hội thoại"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tiêu đề (trên máy)..."
            style={{ flex: 1 }}
          />
        </div>
        <div className="stack" style={{ gap: 6 }}>
          {visible.slice(0, 20).map((c) => (
            <div key={c.id} className="row between" style={{ gap: 6, flexWrap: 'wrap' }}>
              <Button disabled={disabled || masked} onClick={() => onSelect(c.id)}>
                <PrivateText>{c.displayTitle}</PrivateText> · <span className="meta muted">{formatConvTime(c.updatedAt)}</span>
              </Button>
              <div className="row" style={{ gap: 4 }}>
                <Button
                  variant="ghost"
                  aria-label="Đổi tên hội thoại"
                  onClick={() => {
                    const next = typeof window !== 'undefined' && typeof window.prompt === 'function' ? window.prompt('Tiêu đề mới (≤ 40 ký tự):', c.displayTitle) : null;
                    if (next && next.trim()) {
                      const trimmed = next.trim().slice(0, 40);
                      setRenames((prev) => ({ ...prev, [c.id]: trimmed }));
                      onRename?.(c.id, trimmed);
                    }
                  }}
                >
                  <Edit3 size={13} />
                </Button>
                <Button variant="ghost" aria-label="Xóa hội thoại" onClick={() => handleDeleteOne(c)}>
                  <Trash2 size={13} />
                </Button>
              </div>
            </div>
          ))}
          {hasMore && (
            <Button disabled={fetching} onClick={onLoadMore}>
              Tải thêm (20 dòng/trang)
            </Button>
          )}
        </div>
      </div>
    </details>
  );
}
