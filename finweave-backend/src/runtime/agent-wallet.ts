import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { occurrences } from '../engine/business.ts';
import { posting } from '../engine/posting.ts';
import { token } from './crypto.ts';
import { hasConsentPurpose } from './data-governance.ts';
import { eventRevision, group } from './finance-store.ts';
import { AGENT_PAYMENTS_ENABLED } from './product-scope.ts';
import { safeSubquery, type Tx } from './uow.ts';

export interface AgentWalletConfig {
  workspaceId: string;
  enabled: boolean;
  paused: boolean;
  monthlyCapVnd: number;
  perTxLimitVnd: number;
  spentThisMonthVnd: number;
  spentMonth: string;
  merchantWhitelist: string[];
}

export interface PolicyLayerStatus {
  layer: string;
  passed: boolean;
  detail: string;
}

export interface PolicyEvaluationResult {
  allowed: boolean;
  blockCode?:
    | 'WALLET_DISABLED'
    | 'WALLET_PAUSED'
    | 'P2P_TRANSFER_BLOCKED'
    | 'MERCHANT_NOT_WHITELISTED'
    | 'MONTHLY_CAP_EXCEEDED'
    | 'PRICE_DROP_GUARD_FAILED'
    | 'AFFORDABILITY_BELOW_70';
  blockReason?: string;
  requiresPasskey: boolean;
  passkeyReasons: string[];
  spikePct: number;
  policyLayers: PolicyLayerStatus[];
}

export interface PaymentIntentRecord {
  id: string;
  workspaceId: string;
  intentToken: string;
  billCode: string;
  merchantCanonical: string;
  category: string;
  amountVnd: number;
  expectedBaselineVnd?: number;
  requiresPasskey: boolean;
  passkeyReasons: string[];
  vietQrPayload: string;
  bankBin: string;
  accountNo: string;
  /** true when no real receiving account is configured (FW_VIETQR_*): the QR must never be paid. */
  demoAccount?: boolean;
  intentKind?: 'recurring_bill' | 'shopping_checkout';
  status: 'pending' | 'authorized' | 'settled' | 'expired' | 'cancelled';
  passkeyVerifiedAt?: string | null;
  linkedEventId?: string | null;
  expiresAt: string;
  createdAt: string;
  settledAt?: string | null;
}

export interface PaymentIntentCardPayload {
  allowed: boolean;
  blockCode?: string;
  blockReason?: string;
  policyLayers: PolicyLayerStatus[];
  intent?: PaymentIntentRecord;
}

export interface BankWebhookPayload {
  workspaceId?: string;
  id?: string | number;
  gateway?: string;
  transactionDate?: string;
  accountNumber?: string;
  code?: string | null;
  content?: string;
  description?: string;
  transferType?: 'in' | 'out';
  transferAmount?: number;
  amount?: number;
}

export interface BankWebhookResult {
  matched: boolean;
  status: 'PAID' | 'IGNORED' | 'FAILED';
  code?: string;
  message: string;
  billCode?: string;
  intentId?: string;
  eventId?: string;
  amountVnd?: number;
  merchantCanonical?: string;
}

export const DEFAULT_MERCHANT_WHITELIST = [
  'EVN Điện lực',
  'VNPT Internet',
  'FPT Telecom',
  'Nước sạch Hà Nội',
  'Tiền nhà',
];

const VN_OFFSET_MS = 7 * 3600_000;
/** Calendar month (YYYY-MM) in Asia/Ho_Chi_Minh for an ISO string or epoch ms. */
export function vnMonth(at: string | number = Date.now()): string {
  const ms = typeof at === 'number' ? at : Date.parse(at);
  return new Date((Number.isFinite(ms) ? ms : Date.now()) + VN_OFFSET_MS).toISOString().slice(0, 7);
}
/** Calendar date (YYYY-MM-DD) in Asia/Ho_Chi_Minh. */
export function vnDate(at: string | number = Date.now()): string {
  const ms = typeof at === 'number' ? at : Date.parse(at);
  return new Date((Number.isFinite(ms) ? ms : Date.now()) + VN_OFFSET_MS).toISOString().slice(0, 10);
}

export function readOnlyPaymentBlock(): PaymentIntentCardPayload {
  return {
    allowed: false,
    blockCode: 'AI_READ_ONLY',
    blockReason: 'Quyền AI đang ở mức Chỉ đọc (Read-Only). Hãy cấp quyền lại tại /privacy-center.',
    policyLayers: [{ layer: '0. AI Permission Tier', passed: false, detail: 'Đang ở chế độ Read-Only' }],
  };
}

/** CON-L17: bản dự thi không thanh toán thay người dùng (xem product-scope.ts). */
export function outOfScopePaymentBlock(): PaymentIntentCardPayload {
  return {
    allowed: false,
    blockCode: 'PAYMENTS_OUT_OF_SCOPE',
    blockReason:
      'FinWeave không thanh toán thay bạn. Bạn trả bằng ứng dụng ngân hàng hoặc ví của mình, rồi nói "đã trả" để Trợ lý lập đề xuất ghi khoản chi vào sổ.',
    policyLayers: [{ layer: '0. Phạm vi sản phẩm', passed: false, detail: 'FinWeave không giữ, không chuyển tiền' }],
  };
}

