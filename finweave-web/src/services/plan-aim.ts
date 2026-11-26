import {
  buildWorkbookFromLedger,
  evaluateWorkbookFormulas,
  exportWorkbookToCsv,
  type EvaluatedWorkbook,
  type PlanAimWorkbook,
} from '../domain/plan-aim-engine';
import { API_REVISION } from './real-transport';

const LOCAL_STORAGE_KEY = 'finweave.plan_aim_workbook.v1';

function apiBase(): string {
  return (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
}

function readCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  for (const name of ['fw_test_csrf', 'fw_csrf']) {
    const found = document.cookie
      .split('; ')
      .find((entry) => entry.startsWith(`${name}=`));
    if (found) return decodeURIComponent(found.slice(name.length + 1));
  }
  return '';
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

export async function loadPlanAimWorkbook(params: {
  mode: 'backend' | 'synthetic_mock';
  workspaceId: string | null;
  store: any;
  clockIso: string;
}): Promise<{ workbook: PlanAimWorkbook; evaluated: EvaluatedWorkbook; persisted: boolean }> {
  const { mode, workspaceId, store, clockIso } = params;

  if (mode === 'backend' && workspaceId) {
    try {
      const res = await fetch(
        `${apiBase()}/v2/plan-aim/workbook?workspaceId=${encodeURIComponent(workspaceId)}`,
        {
          method: 'GET',
          credentials: 'include',
          headers: buildAuthHeaders(workspaceId),
        },
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.workbook) {
          const wb = json.workbook as PlanAimWorkbook;
          return { workbook: wb, evaluated: evaluateWorkbookFormulas(wb), persisted: true };
        }
      }
    } catch {
      // Fallback cleanly to local ledger build below
    }
  } else {
    try {
      const res = await fetch('/__local/plan-aim', { method: 'GET' });
      if (res.ok) {
        const json = await res.json();
        if (json?.workbook) {
          const wb = json.workbook as PlanAimWorkbook;
          return { workbook: wb, evaluated: evaluateWorkbookFormulas(wb), persisted: true };
        }
      }
    } catch {
      // Ignore bridge error and try localStorage
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (cached) {
          const wb = JSON.parse(cached) as PlanAimWorkbook;
          return { workbook: wb, evaluated: evaluateWorkbookFormulas(wb), persisted: false };
        }
      } catch {
        // Ignore corrupt localStorage entry
      }
    }
  }

  const fresh = buildWorkbookFromLedger(store, clockIso, null);
  return { workbook: fresh, evaluated: evaluateWorkbookFormulas(fresh), persisted: false };
}

export async function savePlanAimWorkbook(params: {
  mode: 'backend' | 'synthetic_mock';
  workspaceId: string | null;
  workbook: PlanAimWorkbook;
}): Promise<{ workbook: PlanAimWorkbook; evaluated: EvaluatedWorkbook; saved: boolean }> {
  const nextWb: PlanAimWorkbook = {
    ...params.workbook,
    version: (params.workbook.version || 0) + 1,
    updatedAt: new Date().toISOString(),
  };

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextWb));
    } catch {
      // Ignore storage quota issues
    }
  }

  if (params.mode === 'backend' && params.workspaceId) {
    const res = await fetch(`${apiBase()}/v2/plan-aim/workbook`, {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders(params.workspaceId),
      body: JSON.stringify({ workspaceId: params.workspaceId, workbook: nextWb }),
    });
    if (!res.ok) {
      throw new Error(`Không lưu được bảng tính Plan & Aim (HTTP ${res.status}).`);
    }
    const json = await res.json();
    const savedWb = (json?.workbook as PlanAimWorkbook) ?? nextWb;
    return { workbook: savedWb, evaluated: evaluateWorkbookFormulas(savedWb), saved: true };
  }

  try {
    await fetch('/__local/plan-aim', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workbook: nextWb }),
    });
  } catch {
    // Saved in localStorage as fallback
  }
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
