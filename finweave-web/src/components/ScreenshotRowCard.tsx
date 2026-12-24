import { useId, useState } from 'react';
import { BookmarkPlus, ChevronDown } from 'lucide-react';
import type { ScreenshotRow } from '../services/screenshots';
import { isBlocked, missingInRow } from '../domain/screenshot-review';
import { money } from '../domain/selectors';
import { CATEGORY_OPTIONS } from '../domain/tag-rules';
import { MoneyInput } from './MoneyInput';
import { Badge, Button } from './ui';

const shortDate = (date: string) => date.split('-').reverse().join('/');

/** Một dòng đọc từ ảnh: bình thường chỉ hiện nội dung, ngày, tiền và danh mục; dòng cần xem thì mở sẵn ô sửa. */
export function ScreenshotRowCard({
  row,
  number,
  selected,
  disabled,
  dateError,
  onSelect,
  onChange,
  onRemember,
}: {
  row: ScreenshotRow;
  number: number;
  selected: boolean;
  disabled: boolean;
  dateError: string | null;
  onSelect: (selected: boolean) => void;
  onChange: (change: Partial<ScreenshotRow>) => void;
  onRemember: () => void;
}) {
  const id = useId();
  const blocked = isBlocked(row);
  const [open, setOpen] = useState(!blocked && (row.warnings.length > 0 || !!missingInRow(row)));
  const [remembered, setRemembered] = useState(false);
  const needsReview = row.warnings.length > 0 || !!missingInRow(row) || !!dateError;
  const field = (name: string) => `${id}-${name}`;

  return (
    <article className={`screenshot-row${needsReview ? ' needs-review' : ''}`}>
      <div className="screenshot-row-head">
        <input type="checkbox" aria-label={`Chọn giao dịch ${number}`} checked={selected} disabled={disabled || blocked} onChange={(e) => onSelect(e.target.checked)} />
        <div className="screenshot-row-text">
          <strong>{row.description || 'Chưa có nội dung'}</strong>
          <span className="small muted">
            {row.date ? shortDate(row.date) : 'Chưa có ngày'}{row.time && ` · ${row.time.slice(0, 5)}`}{row.bank && ` · ${row.bank}`}
          </span>
        </div>
        <strong className={`screenshot-row-amount ${row.kind}`}>
          {row.amount ? `${row.kind === 'income' ? '+' : row.kind === 'expense' ? '−' : ''}${money(row.amount)}` : 'Chưa có số tiền'}
        </strong>
      </div>

      {(needsReview || blocked) && (
        <div className="screenshot-row-notes">
          <Badge tone="warning">{blocked ? 'Không ghi được' : 'Cần bạn xem'}</Badge>
          <ul className="small">
            {row.warnings.map((w) => <li key={w}>{w.replace('BLOCKED: ', '')}</li>)}
            {dateError && <li>{dateError}</li>}
          </ul>
        </div>
      )}

      {!blocked && (
        <div className="screenshot-row-tools">
          <select aria-label={`Danh mục giao dịch ${number}`} value={row.category || 'Chưa phân loại'} disabled={disabled} onChange={(e) => onChange({ category: e.target.value })}>
            {CATEGORY_OPTIONS.map((c) => <option key={c}>{c}</option>)}
          </select>
          <Button type="button" variant="ghost" aria-expanded={open} aria-controls={field('form')} onClick={() => setOpen(!open)}>
            {open ? 'Thu gọn' : 'Sửa'} <ChevronDown size={15} className={open ? 'is-open' : ''} />
          </Button>
        </div>
      )}

      {open && (
        <fieldset id={field('form')} disabled={disabled} className="screenshot-fields">
          <legend className="sr-only">Thông tin giao dịch {number}</legend>
          <div className="field">
            <label htmlFor={field('kind')}>Tiền vào hay ra</label>
            <select id={field('kind')} value={row.kind} aria-invalid={row.kind === 'unknown'} onChange={(e) => onChange({ kind: e.target.value as ScreenshotRow['kind'] })}>
              <option value="unknown">Chọn</option>
              <option value="expense">Tiền ra</option>
              <option value="income">Tiền vào</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={field('amount')}>Số tiền</label>
            <MoneyInput id={field('amount')} aria-invalid={!row.amount} value={row.amount} onValueChange={(amount) => onChange({ amount: amount === '0' ? '' : amount.slice(0, 15) })} />
          </div>
          <div className="field">
            <label htmlFor={field('date')}>Ngày giao dịch</label>
            <input id={field('date')} type="date" aria-invalid={!row.date || !!dateError} value={row.date} onChange={(e) => onChange({ date: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor={field('ref')}>Mã giao dịch</label>
            <input id={field('ref')} maxLength={80} value={row.reference} onChange={(e) => onChange({ reference: e.target.value })} />
          </div>
          <div className="field wide">
            <label htmlFor={field('desc')}>Nội dung</label>
            <input id={field('desc')} maxLength={80} aria-invalid={!row.description.trim()} value={row.description} onChange={(e) => onChange({ description: e.target.value })} />
          </div>
          <div className="field wide">
            <label htmlFor={field('tag')}>Nhãn (không bắt buộc)</label>
            <input id={field('tag')} maxLength={32} placeholder="VD: Cà phê với bạn" value={row.customTag || ''} onChange={(e) => onChange({ customTag: e.target.value })} />
          </div>
          {row.counterparty && (
            <Button type="button" variant="ghost" className="wide" disabled={remembered} onClick={() => { onRemember(); setRemembered(true); }}>
              <BookmarkPlus size={15} /> {remembered ? 'Đã nhớ cho lần sau' : `Lần sau gặp "${row.counterparty.slice(0, 24)}" thì phân loại như vậy`}
            </Button>
          )}
        </fieldset>
      )}
    </article>
  );
}
