import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AiToolCallCard } from '../src/components/AiActionCards';
import { defaultGovernanceState } from '../src/domain/data-governance';
import { fixture } from '../src/domain/fixtures';
import { buildWorkbookFromLedger } from '../src/domain/plan-aim-engine';
import { buildCuratedShoppingCatalog } from '../src/domain/shopping-decision';
import { parseReceiptLineItemsFromRawText } from '../src/services/ai-agent';
import { savePlanAimWorkbook } from '../src/services/plan-aim';
import { API_REVISION } from '../src/services/real-transport';

describe('Sprint M6 Hardening: Dynamic Shopping, OCR Line Items, Governance Consents & Plan-Aim Headers', () => {
  it('buildCuratedShoppingCatalog adapts to the query category and never defaults non-headphone queries to Sony WH-1000XM5', () => {
    const phone = buildCuratedShoppingCatalog('Tư vấn mua điện thoại iPhone 16 Pro');
    expect(phone.some((p) => /iphone|samsung|xiaomi/i.test(p.title))).toBe(true);
    expect(phone.some((p) => /sony wh-1000xm5/i.test(p.title))).toBe(false);

    const appliance = buildCuratedShoppingCatalog('Mua tủ lạnh Inverter tiết kiệm điện');
    expect(appliance.some((p) => /tủ lạnh/i.test(p.title))).toBe(true);
    expect(appliance.some((p) => /sony wh-1000xm5/i.test(p.title))).toBe(false);

    const furniture = buildCuratedShoppingCatalog('Tìm ghế công thái học cho phòng làm việc');
    expect(furniture.length).toBe(3);
    expect(furniture.some((p) => /sony wh-1000xm5/i.test(p.title))).toBe(false);

    const headphone = buildCuratedShoppingCatalog('Mua tai nghe chống ồn Bluetooth Sony');
    expect(headphone.some((p) => /sony|bose|jbl|soundcore/i.test(p.title))).toBe(true);
  });

  it('parseReceiptLineItemsFromRawText splits SKU lines cleanly and AiToolCallCard renders itemized OCR table', () => {
    const rawText = [
      'SIÊU THỊ FUJIMART',
      '010234 Nước khoáng Lavie 500ml 22.000',
      '010998 Trà thái xanh chai 18.000',
    ].join('\n');
    const items = parseReceiptLineItemsFromRawText(rawText, 40_000);
    expect(items).toHaveLength(2);
    expect(items[0].itemName).toContain('Nước khoáng Lavie');
    expect(items[0].needTier).toBe('needs');
    expect(items[0].lineTotalVnd).toBe(22_000);
    expect(items[1].needTier).toBe('wants');
    expect(items[1].lineTotalVnd).toBe(18_000);

    const html = renderToStaticMarkup(
      createElement(AiToolCallCard, {
        proposal: {
          id: 'tc-ocr-m6',
          name: 'add_transaction',
          title: 'Thêm hóa đơn FujiMart',
          summary: '2 món hàng đã tách SKU',
          requiresConfirmation: true,
          impactPreview: [{ label: 'Tổng cộng', value: '40.000 ₫' }],
          args: { amountVnd: 40_000, lineItems: items },
        },
        onConfirm: () => {},
      }),
    );
    expect(html).toContain('Món hàng OCR');
    expect(html).toContain('Nước khoáng Lavie');
    expect(html).toContain('Trà thái xanh');
    expect(html).toContain('Thiết yếu');
  });

  it('defaultGovernanceState includes source_* consent scopes mapped to sourceConnections', () => {
    const gov = defaultGovernanceState();
    expect(gov.consents).toContain('source_sms');
    expect(gov.consents).toContain('source_email');
    expect(gov.consents).toContain('source_ocr');
    expect(gov.consents).toContain('source_webhook');
    expect(gov.sourceConnections.every((s) => Boolean(s.consentPurpose))).toBe(true);
  });

  it('plan-aim.ts sends API_REVISION (not hardcoded 2.0.0) and X-FW-Workspace header in backend mode', async () => {
    const store = fixture();
    const wb = buildWorkbookFromLedger(store, store.clock, null);
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          workbook: wb,
          evaluated: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const origFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    try {
      await savePlanAimWorkbook({
        mode: 'backend',
        workspaceId: 'ws-test-m6',
        workbook: wb,
      });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [, init] = fetchSpy.mock.calls[0];
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers['X-FW-Contract-Revision']).toBe(API_REVISION);
      expect(headers['X-FW-Contract-Revision']).not.toBe('2.0.0');
      expect(headers['X-FW-Workspace']).toBe('ws-test-m6');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
