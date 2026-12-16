export interface AgentWalletConfig {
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

export interface PaymentIntentCardPayload {
  allowed: boolean;
  blockCode?: string;
  blockReason?: string;
  policyLayers: PolicyLayerStatus[];
  intent?: {
    id: string;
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
    /** Mock mode never has a real receiving account: the QR must not be paid. */
    demoAccount?: boolean;
    status: 'pending' | 'settled' | 'expired' | 'cancelled';
    expiresAt: string;
  };
}

export const DEFAULT_AGENT_WALLET: AgentWalletConfig = {
  enabled: true,
  paused: false,
  monthlyCapVnd: 2_000_000,
  perTxLimitVnd: 500_000,
  spentThisMonthVnd: 0,
  spentMonth: '2026-11',
  merchantWhitelist: ['EVN Điện lực', 'VNPT Internet', 'FPT Telecom', 'Nước sạch Hà Nội', 'Tiền nhà'],
};

const WALLET_KEY = 'finweave.agentWallet.v1';
const INTENTS_KEY = 'finweave.paymentIntents.v1';

const fold = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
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
  const bankBin = params.bankBin || '970400';
  const accountNo = params.accountNo || '0000000000';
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

export function loadLocalAgentWallet(): AgentWalletConfig {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const raw = localStorage.getItem(WALLET_KEY);
      if (raw) return { ...DEFAULT_AGENT_WALLET, ...JSON.parse(raw) };
    }
  } catch {
    // Node Vitest without storage
  }
  return { ...DEFAULT_AGENT_WALLET };
}

export function saveLocalAgentWallet(wallet: AgentWalletConfig): void {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(WALLET_KEY, JSON.stringify(wallet));
    }
  } catch {
    // Non-browser ignore
  }
}

