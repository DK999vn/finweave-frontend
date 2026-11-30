// FR-PLAN-04 mục 3: khả năng kịp hạn nói bằng lời, kèm số cần góp thêm mỗi tháng.
// Dùng đúng số của dòng "Cần dành khoảng … / tháng" ngay phía trên (goalMonthlyNeed) và ngày dự kiến của projectGoal,
// để hai câu trên cùng một thẻ không lệch nhau.
import { MoneyValue } from '../app/context';
import type { Goal } from '../domain/model';
import { D } from '../domain/selectors';

type Projection = { funded: string; achievedAt: string | null };
type Need = { required: string | null; months: number };

export function GoalFeasibility({ goal, projection, need }: { goal: Goal; projection: Projection; need: Need }) {
  if (D(projection.funded).gte(goal.target)) return null;
  const onTrack = projection.achievedAt !== null && projection.achievedAt <= goal.due;
  const planned = goal.contributionSchedule ? D(goal.contributionSchedule.amount) : D(0);
  const extra = need.required ? D(need.required).minus(planned) : null;
  return (
    <p className={onTrack ? 'small' : 'notice'} role="status" data-testid="goal-feasibility" data-goal={goal.id} data-on-track={onTrack}>
      {onTrack
        ? 'Khả năng kịp hạn đang tốt nếu góp đúng lịch.'
        : extra && extra.gt(0) && need.months > 0
          ? <>Khả năng kịp hạn đang thấp. Góp thêm <MoneyValue value={extra.toFixed(0)} />/tháng (tổng <MoneyValue value={need.required} />/tháng) là kịp.</>
          : 'Khả năng kịp hạn đang thấp: hãy dời hạn, tăng mức góp hoặc giảm số tiền mục tiêu.'}
    </p>
  );
}
