import { readCsrfCookie as readCsrf } from './csrf';
import type { AgentWalletConfig } from '../domain/agent-wallet';
import type { AiPermissionTier, ConsentPurpose } from '../domain/data-governance';
import type { HygieneScanResult, MerchantAliasRule } from '../domain/data-hygiene';
import { errorMessage } from './error-messages';
import { API_REVISION, activeWorkspace } from './real-transport';

const apiBase = () => String((import.meta as any).env?.VITE_API_URL ?? '');

function readCsrfCookie(): string | undefined {
  return readCsrf();
}

function headers(withCsrf = false): Record<string, string> {
  const out: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-FW-Contract-Revision': API_REVISION,
    'X-FW-Client': 'web',
  };
  if (withCsrf) {
    const csrf = readCsrfCookie();
    if (csrf) out['X-FW-CSRF'] = csrf;
  }
  return out;
}

async function callJson<T>(path: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method,
    credentials: 'include',
    headers: headers(method !== 'GET'),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(errorMessage((payload as any)?.message ?? (payload as any)?.error?.message, (payload as any)?.code ?? (payload as any)?.error?.code));
  }
  return payload as T;
}

export interface BackendAuditTrailEntry {
  id: string;
  actorId: string;
  actionType: string;
  summary: string;
  piiRedactedCount: number;
  createdAt: string;
  undoneAt?: string | null;
}

export interface BackendGovernanceOverview {
  workspaceId: string;
  securityAndPrivacy: {
    encryptionInTransit: string;
    encryptionAtRest: string;
    rowLevelSecurity: boolean;
    piiRedactionGate: boolean;
    decree13Compliance: boolean;
    encryptionKeyConfigured: boolean;
    totalPiiRedacted: number;
    consents: ConsentPurpose[];
    consentUpdatedAt: string | null;
    encryption?: {
      algorithm: string;
      fieldLevelActive: boolean;
      rlsActive: boolean;
      piiMaskingActive: boolean;
    };
  };
  lineageAndAudit: {
    totalEvents: number;
    bySource: Array<{ source: string; count: number; totalVnd: number }>;
    auditTrail: BackendAuditTrailEntry[];
  };
  dataQuality: {
    hygiene: HygieneScanResult;
    merchantAliases: MerchantAliasRule[];
  };
  userControl: {
    aiPermissionTier: AiPermissionTier;
    aiPermissionExpiresAt: string | null;
    agentWallet: AgentWalletConfig;
    memoryChunkCount: number;
  };
}

function wsQuery(): string {
  const ws = activeWorkspace();
  return ws ? `?workspaceId=${encodeURIComponent(ws)}` : '';
}

function wsBody<T extends Record<string, unknown>>(payload: T): T & { workspaceId?: string } {
  const ws = activeWorkspace();
  return ws ? { ...payload, workspaceId: ws } : payload;
}

export const fetchBackendPrivacyOverview = () =>
  callJson<BackendGovernanceOverview>(`/v2/privacy/overview${wsQuery()}`, 'GET');

export const syncBackendConsents = (purposes: ConsentPurpose[]) =>
  callJson<{ consents: ConsentPurpose[]; updatedAt: string }>('/v2/privacy/consents', 'POST', wsBody({ purposes }));

export const syncBackendAiPermission = (opts: { tier?: AiPermissionTier; expiresInDays?: number; revoke?: boolean }) =>
  callJson<{ aiPermissionTier: AiPermissionTier; aiPermissionExpiresAt: string | null; walletPaused: boolean }>(
    '/v2/privacy/ai-permission',
    'POST',
    wsBody(opts),
  );

export const syncBackendAgentWallet = (patch: Partial<AgentWalletConfig>) =>
  callJson<AgentWalletConfig>('/v2/commerce/agent-wallet', 'POST', wsBody(patch));

export const syncBackendMerchantLearn = (input: {
  rawPattern: string;
  canonicalName: string;
  defaultCategory?: string;
}) => callJson<{ rule: MerchantAliasRule; created: boolean }>('/v2/ai/merchant-learn', 'POST', wsBody(input));

export const syncBackendHygieneApply = (
  actions: Array<{
    type: 'update_category' | 'learn_merchant';
    eventId?: string;
    category?: string;
    rawPattern?: string;
    canonicalName?: string;
  }>,
) =>
  callJson<{ appliedCount: number; auditId: string; undoAvailable: boolean; workspaceVersion: number }>(
    '/v2/ai/hygiene-apply',
    'POST',
    wsBody({ actions }),
  );

export const syncBackendHygieneUndo = (auditId: string) =>
  callJson<{ undone: boolean; auditId: string; revertedCount: number; workspaceVersion: number }>(
    '/v2/ai/hygiene-undo',
    'POST',
    wsBody({ auditId }),
  );

export const fetchBackendPrivacyExport = () =>
  callJson<{ jsonBundle: Record<string, unknown>; csvTransactions: string }>(
    `/v2/privacy/export${wsQuery()}`,
    'GET',
  );

export const syncBackendRightToBeForgotten = () =>
  callJson<{
    forgotten: boolean;
    deletedMemoryChunks: number;
    revokedConsents: number;
    aiPermissionTier: AiPermissionTier;
    walletPaused: boolean;
  }>('/v2/privacy/forget', 'POST', wsBody({}));

export interface SupportAccessState {
  active: boolean;
  expiresAtIso: string | null;
  logs: { id: string; actorLabel: string; accessedAtIso: string; scope: string }[];
}

/** Trạng thái quyền hỗ trợ luôn đọc từ máy chủ: trình duyệt tự nhớ thì dễ báo "đang khóa" khi thật ra đang mở. */
export const fetchSupportAccess = () => callJson<SupportAccessState>(`/v2/privacy/support-access${wsQuery()}`, 'GET');
export const changeSupportAccess = (grant: boolean) =>
  grant
    ? callJson<SupportAccessState>('/v2/privacy/support-access', 'POST', wsBody({}))
    : callJson<SupportAccessState>(`/v2/privacy/support-access${wsQuery()}`, 'DELETE');

export interface AccountDeletionState {
  status: 'none' | 'frozen' | 'erased' | 'cancelled';
  mode: '7d' | 'immediate';
  scheduledEraseAtIso: string | null;
}
export const fetchAccountDeletion = () => callJson<AccountDeletionState>(`/v2/privacy/delete/status${wsQuery()}`, 'GET');
export const cancelAccountDeletion = () => callJson<AccountDeletionState>('/v2/privacy/delete/cancel', 'POST', wsBody({}));

/** Tải tệp từ liên kết dùng một lần. Lỗi thì ném ra để màn hình không báo "đã tải" khi chưa có tệp. */
export async function downloadPrivacyExport(url: string): Promise<{ text: string; type: string }> {
  const res = await fetch(`${apiBase()}${url}`, { credentials: 'include', headers: { 'X-FW-Client': 'web' } });
  if (!res.ok) throw new Error(res.status === 410 ? 'Liên kết đã dùng hoặc hết hạn. Hãy tạo liên kết mới.' : 'Chưa tải được tệp. Hãy tạo liên kết mới rồi thử lại.');
  return { text: await res.text(), type: res.headers.get('content-type') ?? 'application/octet-stream' };
}