export function isP2pTransferTarget(merchantOrPrompt: string): boolean {
  const f = fold(merchantOrPrompt);
  if (/\b(?:p2p|ca nhan|chuyen khoan cho|chuyen tien cho|chuyen khoan toi|gui tien cho)\b/.test(f)) return true;
  if (/\b(?:nguyen |tran |le |pham |hoang |vu |dang |bui |do )\w+/.test(f) && !/\b(?:evn|vnpt|fpt|nuoc|tien nha)\b/.test(f)) {
    return true;
  }
  return false;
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
      blockReason: 'Ví Ủy Quyền AI đang tắt. Bật lại trong Trung tâm Quản trị nếu muốn sử dụng.',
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
      policyLayers: [{ layer: '1. Kill-Switch', passed: false, detail: 'Đang tạm dừng (Paused)' }],
    };
  }
  layers.push({ layer: '1. Kill-Switch', passed: true, detail: 'Ví đang hoạt động bình thường' });

  const intentKind = req.intentKind ?? 'recurring_bill';
  if (isP2pTransferTarget(req.merchantCanonical)) {
    layers.push({ layer: '2. Whitelist & Anti-P2P', passed: false, detail: `Chặn chuyển khoản P2P: ${req.merchantCanonical}` });
    return {
      allowed: false,
      blockCode: 'P2P_TRANSFER_BLOCKED',
      blockReason: `Ví Ủy Quyền AI cấm tuyệt đối chuyển khoản P2P tới tài khoản cá nhân (${req.merchantCanonical}).`,
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: layers,
    };
  }

  const mFold = fold(req.merchantCanonical);
  const inWhitelist = wallet.merchantWhitelist.some((w) => {
    const wf = fold(w);
    return mFold.includes(wf) || wf.includes(mFold);
  });
  if (intentKind === 'recurring_bill' && !inWhitelist) {
    layers.push({ layer: '2. Whitelist & Anti-P2P', passed: false, detail: `Ngoài danh sách cho phép: ${req.merchantCanonical}` });
    return {
      allowed: false,
      blockCode: 'MERCHANT_NOT_WHITELISTED',
      blockReason: `Đơn vị "${req.merchantCanonical}" chưa nằm trong Merchant Whitelist được cấp phép.`,
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: layers,
    };
  }
  layers.push({ layer: '2. Whitelist & Anti-P2P', passed: true, detail: inWhitelist ? 'Trong Merchant Whitelist' : 'Đơn mua sắm có kiểm soát' });

  if (wallet.spentThisMonthVnd + req.amountVnd > wallet.monthlyCapVnd) {
    layers.push({ layer: '3. Hạn mức tháng', passed: false, detail: `Vượt trần ${wallet.monthlyCapVnd.toLocaleString('vi-VN')} ₫/tháng` });
    return {
      allowed: false,
      blockCode: 'MONTHLY_CAP_EXCEEDED',
      blockReason: `Giao dịch ${req.amountVnd.toLocaleString('vi-VN')} ₫ khiến tổng chi tháng vượt hạn mức ${wallet.monthlyCapVnd.toLocaleString('vi-VN')} ₫.`,
      requiresPasskey: false,
      passkeyReasons: [],
      spikePct: 0,
      policyLayers: layers,
    };
  }
  layers.push({ layer: '3. Hạn mức tháng', passed: true, detail: `Còn dư ${(wallet.monthlyCapVnd - wallet.spentThisMonthVnd).toLocaleString('vi-VN')} ₫` });

  if (intentKind === 'shopping_checkout') {
    if (req.targetPriceVnd && req.amountVnd > req.targetPriceVnd) {
      layers.push({ layer: '4. Price-Drop Guard', passed: false, detail: 'Giá hiện tại cao hơn ngưỡng canh giá' });
      return {
        allowed: false,
        blockCode: 'PRICE_DROP_GUARD_FAILED',
        blockReason: 'Giá chưa giảm xuống ngưỡng mục tiêu trong Wishlist.',
        requiresPasskey: false,
        passkeyReasons: [],
        spikePct: 0,
        policyLayers: layers,
      };
    }
    if (typeof req.affordabilityScore === 'number' && req.affordabilityScore < 70) {
      layers.push({ layer: '4. Price-Drop Guard', passed: false, detail: `Điểm an toàn ${req.affordabilityScore}/100 < 70` });
      return {
        allowed: false,
        blockCode: 'AFFORDABILITY_BELOW_70',
        blockReason: `Affordability Score chỉ đạt ${req.affordabilityScore}/100 (< 70), chưa đủ an toàn để AI mở thanh toán.`,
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
    passkeyReasons.push(`Số tiền vượt ngưỡng/giao dịch (${wallet.perTxLimitVnd.toLocaleString('vi-VN')} ₫)`);
  }
  if (spikePct > 20) {
    passkeyReasons.push(`Hóa đơn tăng bất thường +${spikePct}% (> 20%)`);
  }
  if (intentKind === 'shopping_checkout') {
    passkeyReasons.push('Đơn mua sắm mới cần xác nhận sinh trắc học');
  }

  const requiresPasskey = passkeyReasons.length > 0;
  layers.push({
    layer: '5. Xác nhận vân tay hoặc khuôn mặt (AP2)',
    passed: true,
    detail: requiresPasskey ? `Bắt buộc xác thực vân tay hoặc khuôn mặt (${passkeyReasons[0]})` : 'Trong hạn mức tự động',
  });

  return { allowed: true, requiresPasskey, passkeyReasons, spikePct, policyLayers: layers };
}

const MEMORY_INTENT_MAP = new Map<string, NonNullable<PaymentIntentCardPayload['intent']>>();

function readIntentStore(): Record<string, NonNullable<PaymentIntentCardPayload['intent']>> {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const raw = localStorage.getItem(INTENTS_KEY);
      if (raw) return JSON.parse(raw);
    }
  } catch {
    // Fallback
  }
  return Object.fromEntries(MEMORY_INTENT_MAP.entries());
}

function writeIntentStore(all: Record<string, NonNullable<PaymentIntentCardPayload['intent']>>): void {
  MEMORY_INTENT_MAP.clear();
  for (const [k, v] of Object.entries(all)) MEMORY_INTENT_MAP.set(k, v);
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(INTENTS_KEY, JSON.stringify(all));
    }
  } catch {
    // Non-browser
  }
}

