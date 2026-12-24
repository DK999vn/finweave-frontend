import { useState, type FormEvent } from 'react';
import { BookmarkPlus, RotateCcw, Trash2 } from 'lucide-react';
import { CATEGORY_OPTIONS, deleteTagRule, resetDefaultTagRules, upsertTagRule, type TagRule } from '../domain/tag-rules';
import { dataMode } from '../services/api';
import { Badge, Button } from './ui';

const KINDS = { any: 'Cả hai', expense: 'Tiền ra', income: 'Tiền vào' } as const;

export function TagRuleManager({ rules, onChange }: { rules: TagRule[]; onChange: (rules: TagRule[]) => void }) {
  const [pattern, setPattern] = useState('');
  const [kind, setKind] = useState<keyof typeof KINDS>('any');
  const [category, setCategory] = useState<string>('Ăn uống');
  const [tag, setTag] = useState('');

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!pattern.trim()) return;
    onChange(upsertTagRule(rules, { pattern: pattern.trim(), category, customTag: tag.trim() || pattern.trim(), kind, matchField: 'counterparty', autoConfirm: true }));
    setPattern('');
    setTag('');
  };

  return (
    <details className="rule-manager">
      <summary>Quy tắc tự phân loại ({rules.length})</summary>
      <div className="stack">
        <p className="small muted">Khi ảnh có tên người hoặc cửa hàng trong danh sách này, FinWeave tự chọn danh mục và nhãn cho bạn.</p>
        <form onSubmit={add} className="filter-grid">
          <div className="field">
            <label htmlFor="rule-pattern">Tên người hoặc cửa hàng</label>
            <input id="rule-pattern" placeholder="VD: HIGHLANDS" value={pattern} onChange={(e) => setPattern(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rule-kind">Áp dụng cho</label>
            <select id="rule-kind" value={kind} onChange={(e) => setKind(e.target.value as keyof typeof KINDS)}>
              {Object.entries(KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rule-cat">Danh mục áp dụng</label>
            <select id="rule-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORY_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rule-tag">Nhãn (không bắt buộc)</label>
            <input id="rule-tag" placeholder="VD: Ăn trưa nhóm" value={tag} onChange={(e) => setTag(e.target.value)} />
          </div>
          <div className="row">
            <Button type="submit"><BookmarkPlus size={15} /> Thêm quy tắc</Button>
            {dataMode === 'synthetic_mock' && (
              <Button type="button" variant="ghost" onClick={() => onChange(resetDefaultTagRules())}><RotateCcw size={15} /> Khôi phục mặc định</Button>
            )}
          </div>
        </form>
        <ul className="rule-list">
          {rules.map((rule) => (
            <li key={rule.id}>
              <span><strong>{rule.pattern}</strong> <span className="small muted">{KINDS[rule.kind ?? 'any']}</span></span>
              <span className="row"><Badge>{rule.category}</Badge><span className="tag-pill">#{rule.customTag}</span></span>
              <Button type="button" variant="ghost" aria-label={`Xóa quy tắc ${rule.pattern}`} onClick={() => onChange(deleteTagRule(rules, rule.id))}><Trash2 size={14} /></Button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
