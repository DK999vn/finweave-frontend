// Bước 4 (17/12/2026): bật "Ẩn thông tin tài chính" vẫn thấy số tiền trong thẻ mua sắm
// (dòng ghi chú của từng phương án: "Sau mua còn 94.334.750 ₫", "Phí chuyển đổi 3.5% = 5.644 ₫", "Tích lũy 161.250 ₫/tháng").
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fixture } from '../src/domain/fixtures';
import { askAiAgent } from '../src/services/ai-agent';
import { AiShoppingDecisionCard } from '../src/components/AiShoppingDecisionCard';

const MONEY = /\d{1,3}(?:\.\d{3})+\s?₫/g;

describe('[B4] thẻ mua sắm theo chế độ ẩn số liệu', () => {
  it('bật ẩn số liệu thì không còn số tiền nào trong thẻ, tắt thì vẫn hiện', async () => {
    const store = fixture('F-MOMO-DEMO');
    const res = await askAiAgent({
      mode: 'synthetic_mock', workspaceId: null, actorId: 'u1', store,
      question: 'Mua tai nghe chống ồn Sony tầm 4 triệu có nên không', clockIso: store.clock,
    });
    expect(res.mode).toBe('shopping_decision');
    const render = (masked: boolean) => renderToStaticMarkup(createElement(AiShoppingDecisionCard, { response: res, store, masked }));
    expect(render(false).match(MONEY)?.length ?? 0).toBeGreaterThan(0);
    const h = render(true);
    expect(h.match(MONEY) ?? []).toEqual([]);
  });
});
