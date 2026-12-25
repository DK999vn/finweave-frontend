// Hồ sơ tính Tiêu được. Ngày lương chỉ lấy câu trả lời thật người dùng gửi kèm yêu cầu (web giữ ở services/payday.ts).
// Cột payday_of_month chưa nơi nào ghi câu trả lời, chỉ có số 5 mặc định, nên không dùng: trước đây ai từng đổi quyền
// của Trợ lý đều bị tính lương ngày 5 và số Trợ lý nói lệch với Tổng quan (lỗi B37, UAT 25/12/2026).
import type { BriefingProfileOptions } from './ai-briefing.ts';
import { safeSubquery, type Tx } from './uow.ts';

export function parsePayday(value: unknown): number | null {
  const day = Number(value);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

export async function loadFinanceProfile(tx: Tx, workspaceId: string, payday: unknown): Promise<BriefingProfileOptions> {
  const row = await safeSubquery(
    tx,
    'finance_profile',
    () => tx.one('SELECT default_statement_day, emergency_months_target FROM fw_commerce.user_finance_profile WHERE workspace_id = $1', [workspaceId]),
    undefined,
  );
  return {
    paydayOfMonth: parsePayday(payday),
    defaultStatementDay: row?.default_statement_day ? Number(row.default_statement_day) : null,
    emergencyMonthsTarget: row?.emergency_months_target ? Number(row.emergency_months_target) : 3,
  };
}
