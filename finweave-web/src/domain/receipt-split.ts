import { foldText } from './tag-rules';

export interface ParsedReceiptLineItem {
  lineNo: number;
  skuCode: string;
  itemName: string;
  category: string;
  needTier: 'needs' | 'wants' | 'unexpected';
  quantity: number;
  unitPriceVnd: number;
  lineTotalVnd: number;
}

const RETAIL_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Lavie\s*\+\s*Ki(?:6rn|em|ềm)\s+N(?:ddc|udc|ước)\s+kho[aåáảãạăắằẳẵặâấầẩẫậ]ng\s+chai\s+5L/giu, 'Lavie+Kiềm Nước khoáng chai 5L'],
  [/Vietcoco\s+N(?:udc|ddc|ước)\s+d(?:ita|ừa|ua)\s+t(?:utai|ươi|uoi)\s+h[oöộơờởỡợ]p\s+330ml/giu, 'Vietcoco Nước dừa tươi hộp 330ml'],
  [/FJM\s+Tr[aåàá]\s+th[aåá]i/giu, 'FJM Trà thái'],
  [/COOL\s+AIR\s+KCS\s+b(?:oc|ạc|ac)\s+h(?:d|à|a)\s+khuynh\s+di(?:ep|ệp)/giu, 'COOL AIR KCS bạc hà khuynh diệp'],
  [/FJM\s+Tr[aåàá]\s+b(?:i|í)\s+dao\s+su(?:ang|ơng)\s+s[aåá]o\s+h(?:qt|ạt|at)\s+chia/giu, 'FJM Trà bí đao sương sáo hạt chia'],
  [/(?<![\p{L}\d])(?:B[aáå]nh\s+)?quy\s+nh[aåâ]n\s+socola(?![\p{L}\d])/giu, 'Bánh quy nhân socola'],
];

function cleanRetailItemName(raw: string): string {
  let cleaned = raw
    .replace(/_/g, ' ')
    .replace(/\b\d+(?:\.\d{2})?\s*(?:CHA|HOP|CH|H|G|KG|CAI|GOI)\b.*$/i, '')
    .replace(/\b\d{1,3}(?:[.,]\d{3})+\b.*$/, '')
    .replace(/\bT\s*\d+\b/gi, '')
    .replace(/\s+\d{3,6}$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [pattern, replacement] of RETAIL_REPLACEMENTS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  return cleaned.replace(/\s+\d{3,6}$/, '').replace(/\s+/g, ' ').trim();
}

export function classifyReceiptLineItem(itemName: string): {
  category: string;
  needTier: 'needs' | 'wants' | 'unexpected';
} {
  const f = foldText(itemName);
  if (
    /\b(?:nuoc rua chen|sunlight|giay ve sinh|khan giay|bot giat|nuoc giat|omo|comfort|xa phong|hop nhua|ban chai|tui rac|choi|moc ao|bong lau)\b/.test(
      f,
    )
  ) {
    return { category: 'Mua sắm', needTier: 'needs' };
  }
  if (/\b(?:thuoc|khau trang|dau goi|sua tam|kem danh rang|vitamin|bong bang|sat khuan|nuoc suc mieng)\b/.test(f)) {
    return { category: 'Sức khỏe', needTier: 'needs' };
  }
  if (
    /\b(?:tra\s*thai|tra\s*bi\s*dao|tra\s*sua|banh\s*quy|socola|keo|cool\s*air|snack|ca\s*phe|coffee|nuoc\s*ngot|sting|coca|pepsi|bia|kem)\b/.test(
      f,
    )
  ) {
    return { category: 'Ăn uống', needTier: 'wants' };
  }
  return { category: 'Ăn uống', needTier: 'needs' };
}

const META_LINE_RE =
  /^(?:ngay|gio|tong\s*cong|tong\s*thanh\s*toan|tong\s*tien|tien\s*khach|tien\s*thoi|thanh\s*toan|phuong\s*thuc|so\s*gd|so\s*hd|ky\s*hieu|thu\s*ngan|sieu\s*thi|cua\s*hang|dia\s*chi|hotline|mst|ma\s*sku|ten\s*hang)\b/;

function parseMoneyToken(raw: string): number {
  const m = raw.match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,9})/);
  return m ? Number(m[1].replace(/[.,]/g, '')) : 0;
}