export function createLocalPaymentIntent(params: {
  wallet?: AgentWalletConfig;
  merchantCanonical: string;
  category?: string;
  amountVnd: number;
  expectedBaselineVnd?: number;
  intentKind?: 'recurring_bill' | 'shopping_checkout';
  targetPriceVnd?: number;
  affordabilityScore?: number;
  nowMs?: number;
}): PaymentIntentCardPayload {
  const wallet = params.wallet ?? loadLocalAgentWallet();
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
  const now = params.nowMs ?? Date.now();
  const randHex = Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .toUpperCase()
    .padStart(6, '0');
  const billCode = `FW-BILL-${randHex}`;
  const intentToken = `fw_pi_${randHex.toLowerCase()}_${now.toString(36)}`;
  const intent: NonNullable<PaymentIntentCardPayload['intent']> = {
    id: `pi-${now}-${randHex.toLowerCase()}`,
    intentToken,
    billCode,
    merchantCanonical: params.merchantCanonical,
    category: params.category || 'Hóa đơn',
    amountVnd: Math.round(params.amountVnd),
    expectedBaselineVnd: params.expectedBaselineVnd,
    requiresPasskey: evalRes.requiresPasskey,
    passkeyReasons: evalRes.passkeyReasons,
    vietQrPayload: buildVietQrEmvCoPayload({ amountVnd: params.amountVnd, memo: billCode }),
    bankBin: '970400',
    accountNo: '0000000000',
    demoAccount: true,
    status: 'pending',
    expiresAt: new Date(now + 10 * 60_000).toISOString(),
  };

  const all = readIntentStore();
  all[intentToken] = intent;
  writeIntentStore(all);

  return { allowed: true, policyLayers: evalRes.policyLayers, intent };
}

export function settleLocalPaymentIntent(params: {
  intentToken: string;
  passkeyVerified?: boolean;
  nowMs?: number;
  wallet?: AgentWalletConfig;
}): { settled: boolean; code?: string; message: string; intent?: NonNullable<PaymentIntentCardPayload['intent']> } {
  const all = readIntentStore();
  const intent = all[params.intentToken];
  if (!intent) {
    return { settled: false, code: 'INTENT_NOT_FOUND', message: 'Không tìm thấy One-Time Payment Intent.' };
  }
  if (intent.status === 'settled') {
    return { settled: false, code: 'TOKEN_ALREADY_USED', message: 'Mã xác nhận thanh toán đã được sử dụng.' };
  }
  const now = params.nowMs ?? Date.now();
  if (intent.status === 'expired' || now > Date.parse(intent.expiresAt)) {
    intent.status = 'expired';
    all[params.intentToken] = intent;
    writeIntentStore(all);
    return { settled: false, code: 'TOKEN_EXPIRED', message: 'Mã xác nhận thanh toán đã hết hạn (> 10 phút).' };
  }
  if (intent.requiresPasskey && !params.passkeyVerified) {
    return { settled: false, code: 'PASSKEY_REQUIRED', message: 'Giao dịch bắt buộc xác thực bằng vân tay hoặc khuôn mặt.' };
  }
  const wallet = params.wallet ?? loadLocalAgentWallet();
  if (wallet.spentThisMonthVnd + intent.amountVnd > wallet.monthlyCapVnd) {
    return { settled: false, code: 'MONTHLY_CAP_EXCEEDED', message: 'Vượt hạn mức chi tháng của Ví Ủy Quyền AI.' };
  }

  intent.status = 'settled';
  all[params.intentToken] = intent;
  writeIntentStore(all);

  wallet.spentThisMonthVnd += intent.amountVnd;
  saveLocalAgentWallet(wallet);

  return { settled: true, message: `Đã thanh toán ${intent.amountVnd.toLocaleString('vi-VN')} ₫ cho ${intent.merchantCanonical}.`, intent };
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
