import {
  DEFAULT_AGENT_WALLET,
  loadLocalAgentWallet,
  saveLocalAgentWallet,
  type AgentWalletConfig,
} from './agent-wallet';
import {
  DEFAULT_MERCHANT_ALIASES,
  detectOutlierAndQualityIssues,
  type HygieneScanResult,
  type MerchantAliasRule,
} from './data-hygiene';
import type { Store } from './model';

export type AiPermissionTier = 'read_only' | 'co_pilot' | 'auto_envelope';
export type ConsentPurpose =
  | 'transaction_analysis'
  | 'ocr_receipts'
  | 'semantic_memory_rag'
  | 'ai_memory'
  | 'price_watch_alerts'
  | 'personalized_advice'
  | 'voice_recording'
  | 'analytics_per_user'
  | 'source_sms'
  | 'source_email'
  | 'source_ocr'
  | 'source_webhook'
  | 'age_18_plus'; // CON-V03: xác nhận đủ 18 tuổi, lưu cùng bản ghi đồng ý, không phải công tắc

export interface DataSourceConnection {
  id: string;
  name: string;
  scope: string;
  enabled: boolean;
  consentPurpose?: ConsentPurpose;
}

export interface ConsentPurposeOption {
  id: ConsentPurpose;
  label: string;
  description: string;
}

export const CONSENT_PURPOSE_OPTIONS: ConsentPurposeOption[] = [
  {
    id: 'transaction_analysis',
    label: 'Phân tích dòng tiền & Sổ cái',
    description: 'Tính Tiêu được, số ngày còn đủ chi, hóa đơn định kỳ và cảnh báo tăng phí ẩn.',
  },
  {
    id: 'ocr_receipts',
    label: 'Đọc ảnh hóa đơn và ảnh giao dịch',
    description: 'Gửi ảnh qua OpenRouter tới Google Gemini để chép thành giao dịch và từng món. FinWeave không lưu ảnh.',
  },
  {
    id: 'semantic_memory_rag',
    label: 'Trợ lý ghi nhớ ngữ cảnh (đã ẩn PII)',
    description: 'Tìm kiếm theo ngữ nghĩa trên mô tả đã gỡ SĐT, email, STK.',
  },
  {
    id: 'price_watch_alerts',
    label: 'Canh giá Wishlist & Tự động đề xuất thanh toán',
    description: 'Theo dõi biến động giá 90 ngày và phát hiện Sale Ảo.',
  },
];

export interface LocalAuditEntry {
  id: string;
  actionType: 'hygiene_cleanup' | 'consent_update' | 'ai_permission' | 'right_to_be_forgotten' | 'agent_wallet';
  summary: string;
  createdAt: string;
  undoneAt?: string | null;
  undoEvents?: Array<{
    eventId: string;
    previousCategory: string;
  }>;
}

export interface LocalGovernanceState {
  consentVersion: string;
  consents: ConsentPurpose[];
  aiPermissionTier: AiPermissionTier;
  aiPermissionExpiresAt: string | null;
  redactedPiiCount: number;
  learnedAliases: MerchantAliasRule[];
  auditTrail: LocalAuditEntry[];
  sourceConnections: DataSourceConnection[];
  lastForgottenAt?: string | null;
}

export const DEFAULT_CONSENT_VERSION = 'nd-356-2025-v1';

const GOV_KEY = 'finweave.governance.v1';
const MEMORY_STATE: { value: LocalGovernanceState | null } = { value: null };

export function defaultGovernanceState(): LocalGovernanceState {
  return {
    consentVersion: DEFAULT_CONSENT_VERSION,
    consents: [
      'transaction_analysis',
      'ocr_receipts',
      'semantic_memory_rag',
      'price_watch_alerts',
      'source_sms',
      'source_email',
      'source_ocr',
      'source_webhook',
    ],
    aiPermissionTier: 'co_pilot',
    aiPermissionExpiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    redactedPiiCount: 0,
    learnedAliases: [],
    auditTrail: [
      {
        id: 'aud-init-1',
        actionType: 'consent_update',
        summary: 'Kích hoạt Privacy Guard & Ẩn danh hóa PII (Nghị định 356/2025/NĐ-CP)',
        createdAt: '2026-11-25T10:00:00+07:00',
        undoneAt: null,
      },
    ],
    sourceConnections: [
      {
        id: 'src-bank',
        name: 'Sao kê Ngân hàng & Email',
        scope: 'read:transactions, read:balances',
        enabled: true,
        consentPurpose: 'source_email',
      },
      {
        id: 'src-momo',
        name: 'Ví MoMo / SePay & Webhook QR',
        scope: 'read:wallet_events, source_webhook',
        enabled: true,
        consentPurpose: 'source_webhook',
      },
      {
        id: 'src-sms',
        name: 'SMS Biến động Số dư Ngân hàng',
        scope: 'parse:sms_notifications',
        enabled: true,
        consentPurpose: 'source_sms',
      },
      {
        id: 'src-ocr',
        name: 'Ảnh hóa đơn và ảnh giao dịch',
        scope: 'parse:line_items',
        enabled: true,
        consentPurpose: 'source_ocr',
      },
    ],
  };
}

