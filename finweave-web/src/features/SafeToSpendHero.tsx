// FR-DASH-01: ba con số chính trên cùng Tổng quan. Giao diện chỉ đủ để kiểm FR; màu, câu chữ, chuyển động để M10.
import { ChevronDown } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { MoneyValue, useApp } from '../app/context';
import { Badge, Button } from '../components/ui';
import { safeToSpendFor } from '../domain/safe-to-spend';
import { fmtDate } from '../domain/selectors';
import { paydayDay, readPayday, writePayday, type PaydayAnswer } from '../services/payday';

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
  const view = useMemo(() => (store ? safeToSpendFor(store, paydayDay(answer)) : null), [store, answer]);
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
      <div className="safe-hero-top">
        <Tile testId="safe-today" label="Định mức hôm nay (bình quân ngày)" value={view.safeToSpendToday} big negative={view.safeToSpend < 0n} expanded={open} onToggle={toggle} />
        <button
          type="button"
          className="safe-toggle-btn"
          aria-expanded={open}
          aria-controls="safe-explain"
          onClick={toggle}
        >
          <span>{open ? 'Ẩn cách tính' : 'Xem cách tính'}</span>
          <ChevronDown size={15} className="safe-toggle-chevron" data-open={open} aria-hidden="true" />
        </button>
      </div>
      <p className="small" data-testid="safe-period">
        {view.rolling ? `Tiêu được 30 ngày tới` : `Tiêu được đến ${until} (còn ${view.daysLeft} ngày)`}: <strong><MoneyValue value={str(view.safeToSpend)} /></strong>
        {view.rolling ? ' (chưa biết ngày nhận tiền)' : ''}
      </p>
      {view.safeToSpendToday < 0n && view.safeToSpend >= 0n && (
        <p className="small muted" role="status">
          Hôm nay bạn đã chi <MoneyValue value={str(view.spentToday)} /> vượt định mức bình quân mỗi ngày, nhưng tổng Tiêu được cả kỳ tới {until} vẫn còn <MoneyValue value={str(view.safeToSpend)} />.
        </p>
      )}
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
            <Row testId="explain-safe" label={`Tiêu được tới ngày ${until}`} value={view.safeToSpend} sign="= " />
            <Row testId="explain-spent-today" label={`Đã chi hôm nay. Tiêu được hôm nay = (Tiêu được + đã chi hôm nay) chia ${view.daysLeft} ngày, rồi trừ đã chi hôm nay`} value={view.spentToday} />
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