/** Cửa duy nhất để Trợ lý phát hành lệnh thanh toán: tôn trọng phạm vi sản phẩm (CON-L17) rồi tới mức quyền chỉ đọc. */
export async function agentPaymentIntent(
  readOnly: boolean,
  params: Parameters<typeof prepareBillOrCheckout>[0],
): Promise<PaymentIntentCardPayload> {
  if (!AGENT_PAYMENTS_ENABLED) return outOfScopePaymentBlock();
  return readOnly ? readOnlyPaymentBlock() : prepareBillOrCheckout(params);
}

/** Receiving account for VietQR. Without FW_VIETQR_BANK_BIN + FW_VIETQR_ACCOUNT_NO the QR is a non-payable demo. */
export function vietQrReceiver(): { bankBin: string; accountNo: string; demoAccount: boolean } {
  const bin = process.env.FW_VIETQR_BANK_BIN?.trim() ?? '';
  const acc = process.env.FW_VIETQR_ACCOUNT_NO?.trim() ?? '';
  if (/^\d{6}$/.test(bin) && /^\d{6,19}$/.test(acc)) return { bankBin: bin, accountNo: acc, demoAccount: false };
  return { bankBin: '970400', accountNo: '0000000000', demoAccount: true };
}

/** Whitelist match: exact merchant, merchant containing a whitelisted name, or a ≥3-char prefix of one. */
export function merchantInWhitelist(merchant: string, whitelist: string[]): boolean {
  const m = fold(merchant).trim();
  if (m.length < 3) return false;
  return whitelist.some((w) => {
    const wf = fold(w).trim();
    if (!wf) return false;
    return m === wf || m.includes(wf) || wf.startsWith(m) || wf.split(/\s+/).some((word) => word.length >= 3 && word === m);
  });
}

export function defaultAgentWallet(workspaceId: string, month = vnMonth()): AgentWalletConfig {
  return {
    workspaceId,
    enabled: true,
    paused: false,
    monthlyCapVnd: 2_000_000,
    perTxLimitVnd: 500_000,
    spentThisMonthVnd: 0,
    spentMonth: month,
    merchantWhitelist: [...DEFAULT_MERCHANT_WHITELIST],
  };
}

const fold = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

function tlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`;
}

function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildVietQrEmvCoPayload(params: {
  bankBin?: string;
  accountNo?: string;
  amountVnd: number;
  memo: string;
}): string {
  const receiver = vietQrReceiver();
  const bankBin = params.bankBin || receiver.bankBin;
  const accountNo = params.accountNo || receiver.accountNo;
  const amount = String(Math.max(1000, Math.round(params.amountVnd)));
  const memo = params.memo.replace(/[^A-Za-z0-9 -]/g, '').slice(0, 32) || 'FINWEAVE';

  const consumerAcc = tlv('00', bankBin) + tlv('01', accountNo);
  const merchantAcc = tlv('00', 'A000000727') + tlv('01', consumerAcc) + tlv('02', 'QRIBFTTA');
  const additional = tlv('08', memo);

  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', merchantAcc) +
    tlv('53', '704') +
    tlv('54', amount) +
    tlv('58', 'VN') +
    tlv('62', additional) +
    '6304';

  return body + crc16CcittFalse(body);
}

export function isP2pTransferTarget(merchantOrPrompt: string): boolean {
  const f = fold(merchantOrPrompt);
  if (/\b(?:p2p|ca nhan|chuyen khoan cho|chuyen tien cho|chuyen khoan toi|gui tien cho)\b/.test(f)) return true;
  if (/\b(?:nguyen |tran |le |pham |hoang |vu |dang |bui |do )\w+/.test(f) && !/\b(?:evn|vnpt|fpt|nuoc|tien nha)\b/.test(f)) {
    return true;
  }
  return false;
}

const MEMORY_WALLETS = new Map<string, AgentWalletConfig>();
const MEMORY_INTENTS = new Map<string, PaymentIntentRecord>();
const MEMORY_BILL_TO_TOKEN = new Map<string, string>();
export const IN_MEMORY_LEDGER_EVENTS: Array<{ workspaceId: string; eventId: string; payload: Record<string, unknown> }> = [];

export async function getAgentWallet(
  tx: Tx | null,
  workspaceId: string,
  curMonth = vnMonth(),
  opts: { forUpdate?: boolean } = {},
): Promise<AgentWalletConfig> {
  if (tx) {
    const row = await tx.one(
      `SELECT workspace_id, enabled, paused, monthly_cap_vnd, per_tx_limit_vnd, spent_this_month_vnd, spent_month, merchant_whitelist
       FROM fw_commerce.agent_wallets
       WHERE workspace_id = $1${opts.forUpdate ? ' FOR UPDATE' : ''}`,
      [workspaceId],
    );
    if (row) {
      const sameMonth = !row.spent_month || String(row.spent_month) === curMonth;
      return {
        workspaceId: String(row.workspace_id),
        enabled: Boolean(row.enabled),
        paused: Boolean(row.paused),
        monthlyCapVnd: Number(row.monthly_cap_vnd ?? 2_000_000),
        perTxLimitVnd: Number(row.per_tx_limit_vnd ?? 500_000),
        spentThisMonthVnd: sameMonth ? Number(row.spent_this_month_vnd ?? 0) : 0,
        spentMonth: curMonth,
        merchantWhitelist: Array.isArray(row.merchant_whitelist) ? row.merchant_whitelist.map(String) : [...DEFAULT_MERCHANT_WHITELIST],
      };
    }
    const def = defaultAgentWallet(workspaceId, curMonth);
    await saveAgentWallet(tx, def);
    return def;
  }
  const existing = MEMORY_WALLETS.get(workspaceId);
  if (existing) return existing;
  const def = defaultAgentWallet(workspaceId, curMonth);
  MEMORY_WALLETS.set(workspaceId, def);
  return def;
}

export async function saveAgentWallet(tx: Tx | null, cfg: AgentWalletConfig): Promise<AgentWalletConfig> {
  const normalized: AgentWalletConfig = {
    workspaceId: cfg.workspaceId,
    enabled: Boolean(cfg.enabled),
    paused: Boolean(cfg.paused),
    monthlyCapVnd: Math.max(0, Math.round(cfg.monthlyCapVnd)),
    perTxLimitVnd: Math.max(0, Math.round(cfg.perTxLimitVnd)),
    spentThisMonthVnd: Math.max(0, Math.round(cfg.spentThisMonthVnd)),
    spentMonth: cfg.spentMonth || vnMonth(),
    merchantWhitelist: cfg.merchantWhitelist.length ? cfg.merchantWhitelist : [...DEFAULT_MERCHANT_WHITELIST],
  };
  if (tx) {
    await tx.query(
      `INSERT INTO fw_commerce.agent_wallets(
         workspace_id, enabled, paused, monthly_cap_vnd, per_tx_limit_vnd, spent_this_month_vnd, spent_month, merchant_whitelist
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
       ON CONFLICT (workspace_id) DO UPDATE SET
         enabled = excluded.enabled,
         paused = excluded.paused,
         monthly_cap_vnd = excluded.monthly_cap_vnd,
         per_tx_limit_vnd = excluded.per_tx_limit_vnd,
         spent_this_month_vnd = excluded.spent_this_month_vnd,
         spent_month = excluded.spent_month,
         merchant_whitelist = excluded.merchant_whitelist,
         updated_at = clock_timestamp()`,
      [
        normalized.workspaceId,
        normalized.enabled,
        normalized.paused,
        normalized.monthlyCapVnd,
        normalized.perTxLimitVnd,
        normalized.spentThisMonthVnd,
        normalized.spentMonth,
        JSON.stringify(normalized.merchantWhitelist),
      ],
    );
  } else {
    MEMORY_WALLETS.set(normalized.workspaceId, normalized);
  }
  return normalized;
}

export function evaluateAgentPaymentPolicy(
  wallet: AgentWalletConfig,
  req: {
    merchantCanonical: string;
    amountVnd: number;
    expectedBaselineVnd?: number;
    intentKind?: 'recurring_bill' | 'shopping_checkout';
    targetPriceVnd?: number;
    affordabilityScore?: number;
  },
): PolicyEvaluationResult {
  const layers: PolicyLayerStatus[] = [];

  if (!wallet.enabled) {
    return {
      allowed: false,
      blockCode: 'WALLET_DISABLED',
      blockReason: 'Ví Ủy Quyền AI đang tắt.',
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: [{ layer: '1. Kill-Switch', passed: false, detail: 'Ví đang tắt' }],
    };
  }
  if (wallet.paused) {
    return {
      allowed: false,
      blockCode: 'WALLET_PAUSED',
      blockReason: 'Ví Ủy Quyền AI đang tạm dừng khẩn cấp (Kill-Switch).',
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: [{ layer: '1. Kill-Switch', passed: false, detail: 'Đang tạm dừng khẩn cấp' }],
    };
  }
  layers.push({ layer: '1. Kill-Switch', passed: true, detail: 'Ví đang hoạt động' });

  const intentKind = req.intentKind ?? 'recurring_bill';
  if (isP2pTransferTarget(req.merchantCanonical)) {
    layers.push({ layer: '2. Whitelist & Anti-P2P', passed: false, detail: `Chặn chuyển khoản P2P tới ${req.merchantCanonical}` });
    return {
      allowed: false,
      blockCode: 'P2P_TRANSFER_BLOCKED',
      blockReason: `Chính sách bảo mật chặn tuyệt đối chuyển khoản P2P ngoài danh sách (${req.merchantCanonical}).`,
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: layers,
    };
  }

  const inWhitelist = merchantInWhitelist(req.merchantCanonical, wallet.merchantWhitelist);
  if (intentKind === 'recurring_bill' && !inWhitelist) {
    layers.push({ layer: '2. Whitelist & Anti-P2P', passed: false, detail: `Ngoài Merchant Whitelist: ${req.merchantCanonical}` });
    return {
      allowed: false,
      blockCode: 'MERCHANT_NOT_WHITELISTED',
      blockReason: `Đơn vị "${req.merchantCanonical}" không nằm trong Merchant Whitelist được cấp phép.`,
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: layers,
    };
  }
  layers.push({ layer: '2. Whitelist & Anti-P2P', passed: true, detail: inWhitelist ? 'Trong Merchant Whitelist' : 'Đơn mua sắm hợp lệ' });

  if (wallet.spentThisMonthVnd + req.amountVnd > wallet.monthlyCapVnd) {
    layers.push({
      layer: '3. Hạn mức tháng',
      passed: false,
      detail: `Vượt trần ${wallet.monthlyCapVnd.toLocaleString('vi-VN')} ₫/tháng`,
    });
    return {
      allowed: false,
      blockCode: 'MONTHLY_CAP_EXCEEDED',
      blockReason: `Giao dịch ${req.amountVnd.toLocaleString('vi-VN')} ₫ vượt quá hạn mức tháng ${wallet.monthlyCapVnd.toLocaleString('vi-VN')} ₫.`,
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: layers,
    };
  }
  layers.push({
    layer: '3. Hạn mức tháng',
    passed: true,
    detail: `Còn dư ${(wallet.monthlyCapVnd - wallet.spentThisMonthVnd).toLocaleString('vi-VN')} ₫`,
  });

  if (intentKind === 'shopping_checkout') {
    if (req.targetPriceVnd && req.amountVnd > req.targetPriceVnd) {
      layers.push({ layer: '4. Price-Drop Guard', passed: false, detail: 'Giá vượt target_price_vnd trong Wishlist' });
      return {
        allowed: false,
        blockCode: 'PRICE_DROP_GUARD_FAILED',
        blockReason: 'Giá sản phẩm chưa chạm ngưỡng mục tiêu để kích hoạt checkout.',
        requiresPasskey: false,
        passkeyReasons: [],
        spikePct: 0,
        policyLayers: layers,
      };
    }
    if (typeof req.affordabilityScore === 'number' && req.affordabilityScore < 70) {
      layers.push({ layer: '4. Price-Drop Guard', passed: false, detail: `Affordability ${req.affordabilityScore}/100 < 70` });
      return {
        allowed: false,
        blockCode: 'AFFORDABILITY_BELOW_70',
        blockReason: `Điểm an toàn tài chính ${req.affordabilityScore}/100 (< 70), từ chối tạo lệnh chi.`,
        requiresPasskey: false,
        passkeyReasons: [],
        spikePct: 0,
        policyLayers: layers,
      };
    }
    layers.push({ layer: '4. Price-Drop Guard', passed: true, detail: 'Đạt ngưỡng giá & Affordability >= 70' });
  } else {
    layers.push({ layer: '4. Price-Drop Guard', passed: true, detail: 'Áp dụng hóa đơn định kỳ' });
  }

  const base = req.expectedBaselineVnd ?? 0;
  const spikePct = base > 0 ? Math.round(((req.amountVnd - base) / base) * 1000) / 10 : 0;
  const passkeyReasons: string[] = [];
  if (req.amountVnd > wallet.perTxLimitVnd) {
    passkeyReasons.push(`Vượt giới hạn mỗi giao dịch (${wallet.perTxLimitVnd.toLocaleString('vi-VN')} ₫)`);
  }
  if (spikePct > 20) {
    passkeyReasons.push(`Biến động hóa đơn tăng +${spikePct}% (> 20%)`);
  }
  if (intentKind === 'shopping_checkout') {
    passkeyReasons.push('Mua sắm mới yêu cầu xác thực Passkey');
  }

  const requiresPasskey = passkeyReasons.length > 0;
  layers.push({
    layer: '5. Passkey Step-Up (AP2)',
    passed: true,
    detail: requiresPasskey ? `Bắt buộc Passkey (${passkeyReasons[0]})` : 'Đạt chuẩn tự động hóa không cần step-up',
  });

  return { allowed: true, requiresPasskey, passkeyReasons, spikePct, policyLayers: layers };
}

export async function prepareBillOrCheckout(params: {
  tx?: Tx | null;
  workspaceId: string;
  walletOverride?: AgentWalletConfig;
  merchantCanonical: string;
  category?: string;
  amountVnd: number;
  expectedBaselineVnd?: number;
  intentKind?: 'recurring_bill' | 'shopping_checkout';
  targetPriceVnd?: number;
  affordabilityScore?: number;
  nowMs?: number;
  ttlSeconds?: number;
  bankBin?: string;
  accountNo?: string;
}): Promise<PaymentIntentCardPayload> {
  const nowForMonth = params.nowMs ?? Date.now();
  const wallet = params.walletOverride ?? (await getAgentWallet(params.tx ?? null, params.workspaceId, vnMonth(nowForMonth)));
  const evalRes = evaluateAgentPaymentPolicy(wallet, {
    merchantCanonical: params.merchantCanonical,
    amountVnd: params.amountVnd,
    expectedBaselineVnd: params.expectedBaselineVnd,
    intentKind: params.intentKind,
    targetPriceVnd: params.targetPriceVnd,
    affordabilityScore: params.affordabilityScore,
  });
  if (!evalRes.allowed) {
    return {
      allowed: false,
      blockCode: evalRes.blockCode,
      blockReason: evalRes.blockReason,
      policyLayers: evalRes.policyLayers,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const ttlMs = (params.ttlSeconds ?? 600) * 1000;
  const randHex = randomBytes(5).toString('hex').toUpperCase();
  const billCode = `FW-BILL-${randHex}`;
  const intentToken = `fw_pi_${randomBytes(16).toString('hex')}`;
  const id = `pi-${nowMs}-${randHex.toLowerCase()}`;
  const receiver = vietQrReceiver();
  const bankBin = params.bankBin || receiver.bankBin;
  const accountNo = params.accountNo || receiver.accountNo;
  const vietQrPayload = buildVietQrEmvCoPayload({
    bankBin,
    accountNo,
    amountVnd: params.amountVnd,
    memo: billCode,
  });

  const intent: PaymentIntentRecord = {
    id,
    workspaceId: params.workspaceId,
    intentToken,
    billCode,
    merchantCanonical: params.merchantCanonical,
    category: params.category || 'Hóa đơn',
    amountVnd: Math.round(params.amountVnd),
    expectedBaselineVnd: params.expectedBaselineVnd,
    requiresPasskey: evalRes.requiresPasskey,
    passkeyReasons: evalRes.passkeyReasons,
    vietQrPayload,
    bankBin,
    accountNo,
    demoAccount: !params.accountNo && receiver.demoAccount,
    intentKind: params.intentKind ?? 'recurring_bill',
    status: 'pending',
    expiresAt: new Date(nowMs + ttlMs).toISOString(),
    createdAt: new Date(nowMs).toISOString(),
  };

  if (params.tx) {
    await params.tx.query(
      `INSERT INTO fw_commerce.payment_intents(
         workspace_id, id, intent_token, bill_code, merchant_canonical, amount_vnd, status,
         requires_passkey, vietqr_payload, idempotency_key, expires_at, intent_kind, category
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        params.workspaceId,
        intent.id,
        intent.intentToken,
        intent.billCode,
        intent.merchantCanonical,
        intent.amountVnd,
        'pending',
        intent.requiresPasskey,
        intent.vietQrPayload,
        `idem-${intent.id}`,
        intent.expiresAt,
        intent.intentKind,
        intent.category,
      ],
    );
  } else {
    MEMORY_INTENTS.set(intent.intentToken, intent);
    MEMORY_BILL_TO_TOKEN.set(intent.billCode, intent.intentToken);
  }

  return {
    allowed: true,
    policyLayers: evalRes.policyLayers,
    intent,
  };
}