export function loadGovernanceState(): LocalGovernanceState {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const raw = localStorage.getItem(GOV_KEY);
      if (raw) return { ...defaultGovernanceState(), ...JSON.parse(raw) };
    }
  } catch {
    // Non-browser fallback
  }
  return MEMORY_STATE.value ? structuredClone(MEMORY_STATE.value) : defaultGovernanceState();
}

export function saveGovernanceState(state: LocalGovernanceState): LocalGovernanceState {
  MEMORY_STATE.value = structuredClone(state);
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(GOV_KEY, JSON.stringify(state));
    }
  } catch {
    // Non-browser ignore
  }
  return state;
}

export function saveConsentPurposes(consents: ConsentPurpose[]): LocalGovernanceState {
  const cur = loadGovernanceState();
  const next: LocalGovernanceState = {
    ...cur,
    consents: [...new Set(consents)],
    auditTrail: [
      {
        id: `aud-cons-${Date.now()}`,
        actionType: 'consent_update' as const,
        summary: `Cập nhật đồng thuận Nghị định 356/2025 (${consents.length}/6 phạm vi)`,
        createdAt: new Date().toISOString(),
        undoneAt: null,
      },
      ...cur.auditTrail,
    ].slice(0, 30),
  };
  return saveGovernanceState(next);
}

export function setAiPermissionTier(
  tier: AiPermissionTier,
  expiresInDays = 30,
): { state: LocalGovernanceState; wallet: AgentWalletConfig } {
  const cur = loadGovernanceState();
  const wallet = loadLocalAgentWallet();
  const paused = tier === 'read_only';
  const nextWallet: AgentWalletConfig = { ...wallet, paused, enabled: tier !== 'read_only' || wallet.enabled };
  saveLocalAgentWallet(nextWallet);

  const expiresAt = tier === 'read_only' ? null : new Date(Date.now() + expiresInDays * 86_400_000).toISOString();
  const nextState: LocalGovernanceState = {
    ...cur,
    aiPermissionTier: tier,
    aiPermissionExpiresAt: expiresAt,
    auditTrail: [
      {
        id: `aud-perm-${Date.now()}`,
        actionType: 'ai_permission' as const,
        summary:
          tier === 'read_only'
            ? 'Thu hồi quyền AI chủ động -> Chuyển về Read-Only & Tạm dừng Ví AI'
            : `Cấp quyền AI mức ${tier} (hết hạn sau ${expiresInDays} ngày)`,
        createdAt: new Date().toISOString(),
        undoneAt: null,
      },
      ...cur.auditTrail,
    ].slice(0, 30),
  };
  return { state: saveGovernanceState(nextState), wallet: nextWallet };
}

export function revokeAiPermissionNow(): { state: LocalGovernanceState; wallet: AgentWalletConfig } {
  return setAiPermissionTier('read_only', 0);
}

export function toggleSourceConnection(sourceId: string): LocalGovernanceState {
  const cur = loadGovernanceState();
  const next: LocalGovernanceState = {
    ...cur,
    sourceConnections: cur.sourceConnections.map((s) => (s.id === sourceId ? { ...s, enabled: !s.enabled } : s)),
  };
  return saveGovernanceState(next);
}

export function appendLocalAuditEntry(entry: Omit<LocalAuditEntry, 'id' | 'createdAt'>): LocalGovernanceState {
  const cur = loadGovernanceState();
  const next: LocalGovernanceState = {
    ...cur,
    auditTrail: [
      {
        ...entry,
        id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        createdAt: new Date().toISOString(),
      },
      ...cur.auditTrail,
    ].slice(0, 30),
  };
  return saveGovernanceState(next);
}

export function markLocalAuditUndone(auditId: string): LocalGovernanceState {
  const cur = loadGovernanceState();
  const next: LocalGovernanceState = {
    ...cur,
    auditTrail: cur.auditTrail.map((a) => (a.id === auditId ? { ...a, undoneAt: new Date().toISOString() } : a)),
  };
  return saveGovernanceState(next);
}

