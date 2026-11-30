// FR-DASH-01: ba con số chính trên cùng Tổng quan. Giao diện chỉ đủ để kiểm FR; màu, câu chữ, chuyển động để M10.
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { MoneyValue, useApp } from '../app/context';
import { Badge, Button } from '../components/ui';
import { safeToSpendFor } from '../domain/safe-to-spend';
import { fmtDate } from '../domain/selectors';
import { dataMode } from '../services/api';
import { activeWorkspace } from '../services/real-transport';

// FR-DASH-01 mục 4: hỏi ngày lương một lần. Chưa có trường lưu trên máy chủ (hợp đồng API đang ghim), nên lưu theo workspace trên thiết bị.
type PaydayAnswer = { day: number } | { skipped: true };
const paydayKey = () => 'finweave.payday.v1:' + (dataMode === 'synthetic_mock' ? 'W-DEMO' : activeWorkspace() ?? 'none');
function readPayday(): PaydayAnswer | null {
  try {
    const value = JSON.parse(localStorage.getItem(paydayKey()) || 'null');
    if (Number.isInteger(value?.day) && value.day >= 1 && value.day <= 31) return { day: value.day };
    if (value?.skipped === true) return { skipped: true };
  } catch { /* bộ nhớ trình duyệt bị chặn: hỏi lại là chấp nhận được */ }
  return null;
}
function writePayday(answer: PaydayAnswer) {
  try { localStorage.setItem(paydayKey(), JSON.stringify(answer)); } catch { /* như trên */ }
}

const str = (value: bigint) => value.toString();

function Tile({ testId, label, value, big = false, negative, expanded, onToggle }: { testId: string; label: string; value: bigint; big?: boolean; negative: boolean; expanded: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="safe-tile" data-testid={testId} aria-expanded={expanded} aria-controls="safe-explain" onClick={onToggle}>
      <span className={big ? 'hero-label' : 'small muted'}>{label}</span>
      <span className={(big ? 'hero-money ' : '') + (negative ? 'expense-text' : '')} data-testid={testId + '-value'}>
        <MoneyValue value={str(value)} metric={big} />
      </span>
    </button>
  );
}

function Row({ testId, label, value, sign = '' }: { testId: string; label: ReactNode; value: bigint; sign?: string }) {
  return <><dt>{label}</dt><dd>{sign}<span data-testid={testId}><MoneyValue value={str(value)} /></span></dd></>;
}

export function SafeToSpendHero() {
  const { store } = useApp();
  const [answer, setAnswer] = useState<PaydayAnswer | null>(() => readPayday());
  const [open, setOpen] = useState(false);
  const [draftDay, setDraftDay] = useState('');
  const view = useMemo(() => (store ? safeToSpendFor(store, answer && 'day' in answer ? answer.day : null) : null), [store, answer]);
  if (!view) return null;
  const until = fmtDate(view.periodEnd).slice(0, 5);
  const toggle = () => setOpen(x => !x);
  const savePayday = (e: FormEvent) => {
    e.preventDefault();
    const day = Number(draftDay);
    if (!Number.isInteger(day) || day < 1 || day > 31) return;
    writePayday({ day });
    setAnswer({ day });
  };
  const skipPayday = () => { writePayday({ skipped: true }); setAnswer({ skipped: true }); };
  return (
    <section className="card safe-hero stack" data-testid="safe-to-spend" data-tone={view.tone} data-rolling={view.rolling} data-days-left={view.daysLeft} data-period-end={view.periodEnd} aria-labelledby="safe-today-label">
      <h2 id="safe-today-label" className="sr-only">Tiêu được hôm nay</h2>
      <Tile testId="safe-today" label="Tiêu được hôm nay" value={view.safeToSpendToday} big negative={view.safeToSpendToday < 0n} expanded={open} onToggle={toggle} />
      <p className="small" data-testid="safe-period">
        {view.rolling ? `30 ngày tới (chưa biết ngày nhận tiền)` : `đến ngày nhận tiền ${until} (còn ${view.daysLeft} ngày)`}
      </p>
      {view.tone === 'red' && (
        <p className="notice error" role="status" data-testid="safe-warning">
          Thiếu <MoneyValue value={str(view.shortfall)} /> để trả các khoản phải trả tới ngày {until}.
        </p>
      )}
      {view.tone === 'yellow' && (
        <p className="notice" role="status" data-testid="safe-warning">
          <Badge tone="warning">Dưới mức an toàn</Badge> Thiếu <MoneyValue value={str(view.shortfall)} /> để góp mục tiêu như kế hoạch tới ngày {until}.
        </p>
      )}
      <div className="safe-secondary">
        <Tile testId="after-bills" label="Còn sau hóa đơn" value={view.tier1AfterBills} negative={view.tier1AfterBills < 0n} expanded={open} onToggle={toggle} />
        <Tile testId="free-money" label="Tiền rảnh" value={view.tier3Free} negative={view.tier3Free < 0n} expanded={open} onToggle={toggle} />
      </div>
      {open && (
        <div id="safe-explain" data-testid="safe-explain" className="safe-explain">
          <h3>Cách tính</h3>
          <dl>
            <Row testId="explain-spendable" label="Số dư các tài khoản chi tiêu được (trừ phần đã để dành cho mục tiêu)" value={view.spendable} />
            <Row testId="explain-obligations" label={`Trừ khoản phải trả tới ngày ${until}`} value={view.obligationsDue} sign="− " />
            <Row testId="explain-after-bills" label="Còn sau hóa đơn" value={view.tier1AfterBills} sign="= " />
            <Row testId="explain-sinking" label="Trừ phần để dành cho khoản chi không theo tháng" value={view.sinkingUnfunded} sign="− " />
            <Row testId="explain-goals" label="Trừ phần chưa góp cho mục tiêu kỳ này" value={view.goalUnfunded} sign="− " />
            <Row testId="explain-safe" label={`Tiêu được tới ngày ${until}, chia ${view.daysLeft} ngày ra Tiêu được hôm nay`} value={view.safeToSpend} sign="= " />
            <Row testId="explain-essential" label={`Trừ chi thiết yếu dự kiến ${view.daysLeft} ngày${view.essentialLowConfidence ? ' (ước lượng, chưa đủ 3 tuần dữ liệu)' : ''}`} value={view.essentialRemaining} sign="− " />
            <Row testId="explain-free" label="Tiền rảnh" value={view.tier3Free} sign="= " />
          </dl>
        </div>
      )}
      {view.rolling && !answer && (
        <form className="row safe-payday" onSubmit={savePayday} data-testid="payday-question">
          <label htmlFor="payday-input">Ngày lương của bạn là ngày mấy?</label>
          <select id="payday-input" value={draftDay} onChange={e => setDraftDay(e.target.value)}>
            <option value="">Chọn ngày</option>
            {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select>
          <Button type="submit" disabled={!draftDay}>Lưu</Button>
          <Button type="button" variant="ghost" onClick={skipPayday}>Bỏ qua</Button>
        </form>
      )}
    </section>
  );
}
