import { useEffect, useState } from 'react';
import { Download, Trash2, AlertTriangle, RotateCcw } from 'lucide-react';
import { Badge, Button } from './ui';
import { dataMode } from '../services/api';
import { activeWorkspace } from '../services/real-transport';
import { readCsrfCookie } from '../services/csrf';
import { cancelAccountDeletion, downloadPrivacyExport, fetchAccountDeletion } from '../services/privacy-api';
import { ReauthPrompt } from './ReauthPrompt';

// G13: header cho route privacy; CSRF bắt buộc với lệnh ghi dùng cookie (FR-AUTH-08).
const privacyHeaders = () => {
  const csrf = readCsrfCookie('user');
  return { 'Content-Type': 'application/json', 'X-FW-Client': 'web', ...(csrf ? { 'X-FW-CSRF': csrf } : {}) };
};

const DEL_STATE_KEY = 'fw.privacy.account_deletion_state.v1';

interface LocalDeletionState {
  status: 'none' | 'frozen' | 'erased' | 'cancelled';
  mode: '7d' | 'immediate';
  scheduledEraseAtIso: string | null;
}

function loadDelState(): LocalDeletionState {
  try {
    const raw = JSON.parse(localStorage.getItem(DEL_STATE_KEY) ?? 'null');
    return raw ?? { status: 'none', mode: '7d', scheduledEraseAtIso: null };
  } catch {
    return { status: 'none', mode: '7d', scheduledEraseAtIso: null };
  }
}