export function addLearnedMerchantAlias(rawPattern: string, canonicalName: string, defaultCategory: string): LocalGovernanceState {
  const cur = loadGovernanceState();
  const rule: MerchantAliasRule = {
    id: `learned-${Date.now()}`,
    rawPattern: rawPattern.trim().toUpperCase(),
    canonicalName: canonicalName.trim(),
    defaultCategory: defaultCategory.trim() || 'Khác',
    learnedFromUser: true,
    updatedAt: new Date().toISOString(),
  };
  const next: LocalGovernanceState = {
    ...cur,
    learnedAliases: [rule, ...cur.learnedAliases.filter((r) => r.rawPattern !== rule.rawPattern)],
  };
  return saveGovernanceState(next);
}

export function scanStoreQuality(store: Store, learnedAliases: MerchantAliasRule[]): HygieneScanResult {
  const events = store.events.map((e) => ({
    id: e.id,
    date: e.date,
    kind: e.kind,
    amountVnd: Number(e.amount || 0),
    category: e.category,
    description: e.description,
    accountId: e.account,
    posting: e.posting,
    reversalOf: e.reversal ? e.origin : undefined,
    reference: e.reference,
  }));
  const incomeByMonth = new Map<string, number>();
  for (const e of store.events) {
    if (e.posting === 'posted' && e.kind === 'income' && !e.reversal && e.date?.length >= 7) {
      const m = e.date.slice(0, 7);
      incomeByMonth.set(m, (incomeByMonth.get(m) ?? 0) + Number(e.amount || 0));
    }
  }
  const monthlyIncomeVnd = incomeByMonth.size > 0 ? Math.max(...incomeByMonth.values()) : 0;
  return detectOutlierAndQualityIssues(events, {
    clockIso: store.clock,
    monthlyIncomeVnd,
    learnedRules: [...learnedAliases, ...DEFAULT_MERCHANT_ALIASES],
  });
}

export function computeDataLineage(store: Store): {
  totalEvents: number;
  bySource: Array<{ source: string; count: number; totalVnd: number }>;
} {
  const map = new Map<string, { source: string; count: number; totalVnd: number }>();
  for (const e of store.events) {
    if (e.posting !== 'posted' || e.reversal) continue;
    const src = e.source || 'Tự ghi nhận';
    const cur = map.get(src) ?? { source: src, count: 0, totalVnd: 0 };
    cur.count += 1;
    cur.totalVnd += Math.round(Number(e.amount || 0));
    map.set(src, cur);
  }
  const bySource = [...map.values()].sort((a, b) => b.count - a.count);
  return { totalEvents: store.events.filter((e) => e.posting === 'posted' && !e.reversal).length, bySource };
}

export function buildGovernanceExportJson(store: Store, state: LocalGovernanceState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      scenario: store.scenario,
      decree13Compliance: {
        consentVersion: state.consentVersion,
        consents: state.consents,
        aiPermissionTier: state.aiPermissionTier,
        aiPermissionExpiresAt: state.aiPermissionExpiresAt,
      },
      accounts: store.accounts,
      events: store.events,
      goals: store.goals,
      plans: store.plans,
      auditTrail: state.auditTrail,
    },
    null,
    2,
  );
}

function csvCell(val: string | number): string {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildTransactionsCsv(store: Store): string {
  const header = 'id,date,kind,amount_vnd,category,account,source,description';
  const rows = store.events.map((e) =>
    [e.id, e.date, e.kind, e.amount, e.category, e.account, e.source, e.description].map(csvCell).join(','),
  );
  return [header, ...rows].join('\n');
}

export function executeLocalRightToBeForgotten(): {
  state: LocalGovernanceState;
  wallet: AgentWalletConfig;
  purgedKeys: string[];
} {
  const purgedKeys: string[] = [];
  for (const k of ['finweave.wishlist.v1', 'finweave.paymentIntents.v1']) {
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
        localStorage.removeItem(k);
      }
      purgedKeys.push(k);
    } catch {
      purgedKeys.push(k);
    }
  }
  const wallet: AgentWalletConfig = { ...DEFAULT_AGENT_WALLET, paused: true, enabled: false };
  saveLocalAgentWallet(wallet);

  const cur = loadGovernanceState();
  const next: LocalGovernanceState = {
    ...cur,
    consents: [],
    aiPermissionTier: 'read_only',
    aiPermissionExpiresAt: null,
    learnedAliases: [],
    lastForgottenAt: new Date().toISOString(),
    auditTrail: [
      {
        id: `aud-forget-${Date.now()}`,
        actionType: 'right_to_be_forgotten' as const,
        summary: 'Xóa dữ liệu ghi nhớ AI, Wishlist, rút toàn bộ đồng thuận Nghị định 356/2025 & khóa Ví AI',
        createdAt: new Date().toISOString(),
        undoneAt: null,
      },
      ...cur.auditTrail,
    ].slice(0, 30),
  };
  return { state: saveGovernanceState(next), wallet, purgedKeys };
}
