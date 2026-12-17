import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Heart,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Tag,
} from 'lucide-react';
import { fmtVnd } from '../domain/plan-aim-engine';
import {
  pickFeaturedProduct,
  simulatePurchaseDecision,
  tierDisplayLabel,
  type ShoppingProductOption,
} from '../domain/shopping-decision';
import type { Store } from '../domain/model';
import type { AiAgentResponse } from '../services/ai-agent';
import { GroundingSearchSuggestionsSection } from './AiWebCitationsCard';
import { Badge, Button } from './ui';
import './ai-cards.css';

export function AiShoppingDecisionCard({
  response,
  store,
  masked = false,
  onSaveWishlist,
  onOpenPlanAim,
  onPrepareCheckout,
}: {
  response: AiAgentResponse;
  store?: Store | null;
  masked?: boolean;
  onSaveWishlist?: (item: ShoppingProductOption, targetPriceVnd: number) => Promise<void> | void;
  onOpenPlanAim?: (item: ShoppingProductOption) => void;
  onPrepareCheckout?: (item: ShoppingProductOption) => void;
}) {
  const payload = response.shoppingDecision;
  const featured = payload?.products.length
    ? (payload.products.find((p) => p.id === payload.selectedProductId) ??
       pickFeaturedProduct(payload.products, payload.budgetCapVnd, { query: payload.query }))
    : undefined;
  const [selectedId, setSelectedId] = useState(
    payload?.selectedProductId || featured?.id || payload?.products[0]?.id || '',
  );
  const [months, setMonths] = useState(payload?.simulation.installmentMonths || 6);
  const [downPaymentPct, setDownPaymentPct] = useState(payload?.simulation.downPaymentPct || 30);
  const [savingId, setSavingId] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  if (!payload || !payload.products.length) return null;

  const products = payload.products.slice(0, 10); // FR-SHOP-03: tối đa 10 thẻ
  const featuredId = featured?.id ?? payload.selectedProductId;
  const selected = products.find((p) => p.id === selectedId) ?? products[0];
  const isInitialState =
    selected.id === payload.selectedProductId &&
    months === payload.simulation.installmentMonths &&
    downPaymentPct === payload.simulation.downPaymentPct;

  const sim =
    store && !isInitialState
      ? simulatePurchaseDecision(
          store,
          {
            title: selected.title,
            priceVnd: selected.priceVnd,
            category: selected.category,
            query: payload.query,
          },
          {
            clockIso: store.clock,
            installmentMonths: months,
            downPaymentPct,
            perks:
              selected.bestPerk.estimatedSavingVnd > 0
                ? [
                    {
                      id: `perk-${selected.id}`,
                      providerName: selected.bestPerk.providerName,
                      title: selected.bestPerk.title,
                      categoryScope: 'all',
                      cashbackRate: selected.bestPerk.estimatedSavingVnd / Math.max(1, selected.priceVnd),
                      maxDiscountVnd: selected.bestPerk.estimatedSavingVnd,
                      minSpendVnd: 0,
                    },
                  ]
                : undefined,
          },
        )
      : payload.simulation;

  const fmt = (n: number) => (masked ? '•••••• ₫' : fmtVnd(n));
  // Ghi chú phương án là chữ tự do có số tiền ("Sau mua còn … ₫"): che luôn khi ẩn số liệu.
  const maskText = (text: string) => (masked ? text.replace(/\d{1,3}(?:\.\d{3})+\s?₫/g, '•••••• ₫') : text);
  const maxMonths = selected.tier === 'tier3_major_asset' ? 60 : 24;
  const verdictTone =
    sim.verdictTone === 'positive' ? 'planned' : sim.verdictTone === 'warning' ? 'warning' : 'error';

  const handleSave = async () => {
    if (masked || savingId || !onSaveWishlist) return;
    const targetVnd = Math.min(selected.priceVnd, Math.round(selected.priceSignal.min90dVnd * 0.98));
    setSavingId(selected.id);
    try {
      await onSaveWishlist(selected, targetVnd);
      setSavedIds((prev) => ({ ...prev, [selected.id]: true }));
    } finally {
      setSavingId('');
    }
  };

  const compareProducts = products.slice(0, 4);

  return (
    <section className="ai-shopping-card" aria-label="Shopping Copilot & Ma trận quyết định mua">
      <div className="ai-shopping-header">
        <span className="row" style={{ gap: 6 }}>
          <ShoppingBag size={16} />
          <strong>Shopping Copilot · {tierDisplayLabel(payload.tier)}</strong>
        </span>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {payload.budgetCapVnd ? <Badge>Ngân sách lọc ≤ {fmt(payload.budgetCapVnd)}</Badge> : null}
          <Badge tone={verdictTone}>
            Affordability Score: {sim.affordabilityScore}/100 · {sim.verdictLabel}
          </Badge>
        </div>
      </div>

      <div className="ai-shopping-products" role="list" aria-label="Các lựa chọn sản phẩm">
        {products.map((item) => {
          const isSelected = item.id === selected.id;
          const isFeatured = item.id === featuredId;
          const hasImage = Boolean(item.imageUrl) && !failedImages[item.id];
          const signalTone =
            item.priceSignal.verdict === 'great_deal_buy_now'
              ? 'planned'
              : item.priceSignal.verdict === 'overpriced_wait'
                ? 'error'
                : 'warning';
          return (
            <div
              key={item.id}
              role="listitem"
              className={`ai-shopping-product ${isSelected ? 'selected' : ''}`}
            >
              <button
                type="button"
                disabled={masked}
                onClick={() => {
                  setSelectedId(item.id);
                  if (item.tier === 'tier3_major_asset' && months < 12) setMonths(48);
                  if (item.tier !== 'tier3_major_asset' && months > 24) setMonths(6);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  margin: 0,
                  textAlign: 'left',
                  font: 'inherit',
                  color: 'inherit',
                  cursor: masked ? 'not-allowed' : 'pointer',
                  display: 'grid',
                  gap: 6,
                }}
              >
                <div className="ai-shopping-thumb-wrap">
                  {hasImage ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="ai-shopping-thumb"
                      onError={() => setFailedImages((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : (
                    <ShoppingBag size={24} aria-hidden="true" />
                  )}
                  {item.discountRatePct && item.discountRatePct >= 5 ? (
                    <span className="ai-shopping-discount-pill">-{item.discountRatePct}%</span>
                  ) : null}
                </div>
                <div className="row between" style={{ gap: 6, alignItems: 'flex-start' }}>
                  <strong className="ai-shopping-title">{item.title}</strong>
                  {isSelected ? <CheckCircle2 size={15} /> : null}
                </div>
                <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {isFeatured ? <Badge tone="planned">Lựa chọn nổi bật</Badge> : null}
                  {item.brandName ? <Badge>{item.brandName}</Badge> : null}
                </div>
                <span className="meta muted">{item.merchantName}</span>
                <div className="ai-shopping-price-row">
                  <strong>{fmt(item.priceVnd)}</strong>
                  {item.originalPriceVnd && item.originalPriceVnd > item.priceVnd ? (
                    <span className="ai-shopping-orig-price">{fmt(item.originalPriceVnd)}</span>
                  ) : null}
                </div>
              </button>
              {item.ratingAverage || item.soldCount ? (
                <span className="small muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Star size={12} />
                  {item.ratingAverage ? `${item.ratingAverage.toFixed(1)}★ (${item.reviewCount ?? 0})` : 'Chưa có đánh giá'}
                  {item.soldCount ? ` · Đã bán ${item.soldCount}` : ''}
                </span>
              ) : null}
              <Badge tone={signalTone}>{item.priceSignal.label}</Badge>
              {item.pros.length > 0 ? (
                <span className="small muted">+ {item.pros.slice(0, 2).join(' · ')}</span>
              ) : null}
              {item.cons[0] ? <span className="small muted">- {item.cons[0]}</span> : null}
              <span className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Tag size={12} /> {item.bestPerk.providerName}: -{fmt(item.bestPerk.estimatedSavingVnd)}
              </span>
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="meta"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                Xem nguồn <ExternalLink size={12} />
              </a>
            </div>
          );
        })}
      </div>

      {compareProducts.length >= 2 && (
        <div className="ai-shopping-compare-wrap" role="region" aria-label="Bảng so sánh chỉ số sản phẩm">
          <table className="ai-shopping-compare-table">
            <thead>
              <tr>
                <th>Chỉ số so sánh</th>
                {compareProducts.map((p) => (
                  <th key={p.id} className={p.id === selected.id ? 'ai-shopping-compare-col-selected' : undefined}>
                    {p.title.slice(0, 42)}
                    {p.title.length > 42 ? '…' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Giá tham khảo</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className={p.id === selected.id ? 'ai-shopping-compare-col-selected' : undefined}>
                    <strong>{fmt(p.priceVnd)}</strong>
                    {p.discountRatePct && p.discountRatePct >= 5 ? ` (-${p.discountRatePct}%)` : ''}
                  </td>
                ))}
              </tr>
              <tr>
                <td>Sau ưu đãi ({selected.bestPerk.providerName ? 'tối ưu' : 'mặc định'})</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className={p.id === selected.id ? 'ai-shopping-compare-col-selected' : undefined}>
                    {fmt(p.bestPerk.netPriceVnd)} ({p.bestPerk.providerName})
                  </td>
                ))}
              </tr>
              <tr>
                <td>Đánh giá / Lượt bán</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className={p.id === selected.id ? 'ai-shopping-compare-col-selected' : undefined}>
                    {p.ratingAverage ? `${p.ratingAverage.toFixed(1)}★ (${p.reviewCount ?? 0})` : 'Chưa có'}
                    {p.soldCount ? ` · ${p.soldCount} đã bán` : ''}
                  </td>
                ))}
              </tr>
              <tr>
                <td>Ngân sách / Nơi bán</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className={p.id === selected.id ? 'ai-shopping-compare-col-selected' : undefined}>
                    {payload.budgetCapVnd
                      ? p.priceVnd <= payload.budgetCapVnd
                        ? 'Trong ngân sách'
                        : `Vượt ${fmt(p.priceVnd - payload.budgetCapVnd)}`
                      : p.merchantName}
                  </td>
                ))}
              </tr>
              <tr>
                <td>Liên kết</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className={p.id === selected.id ? 'ai-shopping-compare-col-selected' : undefined}>
                    <a href={p.sourceUrl} target="_blank" rel="noreferrer">
                      Mở trang bán
                    </a>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="ai-shopping-score-box">
        <div>
          <div className="small muted">Tác động Tiêu được (đến ngày nhận tiền)</div>
          <strong>
            {fmt(sim.safeToSpendBeforeVnd)} → {fmt(sim.safeToSpendAfterVnd)}
          </strong>
        </div>
        <div className="small">
          Trễ mục tiêu: <strong>{sim.goalDelayDays} ngày</strong> · Ưu đãi tốt nhất:{' '}
          <strong>{sim.bestPerk.providerName}</strong> (còn <strong>{fmt(sim.netPriceVnd)}</strong>)
        </div>
      </div>

      <div className="ai-shopping-sliders">
        <label className="ai-shopping-slider-item">
          <span className="row" style={{ gap: 6 }}>
            <SlidersHorizontal size={14} /> Số tháng trả góp: <strong>{months} tháng</strong>
          </span>
          <input
            type="range"
            min={3}
            max={maxMonths}
            step={3}
            aria-label="Số tháng trả góp"
            value={Math.min(maxMonths, months)}
            disabled={masked}
            onChange={(e) => setMonths(Number(e.target.value))}
          />
        </label>
        {selected.tier === 'tier3_major_asset' && (
          <label className="ai-shopping-slider-item">
            <span>
              Tỷ lệ trả trước: <strong>{downPaymentPct}%</strong>
            </span>
            <input
              type="range"
              min={20}
              max={60}
              step={5}
              aria-label="Tỷ lệ trả trước"
              value={downPaymentPct}
              disabled={masked}
              onChange={(e) => setDownPaymentPct(Number(e.target.value))}
            />
          </label>
        )}
      </div>

      {sim.tco && (
        <div className="ai-shopping-tco">
          <strong>TCO & DTI Tài sản lớn</strong>
          <span className="small">
            Giá lăn bánh ước tính: <strong>{fmt(sim.tco.rollingPriceVnd)}</strong> · Chi phí nuôi/tháng:{' '}
            <strong>{fmt(sim.tco.estimatedMonthlyTcoVnd)}</strong> · Góp ngân hàng:{' '}
            <strong>{fmt(sim.tco.monthlyLoanPaymentVnd)}/tháng</strong>
          </span>
          <span className="small">
            DTI dự kiến: <strong>{String(sim.tco.projectedDtiPct).replace('.', ',')}%</strong> (
            {sim.tco.dtiSafe ? 'Ngưỡng an toàn ≤ 40%' : 'Cảnh báo vượt 40% thu nhập'})
          </span>
        </div>
      )}

      <div className="ai-shopping-matrix" aria-label="Ma trận 3 phương án thanh toán">
        {sim.options.map((opt) => (
          <div key={opt.id} className={`ai-shopping-option ${opt.recommended ? 'recommended' : ''}`}>
            <div className="row between" style={{ gap: 6 }}>
              <strong>{opt.label}</strong>
              {opt.recommended ? <Badge tone="planned">Khuyên dùng</Badge> : null}
            </div>
            <span className="small">Trả trước: {fmt(opt.upfrontVnd)}</span>
            <span className="small">
              Mỗi tháng: <strong>{fmt(opt.monthlyPaymentVnd)}</strong> ({opt.months} tháng)
            </span>
            <span className="small">
              {opt.conversionFeeVnd > 0
                ? `Tổng chi: ${fmt(opt.totalCostVnd)} · Phí chuyển đổi ${fmt(opt.conversionFeeVnd)} (lãi thực ~${String(opt.effectiveAprPct).replace('.', ',')}%/năm)`
                : `Tổng chi: ${fmt(opt.totalCostVnd)} · APR thực: ${String(opt.effectiveAprPct).replace('.', ',')}%`}
            </span>
            <span className="small">Trễ mục tiêu: {opt.goalDelayDays} ngày</span>
            <span className="meta muted">{maskText(opt.note)}</span>
          </div>
        ))}
      </div>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Button
          variant="primary"
          disabled={masked || savingId === selected.id}
          onClick={() => void handleSave()}
        >
          <Heart size={14} />{' '}
          {savedIds[selected.id]
            ? 'Đã lưu Wishlist'
            : savingId === selected.id
              ? 'Đang lưu...'
              : 'Lưu Wishlist & Canh giá'}
        </Button>
        {onOpenPlanAim && (
          <Button disabled={masked} onClick={() => onOpenPlanAim(selected)}>
            Đưa vào Plan & Aim <ArrowRight size={14} />
          </Button>
        )}
        {onPrepareCheckout && (
          <Button disabled={masked} onClick={() => onPrepareCheckout(selected)}>
            Tạo lệnh thanh toán VietQR
          </Button>
        )}
      </div>

      <GroundingSearchSuggestionsSection response={response} />

      <p className="meta muted" style={{ margin: 0 }}>
        {sim.disclaimer}
      </p>
    </section>
  );
}