export function parseReceiptLineItems(rawText: string, totalAmountVnd = 0): ParsedReceiptLineItem[] {
  const lines = String(rawText ?? '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const fullFold = foldText(lines.join('\n'));
  const hasCue =
    /\b(?:sieu\s*t(?:hi|ill|h1)|fuji\s*mart|winmart|coopmart|aeon|bach\s*hoa\s*xanh|circle\s*k|gs25|phieu\s*tinh\s*tien|hoa\s*don|tong\s*cong)\b/.test(
      fullFold,
    );

  const out: Array<ParsedReceiptLineItem & { hasExplicitPrice: boolean }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('|')) {
      const cols = line
        .replace(/^[-*•]\s*/, '')
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cols.length >= 2 && !/^(?:ma\s*sku|sku|ten\s*hang|ten\s*mon|stt)\b/i.test(foldText(cols[0]))) {
        const hasSku = /^\d{4,8}$/.test(cols[0]);
        const skuCode = hasSku ? cols[0] : `GEM-${out.length + 1}`;
        const itemName = cleanRetailItemName(hasSku ? cols[1] ?? '' : cols[0]);
        if (itemName.length >= 2 && !META_LINE_RE.test(foldText(itemName))) {
          const monies: number[] = [];
          const qtys: number[] = [];
          for (const col of cols.slice(hasSku ? 2 : 1)) {
            const money = parseMoneyToken(col);
            if (money >= 500) {
              monies.push(money);
            } else {
              const qm = col.replace(/^(?:sl|so\s*luong)\s*[:=]?\s*/i, '').match(/^(\d+(?:[.,]\d+)?)\b/);
              if (qm) {
                const q = Number(qm[1].replace(',', '.'));
                if (q > 0 && q <= 999) qtys.push(q);
              }
            }
          }
          const quantity = qtys[0] ?? 1;
          const lineTotalVnd = monies.length >= 1 ? monies[monies.length - 1] : 0;
          const unitPriceVnd = monies.length >= 2 ? monies[0] : Math.round(lineTotalVnd / Math.max(1, quantity));
          const cls = classifyReceiptLineItem(itemName);
          out.push({
            lineNo: out.length + 1,
            skuCode,
            itemName: itemName.slice(0, 140),
            category: cls.category,
            needTier: cls.needTier,
            quantity,
            unitPriceVnd,
            lineTotalVnd,
            hasExplicitPrice: lineTotalVnd >= 500,
          });
          continue;
        }
      }
    }

    const skuM = line.match(/^(\d{5,7})\s+(.+)$/);
    const bulletM = !skuM ? line.match(/^(?:[-*•]|(?:\d{1,2}[.)]))\s+(?:(\d{5,7})\s+)?(.+)$/) : null;
    if (!skuM && !bulletM) continue;
    if (!skuM && !hasCue) continue;

    const skuCode = skuM ? skuM[1] : bulletM?.[1] ?? `ITEM-${out.length + 1}`;
    const rest = skuM ? skuM[2] : bulletM?.[2] ?? '';
    const itemName = cleanRetailItemName(rest);
    if (itemName.length < 2 || META_LINE_RE.test(foldText(itemName))) continue;

    const cls = classifyReceiptLineItem(itemName);
    let quantity = 1;
    let unitPriceVnd = 0;
    let lineTotalVnd = 0;
    let hasExplicitPrice = false;

    const sameLinePrices = [...rest.matchAll(/\b(\d{1,3}(?:[.,]\d{3})+)\b/g)]
      .map((pm) => Number(pm[1].replace(/[.,]/g, '')))
      .filter((v) => Number.isFinite(v) && v >= 500);
    const qtyInline = rest.match(/\b(\d+(?:[.,]\d+)?)\s*(?:[xX*]|\s+(?:CHA|HOP|CH|H|G|KG|CAI|GOI)\b)/i);
    if (qtyInline) {
      const q = Number(qtyInline[1].replace(',', '.'));
      if (Number.isFinite(q) && q > 0 && q <= 999) quantity = q;
    }

    if (sameLinePrices.length >= 2) {
      unitPriceVnd = sameLinePrices[0];
      lineTotalVnd = sameLinePrices[sameLinePrices.length - 1];
      hasExplicitPrice = true;
    } else if (sameLinePrices.length === 1) {
      lineTotalVnd = sameLinePrices[0];
      unitPriceVnd = Math.round(lineTotalVnd / Math.max(1, quantity));
      hasExplicitPrice = true;
    } else {
      const nextLine = lines[i + 1] ?? '';
      if (nextLine && !/^\d{5,7}\s+/.test(nextLine) && !/t[68do0]ng/i.test(foldText(nextLine))) {
        const nextDetail = nextLine.match(
          /^\s*(?:(\d+(?:[.,]\d+)?)\s*[xX*]?\s+)?(\d{1,3}(?:[.,]\d{3})+)(?:\s+(\d{1,3}(?:[.,]\d{3})+))?\s*$/,
        );
        if (nextDetail) {
          if (nextDetail[1]) {
            const q = Number(nextDetail[1].replace(',', '.'));
            if (Number.isFinite(q) && q > 0 && q <= 999) quantity = q;
          }
          const p1 = Number(nextDetail[2].replace(/[.,]/g, ''));
          const p2 = nextDetail[3] ? Number(nextDetail[3].replace(/[.,]/g, '')) : 0;
          if (p2 >= 500) {
            unitPriceVnd = p1;
            lineTotalVnd = p2;
            hasExplicitPrice = true;
          } else if (p1 >= 500) {
            unitPriceVnd = p1;
            lineTotalVnd = Math.round(p1 * quantity);
            hasExplicitPrice = true;
          }
        }
      }
    }

    out.push({
      lineNo: out.length + 1,
      skuCode,
      itemName: itemName.slice(0, 140),
      category: cls.category,
      needTier: cls.needTier,
      quantity,
      unitPriceVnd,
      lineTotalVnd,
      hasExplicitPrice,
    });
  }

  if (!out.length) return [];
  const missing = out.filter((x) => !x.hasExplicitPrice);
  if (missing.length > 0 && totalAmountVnd > 0) {
    const explicit = out.reduce((s, x) => s + (x.hasExplicitPrice ? x.lineTotalVnd : 0), 0);
    const rem = Math.max(0, Math.round(totalAmountVnd - explicit));
    const each = Math.floor(rem / missing.length);
    missing.forEach((item, idx) => {
      const share = idx === missing.length - 1 ? rem - each * (missing.length - 1) : each;
      item.lineTotalVnd = share;
      item.unitPriceVnd = Math.round(share / Math.max(1, item.quantity));
    });
  } else if (totalAmountVnd > 0 && out.length > 0) {
    const diff = Math.round(totalAmountVnd) - out.reduce((s, x) => s + x.lineTotalVnd, 0);
    if (diff !== 0 && Math.abs(diff) <= 5000) {
      const last = out[out.length - 1];
      if (last.lineTotalVnd + diff > 0) last.lineTotalVnd += diff;
    }
  }

  return out.map(({ hasExplicitPrice: _hp, ...rest }) => rest);
}

