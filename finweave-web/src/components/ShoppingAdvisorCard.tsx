import { useState } from 'react';
import type { ShoppingAdvisorPayload } from '../domain/shopping-advisor';
import { maskMoneyInText } from '../domain/privacy-mask';
import { useApp } from '../app/context';
import type { Store } from '../domain/model';
import { safeToSpendFor, safeToSpendImpact } from '../domain/safe-to-spend';
import { money } from '../domain/selectors';
import { paydayDay, readPayday } from '../services/payday';

/** M04-T06: thay số "Tiêu được hôm nay nếu mua" bằng số tính ở web (mua hôm nay trừ thẳng, glossary §3). */
function withLocalTodayAfter(summary: string, store: Store | undefined, priceVnd: number): string {
  if (!store) return summary;
  const impact = safeToSpendImpact(store, { kind: 'expense', amountVnd: Math.round(priceVnd), category: 'Mua sắm' }, paydayDay(readPayday()));
  if (!impact) return summary;
  const { safeToSpendToday: afterToday, safeToSpend: afterPeriod } = impact.after;
  const note =
    afterToday < 0n && afterPeriod >= 0n
      ? `Tiêu được cả kỳ còn nếu mua: ${money(afterPeriod.toString())} (vượt định mức hôm nay) `
      : `Định mức hôm nay nếu mua: ${money(afterToday.toString())}/ngày `;
  return summary.replace(/Tiêu được hôm nay nếu mua: [^·]*/, () => note);
}

const fmtVnd = (n: number | null, masked: boolean) => {
  if (n === null) return 'Chưa bật cá nhân hóa';
  if (masked) return '•••••• ₫';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
};