async function tryLinkSettledBillToPlanItem(params: {
  tx: Tx;
  workspaceId: string;
  eventId: string;
  eventFamily: string;
  accountId: string;
  merchantCanonical: string;
  category: string;
  date: string;
}): Promise<string | null> {
  return safeSubquery(
    params.tx,
    'wallet_link_plan',
    async () => {
      const planRows = (
        await params.tx.query<{ id: string; version?: number; payload: any }>(
          `SELECT id, version, payload FROM fw_business.plans WHERE workspace_id = $1 AND COALESCE((payload->>'archived')::boolean, false) = false`,
          [params.workspaceId],
        )
      ).rows;
      const mFold = fold(params.merchantCanonical);
      const cFold = fold(params.category);
      for (const pr of planRows) {
        const pl = pr.payload ?? {};
        if (pl.kind !== 'expense') continue;
        if (pl.accountId && pl.accountId !== params.accountId) continue;
        const titleFold = fold(String(pl.name ?? pl.title ?? pl.description ?? ''));
        const catFold = fold(String(pl.category ?? ''));
        const matchesMerchant = titleFold.includes(mFold) || mFold.includes(titleFold);
        const matchesCat = catFold && catFold === cFold;
        if (!matchesMerchant && !matchesCat) continue;
        const existingLink = await params.tx.one(
          `SELECT id FROM fw_business.links WHERE workspace_id = $1 AND active = true AND event_family = $2`,
          [params.workspaceId, params.eventFamily],
        );
        if (existingLink) return null;
        let occurrenceId = `${pr.id}:${params.date.slice(0, 7)}`;
        try {
          if (pl.start && pl.end) {
            const occs = occurrences(
              { id: pr.id, version: Number(pr.version ?? 0), payload: pl },
              String(pl.end),
            );
            const monthHit = occs.find((o) => o.date.slice(0, 7) === params.date.slice(0, 7)) ?? occs[0];
            if (monthHit) occurrenceId = monthHit.id;
          }
        } catch {
          // Keep fallback monthly occurrenceId
        }
        const linkId = token();
        await params.tx.query(
          `INSERT INTO fw_business.links(workspace_id, id, plan_id, event_family, payload)
           VALUES ($1, $2, $3, $4, $5::jsonb)`,
          [
            params.workspaceId,
            linkId,
            pr.id,
            params.eventFamily,
            JSON.stringify({
              planItemId: pr.id,
              planItemVersion: Number(pr.version ?? 0),
              eventId: params.eventId,
              occurrenceId,
              reason: `Tự động đối soát ${params.merchantCanonical}`,
            }),
          ],
        );
        return pr.id;
      }
      return null;
    },
    null,
  );
}

