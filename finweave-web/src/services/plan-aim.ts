import { readCsrfCookie } from './csrf';
import {
  buildWorkbookFromLedger,
  evaluateWorkbookFormulas,
  exportWorkbookToCsv,
  type EvaluatedWorkbook,
  type PlanAimWorkbook,
} from '../domain/plan-aim-engine';
import { activeWorkspace, API_REVISION } from './real-transport';

const LOCAL_STORAGE_KEY = 'finweave.plan_aim_workbook.v1';

function apiBase(): string {
  return (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
}

function readCsrfToken(): string {
  return readCsrfCookie() ?? '';
}

function buildAuthHeaders(workspaceId?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-FW-Client': 'web',
    'X-FW-Contract-Revision': API_REVISION,
  };
  if (workspaceId) headers['X-FW-Workspace'] = workspaceId;
  const csrf = readCsrfToken();
  if (csrf) headers['X-FW-CSRF'] = csrf;
  return headers;
}

/** Bảng từng cất trong trình duyệt không gắn với tài khoản nào; bản thật chỉ lưu trên máy chủ nên bỏ đi khi đăng xuất. */
export function clearLocalPlanAimWorkbook(): void {
  try { localStorage.removeItem(LOCAL_STORAGE_KEY); } catch { /* Trình duyệt chặn bộ nhớ thì không có gì để xóa. */ }
}

const opened = (workbook: PlanAimWorkbook, persisted: boolean) => ({ workbook, evaluated: evaluateWorkbookFormulas(workbook), persisted });

/** Bản thật (FR-PLAN-05): bảng nằm trên máy chủ, theo tài khoản và sổ đang mở. Không tải được thì báo lỗi, không mở bảng mới đè lên. */
async function loadFromServer(workspaceId: string, store: any, clockIso: string) {
  let json: any = null;
  try {
    const res = await fetch(`${apiBase()}/v2/plan-aim/workbook?workspaceId=${encodeURIComponent(workspaceId)}`, {
      method: 'GET', credentials: 'include', headers: buildAuthHeaders(workspaceId),
    });
    if (res.ok) json = await res.json();
  } catch { /* Mất mạng: báo bên dưới. */ }
  if (!json?.workbook) throw new Error('Chưa tải được bảng tính. Kiểm tra mạng rồi bấm Thử lại.');
  return json.persisted ? opened(json.workbook as PlanAimWorkbook, true) : opened(buildWorkbookFromLedger(store, clockIso, null), false);
}

export async function loadPlanAimWorkbook(params: {
  mode: 'backend' | 'synthetic_mock';
  workspaceId?: string | null;
  store: any;
  clockIso: string;
}): Promise<{ workbook: PlanAimWorkbook; evaluated: EvaluatedWorkbook; persisted: boolean }> {
  const { mode, store, clockIso } = params;
  if (mode === 'backend') return loadFromServer(params.workspaceId || activeWorkspace() || '', store, clockIso);

  try {
    const res = await fetch('/__local/plan-aim', { method: 'GET' });
    const json = res.ok ? await res.json() : null;
    if (json?.workbook) return opened(json.workbook as PlanAimWorkbook, true);
  } catch { /* Bản chạy thử không có cầu nối máy này: đọc bộ nhớ trình duyệt. */ }
  try {
    const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (cached) return opened(JSON.parse(cached) as PlanAimWorkbook, false);
  } catch { /* Bản lưu hỏng thì dựng lại từ sổ. */ }
  return opened(buildWorkbookFromLedger(store, clockIso, null), false);
}

export async function savePlanAimWorkbook(params: {
  mode: 'backend' | 'synthetic_mock';
  workspaceId?: string | null;
  workbook: PlanAimWorkbook;
}): Promise<{ workbook: PlanAimWorkbook; evaluated: EvaluatedWorkbook; saved: boolean }> {
  const nextWb: PlanAimWorkbook = {
    ...params.workbook,
    version: (params.workbook.version || 0) + 1,
    updatedAt: new Date().toISOString(),
  };

  if (params.mode === 'backend') {
    const workspaceId = params.workspaceId || activeWorkspace() || '';
    const res = await fetch(`${apiBase()}/v2/plan-aim/workbook`, {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders(workspaceId),
      body: JSON.stringify({ workspaceId, workbook: nextWb }),
    });
    if (res.status === 409) throw new Error('Bảng tính vừa được lưu ở thiết bị khác. Tải lại trang để xem bản mới nhất rồi sửa tiếp.');
    if (!res.ok) throw new Error('Chưa lưu được bảng tính. Kiểm tra mạng rồi bấm Lưu lại.');
    const json = await res.json();
    const savedWb = (json?.workbook as PlanAimWorkbook) ?? nextWb;
    return { workbook: savedWb, evaluated: evaluateWorkbookFormulas(savedWb), saved: true };
  }

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextWb));
  } catch { /* Bộ nhớ trình duyệt đầy hoặc bị chặn. */ }
  try {
    await fetch('/__local/plan-aim', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workbook: nextWb }),
    });
  } catch { /* Đã lưu trong trình duyệt. */ }
  return { workbook: nextWb, evaluated: evaluateWorkbookFormulas(nextWb), saved: true };
}

export function downloadWorkbookCsv(wb: PlanAimWorkbook, evaluated: EvaluatedWorkbook) {
  const csv = exportWorkbookToCsv(wb, evaluated);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `FinWeave-Plan-Aim-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
