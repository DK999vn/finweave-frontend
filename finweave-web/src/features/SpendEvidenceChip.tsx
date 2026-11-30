// FR-DEMO-07 bước 2 (M04-T05): chip dưới câu trả lời về khoản chi, mở trang Giao dịch đã lọc đúng danh mục và kỳ.
import { useMemo } from 'react';
import { Link } from 'react-router';
import { MoneyValue, useApp } from '../app/context';
import { spendEvidence } from '../domain/spend-evidence';

export function SpendEvidenceChip({ question }: { question: string }) {
  const store = useApp()?.store;
  const evidence = useMemo(() => (store ? spendEvidence(store, question) : null), [store, question]);
  if (!evidence || evidence.count === 0) return null;
  return (
    <Link className="btn" to={evidence.href} data-testid="spend-evidence-chip" data-count={evidence.count}>
      Xem {evidence.count} giao dịch {evidence.category} {evidence.periodLabel} · <MoneyValue value={evidence.total.toString()} />
    </Link>
  );
}
