import { useState } from 'react';
import type { ShoppingAdvisorPayload } from '../domain/shopping-advisor';

const fmtVnd = (n: number | null, masked: boolean) => {
  if (n === null) return 'Chưa bật cá nhân hóa';
  if (masked) return '•••••• ₫';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
};

export function ShoppingAdvisorCard({
  advisor,
  masked,
  onPickPrompt,
}: {
  advisor?: ShoppingAdvisorPayload;
  masked: boolean;
  onPickPrompt: (text: string) => void;
}) {
  const [selected, setSelected] = useState<Record<string, string>>({});
  if (!advisor) return null;

  return (
    <section className="card stack" data-ai-generated="true" style={{ padding: 12, gap: 10 }}>
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <strong>Tư vấn mua sắm</strong>
        <span className="badge">{advisor.stage === 'clarification' ? 'Làm rõ nhu cầu' : 'Đã nạp bối cảnh'}</span>
      </div>

      <p className="small muted">{advisor.context.consentNote}</p>
      {advisor.context.consentGranted && (
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <span className="small">Tiền rảnh: <strong>{fmtVnd(advisor.context.freeCashVnd, masked)}</strong></span>
          <span className="small">Tiêu được: <strong>{fmtVnd(advisor.context.safeToSpendVnd, masked)}</strong></span>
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

      <p className="meta muted">{advisor.disclaimer}</p>
    </section>
  );
}
