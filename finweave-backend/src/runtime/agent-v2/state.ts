// Agent v2: khối trạng thái gửi kèm mỗi lượt. Thay cho các bộ đoán câu tiếp nối bằng regex: model thấy ngày hôm nay,
// tài khoản, danh mục, giao dịch gần nhất và các thẻ của lượt trước (đã vào sổ hay chưa) rồi tự hiểu câu ngắn.
import { fmtVnDate, vnTodayIso } from '../ai-routing-helpers.ts';
import { moneyText, type ToolArtifacts } from './artifacts.ts';
import { accountsOf, ledgerRows, type LedgerRow } from './ledger.ts';
import { workspaceCategories } from './proposals.ts';

export interface RecentTurn {
  prompt: string;
  toolCalls: Array<{ name: string; title: string; args: Record<string, unknown> }>;
  needInput?: { prompt: string; missingFields: string[] };
}

export interface StateInput {
  facts: any;
  clockIso: string;
  readOnly: boolean;
  personalizedAdviceConsent: boolean;
  recentTurns: RecentTurn[];
}

const WEEKDAY = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
const KIND_VI: Record<string, string> = { expense: 'chi', income: 'thu', transfer: 'chuyển nội bộ', refund: 'hoàn tiền' };

/** Đọc các lượt đã lưu của cuộc trò chuyện (fw_assistant.messages.payload) thành dạng gọn cho khối trạng thái. */
export function recentTurnsFromMessages(payloads: any[]): RecentTurn[] {
  return payloads
    .map((p) => ({
      prompt: String(p?.prompt ?? '').slice(0, 300),
      toolCalls: (Array.isArray(p?.response?.toolCalls) ? p.response.toolCalls : [])
        .slice(0, 10)
        .map((t: any) => ({ name: String(t?.name ?? ''), title: String(t?.title ?? ''), args: t?.args && typeof t.args === 'object' ? t.args : {} })),
      ...(p?.response?.needInput?.prompt ? { needInput: { prompt: String(p.response.needInput.prompt), missingFields: p.response.needInput.missingFields ?? [] } } : {}),
    }))
    .filter((t) => t.prompt);
}

function findInLedger(rows: LedgerRow[], args: Record<string, unknown>): LedgerRow | undefined {
  const amount = String(args.amountVnd ?? '');
  return rows.find(
    (r) => String(r.amount) === amount && r.date === String(args.date ?? '') && r.accountId === String(args.accountId ?? '') && r.kind === String(args.kind ?? ''),
  );
}

/** Thẻ ghi của lượt trước chưa thấy trong sổ: vẫn hiện trên màn hình để người dùng bấm Xác nhận. */
export function pendingCards(facts: any, recentTurns: RecentTurn[]): Array<Record<string, unknown>> {
  const rows = ledgerRows(facts);
  return (recentTurns[0]?.toolCalls ?? []).filter((t) => t.name === 'add_transaction' && !findInLedger(rows, t.args)).map((t) => t.args);
}

function rowLine(r: LedgerRow, art: ToolArtifacts): string {
  const acc = r.toAccountName ? `${r.accountName} → ${r.toAccountName}` : r.accountName;
  return `- id ${r.id} · ${fmtVnDate(r.date)} · ${KIND_VI[r.kind] ?? r.kind} ${moneyText(art, r.amount)} · ${r.description || r.category} (${r.category}) · ${acc}`;
}

export function buildStateBlock(inp: StateInput, art: ToolArtifacts): string {
  art.stateMode = true;
  try {
    return stateLines(inp, art);
  } finally {
    art.stateMode = false;
  }
}

function stateLines(inp: StateInput, art: ToolArtifacts): string {
  const today = vnTodayIso(inp.clockIso);
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);
  const weekday = WEEKDAY[new Date(today + 'T00:00:00Z').getUTCDay()];
  const accounts = accountsOf(inp.facts);
  const rows = ledgerRows(inp.facts);
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const lines: string[] = [
    '<trang_thai>',
    `Hôm nay: ${weekday}, ${fmtVnDate(today)}. Khi gọi công cụ dùng dạng ${today}; hôm qua là ${yesterday}.`,
    `Tài khoản (cái đầu là tài khoản chính): ${accounts.length ? accounts.map((a) => `${a.name} (${a.kind})`).join(', ') : 'chưa có'}.`,
    `Danh mục: ${workspaceCategories(inp.facts).join(', ')}.`,
  ];
  const recent = [...rows].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 6);
  if (rows.length) lines.push('Giao dịch ghi vào sổ gần nhất (dòng đầu là khoản vừa ghi; "vừa rồi", "lúc nãy", "vừa ghi" là dòng đầu):', ...recent.map((r) => rowLine(r, art)));
  else lines.push('Sổ chưa có giao dịch nào.');

  const last = inp.recentTurns[0];
  if (last?.toolCalls.length) {
    lines.push(`Thẻ đề xuất ở lượt trước (câu "${last.prompt}"), vẫn hiện trên màn hình để người dùng tự bấm Xác nhận:`);
    for (const t of last.toolCalls) {
      const a = t.args;
      if (t.name === 'add_transaction') {
        const hit = findInLedger(rows, a);
        const to = a.toAccountId ? ` → ${accName.get(String(a.toAccountId)) ?? a.toAccountId}` : '';
        const amount = Number(a.amountVnd) > 0 ? moneyText(art, Number(a.amountVnd)) : 'chưa có số tiền';
        lines.push(
          `- ${KIND_VI[String(a.kind)] ?? a.kind} ${amount} · ${String(a.description ?? '')} (${String(a.category ?? '')}) · ngày ${fmtVnDate(String(a.date ?? today))} · ${accName.get(String(a.accountId)) ?? a.accountId}${to} · ${hit ? `ĐÃ có trong sổ (id ${hit.id})` : 'chưa thấy trong sổ'}`,
        );
      } else {
        lines.push(`- ${t.title} (chưa rõ người dùng đã xác nhận chưa)`);
      }
    }
  }
  if (last?.needInput) lines.push(`Câu hỏi lại ở lượt trước đang chờ trả lời: "${last.needInput.prompt}"`);
  if (inp.readOnly) lines.push('Chế độ: Trợ lý AI chỉ đọc. Không tạo được thẻ ghi; nếu người dùng muốn ghi, hướng dẫn họ ghi tay.');
  if (!inp.personalizedAdviceConsent) lines.push('Người dùng chưa bật đồng ý tư vấn cá nhân hóa: tư vấn chung, không dựa trên hồ sơ cá nhân.');
  lines.push('</trang_thai>');
  return lines.join('\n');
}
