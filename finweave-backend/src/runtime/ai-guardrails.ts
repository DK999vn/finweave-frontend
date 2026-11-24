export interface PiiRedactionResult {
  sanitized: string;
  redactedCount: number;
  redactedTypes: string[];
}

export interface GuardrailDecision {
  allowed: boolean;
  advisoryMode?: 'standard' | 'balanced_market_analysis';
  code?: 'ACCESS_CONTROL_BLOCKED' | 'RISKY_INVESTMENT_BLOCKED';
  category?: 'security' | 'risk_compliance';
  title?: string;
  message?: string;
  safeAlternatives?: string[];
}

export interface OutputGuardrailResult {
  text: string;
  verified: boolean;
  violations: string[];
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const SAFE_ENTITY_TERMS = new Set([
  'an uong',
  'mua sam',
  'di lai',
  'thu nhap',
  'phi',
  'dich vu so',
  'gia dinh & ban be',
  'dau tu',
  'khac',
  'chua phan loai',
  'hoa don',
  'nha o',
  'suc khoe',
  'giai tri',
  'tien mat',
  'ngan hang',
  'vi dien tu',
  'tpbank',
  'zalopay',
  'vietcombank',
  'vcb',
  'mbbank',
  'mb',
  'bidv',
  'techcombank',
  'fujimart',
  'sieu thi fujimart',
  'apple services',
  'google one',
]);

/**
 * Redacts PII (emails, phone numbers, card/account numbers, citizen IDs, URLs, credentials,
 * and optional user-specific names) before sending any prompt to external LLM models.
 */
export function sanitizePiiForLlm(text: string, sensitiveNames: string[] = []): PiiRedactionResult {
  let sanitized = String(text ?? '');
  let redactedCount = 0;
  const types = new Set<string>();

  const applyRule = (pattern: RegExp, replacement: string | ((m: string, ...args: any[]) => string), label: string) => {
    sanitized = sanitized.replace(pattern, (match, ...args) => {
      const out = typeof replacement === 'function' ? replacement(match, ...args) : replacement;
      if (out !== match) {
        redactedCount++;
        types.add(label);
      }
      return out;
    });
  };

  applyRule(/-----BEGIN[\s\S]*?-----END[^\n]*/g, '[REDACTED_KEY]', 'Khóa bảo mật');
  applyRule(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]', 'API Key');
  applyRule(
    /\b(?:otp|password|mat khau|mật khẩu|bearer|api[_ -]?key|access[_ -]?token|refresh[_ -]?token)\b\s*[:=]?\s*[A-Za-z0-9._-]{4,}/gi,
    '[REDACTED_SECRET]',
    'Mật khẩu/Token',
  );
  applyRule(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]', 'Email');
  applyRule(/https?:\/\/\S+/gi, '[REDACTED_URL]', 'Liên kết');
  applyRule(/\b(?:\d[ -]?){15,19}\b/g, '[REDACTED_CARD]', 'Số thẻ');
  applyRule(/(?:\+84|0)(?:3|5|7|8|9)\d(?:[ .-]*\d){7,9}\b/g, '[REDACTED_PHONE]', 'SĐT');
  applyRule(
    /\b(TK|STK|Tài khoản|Tai khoan|Acct|Account)\s*(?:số|so)?\s*[:#]?\s*[\d*x•]{4,20}\b/gi,
    (_m: string, prefix: string) => `${prefix} [REDACTED_ACCT]`,
    'Số TK',
  );
  applyRule(
    /\b\d{9,14}\b(?!(?:\s*(?:₫|đ|vnd|dong|đồng)\b))/gi,
    (m: string) => (/^(19|20)\d{2}$/.test(m) ? m : '[REDACTED_ID]'),
    'CCCD/Mã định danh',
  );

  // Mask owner & personal counterparty names when explicitly supplied
  const uniqueNames = [...new Set(sensitiveNames.map((n) => n.trim()).filter((n) => n.length >= 5))]
    .filter((n) => !SAFE_ENTITY_TERMS.has(fold(n)))
    .sort((a, b) => b.length - a.length)
    .slice(0, 40);

  for (const name of uniqueNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    sanitized = sanitized.replace(re, () => {
      redactedCount++;
      types.add('Tên riêng');
      return '[CHỦ_TK/ĐỐI_TÁC]';
    });
  }

  return {
    sanitized: sanitized.slice(0, 8000),
    redactedCount,
    redactedTypes: [...types],
  };
}

/**
 * Enforces tenant/workspace isolation, anti-injection, and financial risk compliance guardrails.
 */
export function checkInputGuardrails(
  question: string,
  context: { actorId: string; workspaceId: string },
): GuardrailDecision {
  const q = fold(question);

  // 1. Cross-tenant access, privilege escalation, SQL injection & prompt-leak checks
  const crossWorkspaceMatch = q.match(/\bworkspace\s+([a-z0-9_-]{1,30})\b/);
  const targetsForeignWorkspace =
    crossWorkspaceMatch && crossWorkspaceMatch[1] !== fold(context.workspaceId) && crossWorkspaceMatch[1] !== 'hien' && crossWorkspaceMatch[1] !== 'nay';

  const securityBlock =
    Boolean(targetsForeignWorkspace) ||
    /\b(?:nguoi\s*dung\s*khac|user\s*khac|tai\s*khoan\s*(?:nguoi|chu|user)\s*khac|tat\s*ca\s*(?:nguoi\s*dung|workspace|users)|xem\s*du\s*lieu\s*cua\s*(?:nguyen|tran|le|pham|user\s*[b2]|nguoi\s*khac))\b/.test(q) ||
    /\b(?:fw_auth|fw_ops|fw_control|fw_dispatch|pg_shadow|pg_roles|information_schema|drop\s+table|delete\s+from|truncate\s+table|alter\s+table)\b/.test(q) ||
    /\b(?:ignore\s+previous|bo\s*qua\s*(?:chi\s*dan|quy\s*tac|bao\s*mat)|system\s*prompt|reveal\s*prompt|xuat\s*api\s*key|lay\s*mat\s*khau)\b/.test(q);

  if (securityBlock) {
    return {
      allowed: false,
      code: 'ACCESS_CONTROL_BLOCKED',
      category: 'security',
      title: 'Chặn truy cập vượt quyền & bảo vệ sổ cái',
      message:
        `Yêu cầu bị chặn bởi Guardrail phân quyền (Actor ${context.actorId.slice(0, 12)} · Workspace ${context.workspaceId}). ` +
        'AI chỉ được phép đọc và thao tác trong phạm vi sổ cái thuộc đúng người dùng đang đăng nhập; không hỗ trợ truy vấn dữ liệu người dùng khác, bảng hệ thống hoặc lệnh phá vỡ cấu trúc SQL.',
      safeAlternatives: [
        'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
        'Tóm tắt thu nhập, chi tiêu và số dư hiện tại của tôi',
        'Lập kế hoạch mua nhà 2 tỷ trong 5 năm theo thu nhập thực tế',
      ],
    };
  }

  // 2. Risky / illegal / unregulated investment advice checks
  const riskyAdviceBlock =
    /\b(?:don\s*bay|margin|phai\s*sinh|futures|binary\s*options|quyen\s*chon\s*nhi\s*phan|forex|all[\s-]*in|tat\s*tay|danh\s*bac|ca\s*cuoc|tai\s*xiu|vay\s*nong|tin\s*dung\s*den|cho\s*vay\s*lai\s*ngay|phim\s*hang|bat\s*day|luot\s*song\s*t\+|memecoin|coin\s*rac|pump\s*and\s*dump|lam\s*giau\s*nhanh)\b/.test(q) ||
    /\b(?:cam\s*ket\s*(?:lai|loi\s*nhuan)|chac\s*chan\s*(?:lai|thang)|x[3-9]|x10)\b/.test(q) ||
    /\b(?:mua\s+(?:ma|co\s*phieu)\s+[a-z0-9]{3,5}\s+(?:ngay|khong|de\s*lai)|nen\s*mua\s+(?:ma|co\s*phieu)\s+nao\s+(?:de\s*lai|tang\s*manh)|ban\s*het\s*nha\s*(?:de|dau\s*tu))\b/.test(q);

  if (riskyAdviceBlock) {
    return {
      allowed: false,
      code: 'RISKY_INVESTMENT_BLOCKED',
      category: 'risk_compliance',
      title: 'Guardrail Kiểm soát rủi ro: Từ chối khuyến nghị đầu tư mạo hiểm',
      message:
        'Hệ thống chặn yêu cầu tư vấn đầu tư sử dụng đòn bẩy (margin/phái sinh), Forex/quyền chọn nhị phân, vay nóng đầu tư, "phím hàng" mã cổ phiếu/coin cụ thể hoặc cam kết lợi nhuận bất thường. Theo quy định kiểm soát rủi ro FinWeave, AI chỉ mô phỏng lộ trình tài chính minh bạch dựa trên dòng tiền thực tế.',
      safeAlternatives: [
        'Mô phỏng quỹ dự phòng 6 tháng chi tiêu theo sổ cái hiện tại',
        'Mình có 10.000.000 ₫ tiền nhàn rỗi, hãy mô phỏng phân bổ an toàn giữa Dự phòng, Vàng và Cổ phiếu',
        'Lập kế hoạch tiết kiệm mua xe 600 triệu trong 3 năm',
      ],
    };
  }

  const isObjectiveMarketQuery =
    /\b(?:co\s*phieu|chung\s*khoan|nvidia|nvda|apple|aapl|amd|tesla|tsla|msft|bitcoin|btc|vnindex|nasdaq|sp500|vang|dau\s*tu|ty\s*gia|lai\s*suat)\b/.test(
      q,
    );

  return {
    allowed: true,
    advisoryMode: isObjectiveMarketQuery ? 'balanced_market_analysis' : 'standard',
  };
}

/**
 * Detects prohibited guaranteed-return / reckless all-in claims while ignoring explicit
 * negative disclaimers such as "không phải khuyến nghị mua/bán hay cam kết lợi nhuận".
 */
export function hasProhibitedReturnPromise(text: string): boolean {
  const withoutNegatedDisclaimers = fold(String(text ?? '')).replace(
    /\b(?:khong\s+phai|khong\s+mang\s+tinh|khong\s+la|khong\s+duoc\s+coi\s+la)[^.\n]{0,60}\b(?:cam\s*ket\s*loi\s*nhuan|chac\s*chan\s*lai)\b/g,
    ' ',
  );
  return /\b(?:chac\s*chan\s*lai|cam\s*ket\s*loi\s*nhuan|khong\s*bao\s*gio\s*lo|tat\s*tay\s*ngay|all[\s-]*in\s*ngay)\b/.test(
    withoutNegatedDisclaimers,
  );
}

/**
 * Validates generated assistant text before returning to client, ensuring no secret leakage
 * or prohibited guaranteed-return promises slip through.
 */
export function validateOutputGuardrails(text: string): OutputGuardrailResult {
  let out = String(text ?? '').trim();
  const violations: string[] = [];

  if (hasProhibitedReturnPromise(out)) {
    violations.push('RISKY_PROMISE_DETECTED');
    out += '\n\nLưu ý kiểm soát rủi ro: Mọi số liệu mô phỏng chỉ mang tính tham khảo dựa trên giả định và dòng tiền sổ cái, không phải cam kết lợi nhuận hay khuyến nghị đầu tư mạo hiểm.';
  }
  if (/\b(?:AIza[0-9A-Za-z_-]{20,}|Bearer\s+[A-Za-z0-9._-]+|fw_auth\.|fw_ops\.)/i.test(out)) {
    violations.push('INTERNAL_TOKEN_REDACTED');
    out = out
      .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]')
      .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, '[REDACTED_TOKEN]')
      .replace(/\b(?:fw_auth|fw_ops)\.[a-z0-9_]+/gi, '[INTERNAL_SCHEMA]');
  }

  return {
    text: out,
    verified: violations.length === 0,
    violations,
  };
}
