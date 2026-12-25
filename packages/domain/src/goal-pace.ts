// Mức góp đều mỗi tháng để kịp hạn của mục tiêu gần hạn nhất. Web và backend dùng chung (lỗi B36, UAT 25/12/2026:
// hai nơi đều chia cho 6 tháng cố định và lấy mục tiêu đầu danh sách, kể cả mục tiêu đã lưu trữ).
import type { IsoDate } from './safe-to-spend.ts';

export interface PacedGoal { name: string; status: string; target: bigint; saved: bigint; due: IsoDate }
export interface GoalPace { name: string; monthly: bigint; monthsLeft: number; due: IsoDate }

const monthsBetween = (from: IsoDate, to: IsoDate) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));

export function nearestGoalPace(goals: PacedGoal[], today: IsoDate): GoalPace | null {
  const goal = goals.filter((g) => g.status === 'active' && g.saved < g.target && g.due > today).sort((a, b) => a.due.localeCompare(b.due))[0];
  if (!goal) return null;
  const monthsLeft = Math.max(1, monthsBetween(today, goal.due));
  const missing = goal.target - goal.saved, n = BigInt(monthsLeft);
  return { name: goal.name, monthly: (missing + n - 1n) / n, monthsLeft, due: goal.due };
}