async function writeDoubleEntryBillLedgerEvent(params: {
  tx?: Tx | null;
  workspaceId: string;
  billCode: string;
  merchantCanonical: string;
  category: string;
  amountVnd: number;
  date: string;
  source: 'agent_sandbox' | 'bank_webhook';
}): Promise<string> {
  const eventId = params.tx ? token() : `ev-${Date.now()}-${randomBytes(2).toString('hex')}`;
  const description = `Thanh toán ${params.source === 'bank_webhook' ? 'Bank Webhook' : 'Ví AI'} · ${params.merchantCanonical} (${params.billCode})`;
  if (params.tx) {
    const accRow = await params.tx.one(
      `SELECT id, version FROM fw_finance.accounts
       WHERE workspace_id = $1 AND COALESCE((payload->>'archived')::boolean, false) = false
       ORDER BY (CASE WHEN payload->>'kind' = 'bank' THEN 0 ELSE 1 END), id
       LIMIT 1`,
      [params.workspaceId],
    );
    const accountId = accRow ? String(accRow.id) : 'bank';
    const nextAccVersion = Number(accRow?.version ?? 0) + 1;
    const payload = {
      kind: 'expense',
      amount: { value: String(Math.round(params.amountVnd)), currency: 'VND' },
      date: params.date,
      accountId,
      description,
      category: params.category || 'Hóa đơn',
      posting: 'posted',
      reconciliation: 'clear',
      reference: params.billCode,
      source: params.source,
    };
    await eventRevision(params.tx, params.workspaceId, eventId, 0, payload);
    await group(params.tx, params.workspaceId, eventId, 0, posting(payload));
    if (accRow) {
      await params.tx.query(
        `UPDATE fw_finance.accounts SET version = version + 1 WHERE workspace_id = $1 AND id = $2`,
        [params.workspaceId, accountId],
      );
      await safeSubquery(
        params.tx,
        'wallet_acc_history',
        async () => {
          const histPayload = {
            id: token(),
            at: new Date().toISOString(),
            action: params.source,
            reason: description,
            actorId: 'agent-wallet',
            version: nextAccVersion,
            evidenceIds: [],
          };
          await params.tx!.query(
            `INSERT INTO fw_finance.history(workspace_id, id, object_id, payload) VALUES ($1,$2,$3,$4::jsonb)`,
            [params.workspaceId, histPayload.id, accountId, JSON.stringify(histPayload)],
          );
          await params.tx!.query(
            `INSERT INTO fw_finance.history(workspace_id, id, object_id, payload) VALUES ($1,$2,$3,$4::jsonb)`,
            [
              params.workspaceId,
              token(),
              eventId,
              JSON.stringify({ ...histPayload, version: 0 }),
            ],
          );
        },
        undefined,
      );
    }
    const matchedPlanItemId = await tryLinkSettledBillToPlanItem({
      tx: params.tx,
      workspaceId: params.workspaceId,
      eventId,
      eventFamily: eventId,
      accountId,
      merchantCanonical: params.merchantCanonical,
      category: params.category || 'Hóa đơn',
      date: params.date,
    });
    // Trigger capture_business_version on fw_business.facts so /home, HUD & AI Agent immediately reflect settled balance + links
    await params.tx.query(`UPDATE fw_finance.workspaces SET version = version + 1 WHERE id = $1`, [params.workspaceId]);
    await safeSubquery(
      params.tx,
      'wallet_audit',
      async () => {
        await params.tx!.query(
          `INSERT INTO fw_ai.ai_audit_trail(workspace_id, id, actor_id, action_type, summary, after_snapshot)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
          [
            params.workspaceId,
            token(),
            'agent-wallet',
            params.source,
            description,
            JSON.stringify({
              eventId,
              billCode: params.billCode,
              amountVnd: params.amountVnd,
              ...(matchedPlanItemId ? { matchedPlanItemId } : {}),
            }),
          ],
        );
      },
      undefined,
    );
  } else {
    IN_MEMORY_LEDGER_EVENTS.push({
      workspaceId: params.workspaceId,
      eventId,
      payload: {
        kind: 'expense',
        amountVnd: params.amountVnd,
        description,
        category: params.category || 'Hóa đơn',
        date: params.date,
        reference: params.billCode,
        source: params.source,
        doubleEntry: true,
      },
    });
  }
  return eventId;
}

export async function settlePaymentIntent(params: {
  tx?: Tx | null;
  workspaceId: string;
  intentToken: string;
  passkeyVerified?: boolean;
  nowMs?: number;
  walletOverride?: AgentWalletConfig;
  source?: 'agent_sandbox' | 'bank_webhook';
}): Promise<{
  settled: boolean;
  code?: string;
  message: string;
  intent?: PaymentIntentRecord;
  eventId?: string;
}> {
  let intent: PaymentIntentRecord | undefined;
  if (params.tx) {
    const row = await params.tx.one(
      `SELECT * FROM fw_commerce.payment_intents WHERE workspace_id = $1 AND intent_token = $2 FOR UPDATE`,
      [params.workspaceId, params.intentToken],
    );
    if (row) {
      intent = {
        id: String(row.id),
        workspaceId: String(row.workspace_id),
        intentToken: String(row.intent_token),
        billCode: String(row.bill_code),
        merchantCanonical: String(row.merchant_canonical),
        category: String(row.category ?? 'Hóa đơn'),
        intentKind: row.intent_kind === 'shopping_checkout' ? 'shopping_checkout' : 'recurring_bill',
        amountVnd: Number(row.amount_vnd),
        requiresPasskey: Boolean(row.requires_passkey),
        passkeyReasons: [],
        vietQrPayload: String(row.vietqr_payload),
        bankBin: vietQrReceiver().bankBin,
        accountNo: vietQrReceiver().accountNo,
        status: row.status,
        passkeyVerifiedAt: row.passkey_verified_at ? String(row.passkey_verified_at) : null,
        linkedEventId: row.linked_event_id ? String(row.linked_event_id) : null,
        expiresAt: new Date(row.expires_at).toISOString(),
        createdAt: new Date(row.created_at).toISOString(),
        settledAt: row.settled_at ? new Date(row.settled_at).toISOString() : null,
      };
    }
  } else {
    intent = MEMORY_INTENTS.get(params.intentToken);
  }

  if (!intent) {
    return { settled: false, code: 'INTENT_NOT_FOUND', message: 'Không tìm thấy One-Time Payment Intent.' };
  }
  if (intent.status === 'settled') {
    return { settled: false, code: 'TOKEN_ALREADY_USED', message: 'One-Time Token đã được sử dụng (chặn replay).' };
  }
  const nowMs = params.nowMs ?? Date.now();
  if (intent.status === 'expired' || nowMs > Date.parse(intent.expiresAt)) {
    intent.status = 'expired';
    if (params.tx) {
      await params.tx.query(
        `UPDATE fw_commerce.payment_intents SET status = 'expired' WHERE workspace_id = $1 AND id = $2`,
        [params.workspaceId, intent.id],
      );
    }
    return { settled: false, code: 'TOKEN_EXPIRED', message: 'One-Time Token đã hết hạn (> 10 phút).' };
  }
  if (intent.requiresPasskey && !params.passkeyVerified && params.source !== 'bank_webhook') {
    return { settled: false, code: 'PASSKEY_REQUIRED', message: 'Giao dịch yêu cầu xác thực WebAuthn Passkey.' };
  }

  // Lock the wallet row so concurrent settlements cannot both pass the monthly cap.
  const wallet =
    params.walletOverride ?? (await getAgentWallet(params.tx ?? null, params.workspaceId, vnMonth(nowMs), { forUpdate: true }));
  if (params.source !== 'bank_webhook') {
    // Re-evaluate the policy at settlement: the kill-switch or whitelist may have changed since the intent was issued.
    if (!wallet.enabled || wallet.paused) {
      return { settled: false, code: wallet.paused ? 'WALLET_PAUSED' : 'WALLET_DISABLED', message: 'Ví Ủy Quyền AI đang tắt hoặc tạm dừng (Kill-Switch).' };
    }
    if (intent.intentKind !== 'shopping_checkout' && !merchantInWhitelist(intent.merchantCanonical, wallet.merchantWhitelist)) {
      return { settled: false, code: 'MERCHANT_NOT_WHITELISTED', message: `Đơn vị "${intent.merchantCanonical}" không còn trong Merchant Whitelist.` };
    }
    if (wallet.spentThisMonthVnd + intent.amountVnd > wallet.monthlyCapVnd) {
      return { settled: false, code: 'MONTHLY_CAP_EXCEEDED', message: 'Vượt hạn mức chi tháng của Ví Ủy Quyền AI.' };
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  const eventId = await writeDoubleEntryBillLedgerEvent({
    tx: params.tx,
    workspaceId: params.workspaceId,
    billCode: intent.billCode,
    merchantCanonical: intent.merchantCanonical,
    category: intent.category,
    amountVnd: intent.amountVnd,
    date: vnDate(nowMs),
    source: params.source ?? 'agent_sandbox',
  });

  intent.status = 'settled';
  intent.settledAt = nowIso;
  intent.linkedEventId = eventId;
  if (params.passkeyVerified) intent.passkeyVerifiedAt = nowIso;

  if (params.tx) {
    await params.tx.query(
      `UPDATE fw_commerce.payment_intents
       SET status = 'settled', settled_at = $3, linked_event_id = $4,
           passkey_verified_at = COALESCE($5, passkey_verified_at)
       WHERE workspace_id = $1 AND id = $2`,
      [params.workspaceId, intent.id, nowIso, eventId, params.passkeyVerified ? nowIso : null],
    );
  }
  wallet.spentThisMonthVnd += intent.amountVnd;
  await saveAgentWallet(params.tx ?? null, wallet);

  return {
    settled: true,
    message: `Đã thanh toán & hạch toán Double-Entry ${intent.amountVnd.toLocaleString('vi-VN')} ₫ cho ${intent.merchantCanonical}.`,
    intent,
    eventId,
  };
}

export function verifyBankWebhookAuth(
  headers: Record<string, string | string[] | undefined>,
  rawBody: string,
  secret: string,
): boolean {
  const cleanSecret = String(secret ?? '').trim();
  if (!cleanSecret) return false;

  const getHeader = (name: string): string => {
    const val = headers[name.toLowerCase()] ?? headers[name];
    return Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
  };

  const authHeader = getHeader('authorization').trim();
  const apiKeyMatch = authHeader.match(/^(?:Apikey|Bearer)\s+(.+)$/i);
  const directSecret = getHeader('x-fw-webhook-secret').trim() || (apiKeyMatch ? apiKeyMatch[1].trim() : '');
  if (directSecret) {
    const a = Buffer.from(directSecret, 'utf8');
    const b = Buffer.from(cleanSecret, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  const sig = getHeader('x-sepay-signature').trim() || getHeader('x-casso-signature').trim();
  if (sig) {
    const expectedHex = createHmac('sha256', cleanSecret).update(rawBody).digest('hex');
    const a = Buffer.from(sig.toLowerCase(), 'utf8');
    const b = Buffer.from(expectedHex.toLowerCase(), 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  return false;
}

export function extractBillCodeFromText(text: string): string | null {
  const m = String(text ?? '').toUpperCase().match(/\b(FW-BILL-[A-Z0-9]{4,12})\b/);
  return m ? m[1] : null;
}

export async function processBankWebhook(params: {
  tx?: Tx | null;
  payload: BankWebhookPayload;
  nowMs?: number;
}): Promise<BankWebhookResult> {
  const p = params.payload;
  const searchText = `${p.code ?? ''} ${p.content ?? ''} ${p.description ?? ''}`;
  const billCode = extractBillCodeFromText(searchText);
  if (!billCode) {
    return {
      matched: false,
      status: 'IGNORED',
      code: 'NO_BILL_CODE',
      message: 'Webhook không chứa mã đối soát FW-BILL-xxxx.',
    };
  }

  const transferAmount = Math.round(Number(p.transferAmount ?? p.amount ?? 0));
  if (p.transferType === 'out') {
    return { matched: false, status: 'IGNORED', code: 'OUTGOING_TRANSFER', billCode, message: 'Bỏ qua giao dịch chuyển đi.' };
  }
  let intentToken: string | undefined;
  let workspaceId = '';

  if (params.tx) {
    // Webhooks have no signed-in user, so RLS hides every workspace. resolve_bill_code (migration 018)
    // maps the bill code to its workspace and owner; we then act inside that owner's RLS context.
    // The payload's own workspaceId is never trusted.
    const owner = await params.tx.one(`SELECT workspace_id, subject_id FROM fw_commerce.resolve_bill_code($1)`, [billCode]);
    if (owner?.workspace_id) {
      workspaceId = String(owner.workspace_id);
      await params.tx.context(String(owner.subject_id), workspaceId);
      const webhookConsentOk = await hasConsentPurpose(params.tx, workspaceId, 'source_webhook');
      if (!webhookConsentOk) {
        return {
          matched: false,
          status: 'IGNORED',
          code: 'CONSENT_REVOKED',
          billCode,
          message: 'Người dùng đã tắt nguồn đồng bộ Bank Webhook tại Trung tâm Bảo mật.',
        };
      }
      const row = await params.tx.one(
        `SELECT intent_token, amount_vnd, status FROM fw_commerce.payment_intents WHERE workspace_id = $1 AND bill_code = $2 ORDER BY created_at DESC LIMIT 1`,
        [workspaceId, billCode],
      );
      if (row) {
        if (row.status === 'settled') {
          return { matched: true, status: 'IGNORED', code: 'ALREADY_SETTLED', billCode, message: `Hóa đơn ${billCode} đã được đối soát trước đó.` };
        }
        if (transferAmount < Number(row.amount_vnd)) {
          return { matched: false, status: 'FAILED', code: 'AMOUNT_MISMATCH', billCode, message: 'Số tiền webhook nhỏ hơn số tiền khóa trên Intent.' };
        }
        intentToken = String(row.intent_token);
      }
    }
  } else if (!params.tx) {
    intentToken = MEMORY_BILL_TO_TOKEN.get(billCode);
    const memIntent = intentToken ? MEMORY_INTENTS.get(intentToken) : undefined;
    if (memIntent) {
      workspaceId = memIntent.workspaceId;
      if (!(await hasConsentPurpose(null, workspaceId, 'source_webhook'))) {
        return {
          matched: false,
          status: 'IGNORED',
          code: 'CONSENT_REVOKED',
          billCode,
          message: 'Người dùng đã tắt nguồn đồng bộ Bank Webhook tại Trung tâm Bảo mật.',
        };
      }
      if (memIntent.status === 'settled') {
        return { matched: true, status: 'IGNORED', code: 'ALREADY_SETTLED', billCode, message: `Hóa đơn ${billCode} đã được đối soát trước đó.` };
      }
      if (transferAmount < memIntent.amountVnd) {
        return { matched: false, status: 'FAILED', code: 'AMOUNT_MISMATCH', billCode, message: 'Số tiền chuyển khoản không khớp.' };
      }
    }
  }

  if (!intentToken || !workspaceId) {
    return {
      matched: false,
      status: 'IGNORED',
      code: 'INTENT_NOT_FOUND',
      billCode,
      message: `Không tìm thấy Payment Intent cho mã ${billCode}.`,
    };
  }

  const settled = await settlePaymentIntent({
    tx: params.tx,
    workspaceId,
    intentToken,
    passkeyVerified: true,
    nowMs: params.nowMs,
    source: 'bank_webhook',
  });

  if (!settled.settled || !settled.intent) {
    return {
      matched: false,
      status: 'FAILED',
      code: settled.code,
      billCode,
      message: settled.message,
    };
  }

  return {
    matched: true,
    status: 'PAID',
    billCode,
    intentId: settled.intent.id,
    eventId: settled.eventId,
    amountVnd: settled.intent.amountVnd,
    merchantCanonical: settled.intent.merchantCanonical,
    message: `Bank Webhook đã đối soát ${billCode} → PAID và ghi sổ kép (${settled.eventId}).`,
  };
}

export function isBillPaymentIntentQuery(question: string): boolean {
  const f = fold(question);
  if (
    /\b(?:them giao dich|xoa giao dich|lap ke hoach|de xuat them|kiem tra tien nhan roi|du bao|radar tai chinh|ngay chay tui|runway)\b/.test(
      f,
    )
  ) {
    return false;
  }
  const hasExplicitAction =
    /\b(?:thanh toan|tao ma vietqr|chuan bi thanh toan|sandbox pay|one-time token)\b/.test(f) ||
    (/\b(?:chuyen khoan|chuyen tien|tra tien|dong tien)\b/.test(f) &&
      !/\bkiem tra tien\b/.test(f) &&
      !/\bdong tien\b/.test(f));
  if (!hasExplicitAction) return false;
  return (
    /\b(?:hoa don|evn|tien dien|vnpt|internet|tien nuoc|vi uy quyen|vietqr|p2p)\b/.test(f) ||
    /\b(?:chuyen khoan|chuyen tien)\s+(?:cho|toi)\b/.test(f)
  );
}
