import { useMemo, useState } from 'react';
import { Search, Trash2, Edit3 } from 'lucide-react';
import { Button, Modal } from './ui';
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
  const vnDay = (x: Date) => new Date(x.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  if (vnDay(d) === vnDay(new Date())) {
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
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations
      .filter((c) => !deletedIds.includes(c.id))
      .map((c) => ({ ...c, displayTitle: renames[c.id] || c.title.slice(0, 40) }))
      .filter((c) => !q || c.displayTitle.toLowerCase().includes(q));
  }, [conversations, search, renames, deletedIds]);

  const saveTitle = () => {
    const title = renaming?.title.trim();
    if (!renaming || !title) return;
    setRenames((prev) => ({ ...prev, [renaming.id]: title }));
    onRename?.(renaming.id, title);
    setRenaming(null);
  };
  const confirmDelete = () => {
    if (!deleting) return;
    setDeletedIds((prev) => [...prev, deleting.id]);
    onDelete?.(deleting.id);
    onDeleteNotice('Đã xóa hội thoại. Các khoản đã ghi trong sổ vẫn được giữ nguyên.');
    setDeleting(null);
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
                  disabled={masked}
                  onClick={() => setRenaming({ id: c.id, title: c.displayTitle })}
                >
                  <Edit3 size={13} />
                </Button>
                <Button variant="ghost" aria-label="Xóa hội thoại" onClick={() => setDeleting({ id: c.id, title: c.displayTitle })}>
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
      {renaming && (
        <Modal open onClose={() => setRenaming(null)} title="Đổi tên hội thoại" description="Tên dài tối đa 40 ký tự.">
          <form onSubmit={(e) => { e.preventDefault(); saveTitle(); }}>
            <div className="field">
              <label htmlFor="conversation-title">Tên mới</label>
              <input id="conversation-title" maxLength={40} value={renaming.title} onChange={(e) => setRenaming({ ...renaming, title: e.target.value })} />
            </div>
            <div className="dialog-footer">
              <Button type="button" onClick={() => setRenaming(null)}>Hủy</Button>
              <Button type="submit" variant="primary" disabled={!renaming.title.trim()}>Lưu tên</Button>
            </div>
          </form>
        </Modal>
      )}
      {deleting && (
        <Modal open onClose={() => setDeleting(null)} title="Xóa hội thoại" description="Các khoản đã ghi vẫn còn trong sổ, và bạn vẫn hoàn tác được trong Lịch sử việc Trợ lý đã làm.">
          <p><PrivateText>{deleting.title}</PrivateText></p>
          <div className="dialog-footer">
            <Button type="button" onClick={() => setDeleting(null)}>Hủy</Button>
            <Button type="button" variant="danger" onClick={confirmDelete}>Xóa hội thoại</Button>
          </div>
        </Modal>
      )}
    </details>
  );
}