export function buildSplitTransactionsFromLineItems(params: {
  items: readonly ParsedReceiptLineItem[];
  merchantLabel: string;
  date: string;
  reference?: string;
}): Array<{
  lineNo: number;
  amount: string;
  category: string;
  description: string;
  reference: string;
  date: string;
}> {
  const merchant = params.merchantLabel.trim() || 'Hóa đơn bán lẻ';
  return params.items
    .filter((it) => it.lineTotalVnd > 0)
    .map((it) => ({
      lineNo: it.lineNo,
      amount: String(Math.round(it.lineTotalVnd)),
      category: it.category || 'Ăn uống',
      description: `${merchant} · ${it.itemName}`.slice(0, 240),
      reference: params.reference ? `${params.reference}-${it.lineNo}`.slice(0, 80) : '',
      date: params.date,
    }));
}

export async function saveSplitLineItems(params: {
  items: readonly ParsedReceiptLineItem[];
  merchantLabel: string;
  customTag?: string;
  accountId: string;
  date: string;
  reference?: string;
  initialVersion: number;
  formatDescription: (desc: string, tag?: string) => string;
  perform: (cmd: any) => Promise<any>;
}): Promise<Array<{ index: number; eventId: string }>> {
  const txs = buildSplitTransactionsFromLineItems({
    items: params.items,
    merchantLabel: params.merchantLabel,
    date: params.date,
    reference: params.reference,
  });
  let version = params.initialVersion;
  const saved: Array<{ index: number; eventId: string }> = [];
  for (let idx = 0; idx < txs.length; idx++) {
    const item = txs[idx];
    const nextStore = await params.perform({
      kind: 'event',
      data: {
        kind: 'expense',
        account: params.accountId,
        amount: item.amount,
        date: item.date,
        description: params.formatDescription(item.description, params.customTag),
        category: item.category,
        posting: 'posted',
        reference: item.reference,
      },
      version,
      key: crypto.randomUUID(),
    });
    version = nextStore?.version ?? version + 1;
    saved.push({ index: idx, eventId: nextStore?.events?.at(-1)?.id || `SPLIT-${idx}` });
  }
  return saved;
}