export function ShoppingAdvisorCard({
  advisor,
  masked,
  onPickPrompt,
  onSaveWishlist,
  onOpenPlanAim,
}: {
  advisor?: ShoppingAdvisorPayload;
  masked: boolean;
  onPickPrompt: (text: string) => void;
  onSaveWishlist?: (item: { title: string; referencePriceVnd: number; seller: string; buyUrl: string }) => void;
  onOpenPlanAim?: (item: { title: string; referencePriceVnd: number }) => void;
}) {
  const store = useApp()?.store;
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [openInstId, setOpenInstId] = useState<string | null>(null);
  if (!advisor) return null;
  // M04-T06: một nơi tính, số trên thẻ khớp Tổng quan cả khi backend tự tính khác.
  const local = advisor.context.consentGranted && store ? safeToSpendFor(store, paydayDay(readPayday())) : null;

  return (
    <section className="card stack shopping-advisor-card" data-ai-generated="true">
      <div className="row between shopping-advisor-head">
        <strong>Tư vấn mua sắm</strong>
        <span className="badge">{advisor.stage === 'clarification' ? 'Làm rõ nhu cầu' : 'Đã nạp bối cảnh'}</span>
      </div>

      <p className="small muted">{advisor.context.consentNote}</p>
      {advisor.context.consentGranted && (
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <span className="small">Tiền rảnh: <strong>{fmtVnd(advisor.context.freeCashVnd ?? (local ? Number(local.tier3Free) : null), masked)}</strong></span>
          <span className="small">Tiêu được (cả kỳ tới): <strong>{fmtVnd(advisor.context.safeToSpendVnd ?? (local ? Number(local.safeToSpend) : null), masked)}</strong></span>
        </div>
      )}

      {advisor.stage === 'clarification' && advisor.questions && (
        <div className="stack" style={{ gap: 8 }}>
          {advisor.questions.map((q) => (
            <div key={q.id} className="stack" style={{ gap: 4 }}>
              <span className="small"><strong>{q.label}</strong></span>
              <div className="suggestions">
                {q.choices.map((c) => (
                  <button
                    key={c}
                    type="button"
                    disabled={masked}
                    aria-pressed={selected[q.id] === c}
                    onClick={() => setSelected((prev) => ({ ...prev, [q.id]: c }))}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn primary"
              disabled={masked || Object.keys(selected).length === 0}
              onClick={() => onPickPrompt(`${advisor.query} · ${Object.values(selected).join(', ')}`)}
            >
              Xem 10 gợi ý theo lựa chọn
            </button>
            {advisor.canSkipToSuggestions && (
              <button type="button" className="btn" disabled={masked} onClick={() => onPickPrompt(`${advisor.query} · Bỏ qua, gợi ý luôn`)}>
                Bỏ qua, gợi ý luôn
              </button>
            )}
          </div>
        </div>
      )}

      {advisor.stage === 'recommendations' && advisor.items.length > 0 && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="shopping-advisor-scroll">
            <table className="table shopping-advisor-table">
              <thead>
                <tr>
                  <th className="shopping-advisor-sticky">Sản phẩm</th>
                  <th>Giá tham khảo</th>
                  <th>Nhà bán</th>
                  <th>Đánh giá</th>
                  <th>Độ phù hợp</th>
                  <th>Khả năng chi trả</th>
                </tr>
              </thead>
              <tbody>
                {advisor.items.map((it: any) => (
                  <tr key={it.id}>
                    <td className="shopping-advisor-sticky">{it.title}</td>
                    <td>{fmtVnd(it.referencePriceVnd, masked)}</td>
                    <td>{it.seller}</td>
                    <td>{it.ratingText}</td>
                    <td>{it.fitScore}/100</td>
                    <td>{it.affordabilityScore !== null ? `${it.affordabilityScore}/100 · ${it.verdict}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {advisor.items.map((it: any) => (
              <div key={it.id} className="card stack shopping-advisor-item">
                <div className="row between" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <strong>{it.title}</strong>
                  <span className="badge">{it.badge}{it.verdict ? ` · ${it.verdict}` : ''}</span>
                </div>
                <div className="small">
                  <strong>{fmtVnd(it.referencePriceVnd, masked)}</strong> · {it.priceNote} ({it.fetchedAt}) · {it.seller} · {it.ratingText}
                  {it.affordabilityScore !== null && ` · Điểm chi trả ${it.affordabilityScore}/100`}
                </div>
                <ul className="small shopping-advisor-pros">
                  {(it.pros ?? []).map((p: string, pi: number) => <li key={pi}>{maskMoneyInText(p, masked)}</li>)}
                </ul>
                <p className="small muted">Lưu ý: {maskMoneyInText(it.caveat, masked)}</p>
                {Array.isArray(it.prePurchaseWarnings) && it.prePurchaseWarnings.length > 0 && (
                  <div className="notice info small" role="note">
                    {it.prePurchaseWarnings.map((w: string, wi: number) => <div key={wi}>{maskMoneyInText(w, masked)}</div>)}
                  </div>
                )}
                {it.affiliateDisclosure && (
                  <p className="meta muted small">{it.affiliateDisclosure}</p>
                )}
                {(it.options ?? []).length > 0 && (
                  <div className="stack" style={{ gap: 3, marginTop: 4 }}>
                    {it.options.map((op: any) => {
                      // M04-T06: "Tiêu được hôm nay nếu mua" luôn tính ở web bằng đúng hàm của Tổng quan, kể cả khi số đến từ backend.
                      const summary = op.id === 'pay_now' && op.safeToSpendTodayAfterVnd !== null ? withLocalTodayAfter(op.summary, store, it.referencePriceVnd) : op.summary;
                      return (
                        <div key={op.id} className="small">
                          <strong>{op.label}:</strong> {maskMoneyInText(summary, masked)}
                        </div>
                      );
                    })}
                  </div>
                )}
                {openInstId === it.id && (
                  <p className="small muted">
                    Trả góp 0% gồm phí chuyển đổi 3%: nên so với lãi suất tiết kiệm trước khi chốt để tránh vượt ngân sách tháng.
                  </p>
                )}
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <a className="btn primary" href={it.buyUrl} target="_blank" rel="noopener noreferrer">Mua tại {it.seller}</a>
                  <a className="btn" href={it.searchUrl} target="_blank" rel="noopener noreferrer">Tìm trên {it.seller}</a>
                  {onSaveWishlist && (
                    <button type="button" className="btn" disabled={masked} onClick={() => onSaveWishlist(it)}>
                      Lưu danh sách theo dõi giá
                    </button>
                  )}
                  {onOpenPlanAim && (
                    <button type="button" className="btn" disabled={masked} onClick={() => onOpenPlanAim(it)}>
                      Đưa vào mục tiêu
                    </button>
                  )}
                  <button type="button" className="btn" onClick={() => setOpenInstId(openInstId === it.id ? null : it.id)}>
                    Xem trả góp
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="meta muted">{advisor.disclaimer}</p>
    </section>
  );
}