export function PrivacyExportDeletePanel({
  masked,
  onNotice,
}: {
  masked: boolean;
  onNotice: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [reauthUntil, setReauthUntil] = useState(0);
  const reauthOk = reauthUntil > Date.now();
  const [exportLink, setExportLink] = useState<{ url: string; expiresAt: string; used: boolean } | null>(null);
  const [delPhrase, setDelPhrase] = useState('');
  const [delState, setDelState] = useState<LocalDeletionState>(() => loadDelState());

  // Trạng thái xóa tài khoản lấy từ máy chủ, không tin bản nhớ trong trình duyệt.
  useEffect(() => {
    if (dataMode !== 'backend') return;
    let alive = true;
    fetchAccountDeletion().then((state) => { if (alive) setDelState({ status: state.status, mode: state.mode, scheduledEraseAtIso: state.scheduledEraseAtIso }); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const handleDownload = async () => {
    if (!exportLink || exportLink.used) return;
    try {
      if (dataMode === 'backend') {
        const file = await downloadPrivacyExport(exportLink.url);
        const href = URL.createObjectURL(new Blob([file.text], { type: file.type }));
        const a = document.createElement('a');
        a.href = href;
        a.download = file.type.includes('csv') ? 'finweave-giao-dich.csv' : 'finweave-du-lieu.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
      }
      setExportLink({ ...exportLink, used: true });
      onNotice('Đã tải tệp về máy. Liên kết này không dùng lại được.');
    } catch (e) {
      onNotice((e as Error).message, 'error');
    }
  };

  const saveDel = (next: LocalDeletionState) => {
    setDelState(next);
    try {
      localStorage.setItem(DEL_STATE_KEY, JSON.stringify(next));
    } catch {}
  };

  const handleIssueExportLink = async (format: 'json' | 'csv') => {
    if (!reauthOk) {
      onNotice('Cần xác thực lại trước khi tạo liên kết xuất dữ liệu.', 'error');
      return;
    }
    if (dataMode === 'backend') {
      const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
      const r = await fetch(`${base}/v2/privacy/export-link`, {
        method: 'POST',
        credentials: 'include',
        headers: privacyHeaders(),
        body: JSON.stringify({ workspaceId: activeWorkspace(), format }),
      }).catch(() => null);
      const j = r && r.ok ? await r.json() : null;
      if (j?.downloadUrl) {
        setExportLink({ url: j.downloadUrl, expiresAt: j.expiresAtIso, used: false });
        onNotice('Đã tạo liên kết tải dùng 1 lần (hết hạn sau 24 giờ).');
        return;
      }
      setReauthUntil(0);
      onNotice('Chưa tạo được liên kết xuất dữ liệu. Hãy xác thực lại rồi thử lại.', 'error');
      return;
    }
    setExportLink({
      url: `#local-export-${format}-${Date.now()}`,
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      used: false,
    });
    onNotice(`Đã tạo liên kết tải ${format.toUpperCase()} dùng 1 lần (hết hạn 24 giờ).`);
  };

  const handleAccountDelete = async (mode: '7d' | 'immediate') => {
    if (!reauthOk) {
      onNotice('Cần xác thực lại trước khi yêu cầu xóa tài khoản.', 'error');
      return;
    }
    if (delPhrase.trim().toUpperCase() !== 'XOA TAI KHOAN') {
      onNotice('Vui lòng gõ đúng cụm "XOA TAI KHOAN" để xác nhận.', 'error');
      return;
    }
    if (dataMode === 'backend') {
      const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
      const r = await fetch(`${base}/v2/privacy/delete`, {
        method: 'POST',
        credentials: 'include',
        headers: privacyHeaders(),
        body: JSON.stringify({
          workspaceId: activeWorkspace(),
          mode: mode === 'immediate' ? 'account_immediate' : 'account_7d',
          confirmPhrase: delPhrase.trim(),
        }),
      }).catch(() => null);
      if (!r || !r.ok) {
        setReauthUntil(0);
        onNotice('Chưa gửi được yêu cầu xóa tài khoản. Hãy xác thực lại rồi thử lại.', 'error');
        return;
      }
    }
    const sched = new Date(Date.now() + (mode === '7d' ? 7 * 86_400_000 : 0)).toISOString();
    saveDel({ status: mode === 'immediate' ? 'erased' : 'frozen', mode, scheduledEraseAtIso: sched });
    setDelPhrase('');
    onNotice(
      mode === 'immediate'
        ? 'Đã tiêu hủy khóa mã hóa dữ liệu và xóa tài khoản ngay.'
        : 'Tài khoản đã chuyển trạng thái Đóng băng (ngừng AI & job). Tự xóa sau 7 ngày (báo trước 24h).',
    );
  };

  const handleCancelDelete = async () => {
    if (dataMode === 'backend') {
      try {
        await cancelAccountDeletion();
      } catch (e) {
        onNotice('Chưa hủy được yêu cầu xóa, tài khoản vẫn đang chờ xóa. ' + (e as Error).message, 'error');
        return;
      }
    }
    saveDel({ status: 'cancelled', mode: '7d', scheduledEraseAtIso: null });
    onNotice('Đã hủy yêu cầu xóa tài khoản.');
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <section id="export-data" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="row" style={{ gap: 6 }}>
            <Download size={16} /> <h2>Xuất dữ liệu cá nhân</h2>
          </span>
          <Badge>Liên kết 24h · 1 lần tải</Badge>
        </div>
        <ReauthPrompt verifiedUntil={reauthUntil} onVerified={setReauthUntil} />
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Button disabled={masked} onClick={() => void handleIssueExportLink('json')}>
            Tạo link tải JSON
          </Button>
          <Button disabled={masked} onClick={() => void handleIssueExportLink('csv')}>
            Tạo link tải CSV
          </Button>
        </div>
        {exportLink && (
          <div className="notice info small row between" style={{ flexWrap: 'wrap', gap: 6 }}>
            <span>Hết hạn: {new Date(exportLink.expiresAt).toLocaleString('vi-VN')}</span>
            <Button
              disabled={exportLink.used}
              onClick={() => void handleDownload()}
            >
              {exportLink.used ? 'Link đã sử dụng' : 'Tải ngay (1 lần)'}
            </Button>
          </div>
        )}
      </section>

      <section id="delete-account" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="row" style={{ gap: 6 }}>
            <Trash2 size={16} /> <h2>Xóa tài khoản &amp; Hủy khóa dữ liệu</h2>
          </span>
          <Badge tone={delState.status === 'frozen' ? 'warning' : delState.status === 'erased' ? 'error' : 'positive'}>
            {delState.status === 'frozen' ? 'Đang đóng băng (chờ 7 ngày)' : delState.status === 'erased' ? 'Đã tiêu hủy khóa' : 'Hoạt động'}
          </Badge>
        </div>
        <p className="small muted">Khuyên xuất dữ liệu ở trên trước. Sau khi tiêu hủy khóa mã hóa dữ liệu, bản sao lưu cũ không thể giải mã và không hoàn tác được.</p>

        {delState.status === 'frozen' ? (
          <div className="notice warning row between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span><AlertTriangle size={14} /> Tài khoản đang đóng băng mọi xử lý AI/tác vụ, dự kiến xóa vào {delState.scheduledEraseAtIso ? delState.scheduledEraseAtIso.slice(0, 10).split('-').reverse().join('/') : ''}.</span>
            <Button onClick={() => void handleCancelDelete()}>
              <RotateCcw size={14} /> Hủy yêu cầu xóa
            </Button>
          </div>
        ) : (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <input
              aria-label="Xác nhận cụm từ xóa tài khoản"
              placeholder='Gõ "XOA TAI KHOAN"'
              value={delPhrase}
              onChange={(e) => setDelPhrase(e.target.value)}
              style={{ width: 190 }}
            />
            <Button variant="danger" disabled={masked} onClick={() => void handleAccountDelete('7d')}>
              Đóng băng &amp; xóa sau 7 ngày
            </Button>
            <Button variant="danger" disabled={masked} onClick={() => void handleAccountDelete('immediate')}>
              Xóa ngay &amp; hủy khóa
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
