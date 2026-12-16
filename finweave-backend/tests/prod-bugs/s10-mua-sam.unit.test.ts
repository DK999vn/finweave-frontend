// S10 · Mua sắm (docs/planning/sua-loi-production/S10-mua-sam-du-lieu-mau.md). Test mức hàm, không cần CSDL.
import assert from 'node:assert/strict';
import test from 'node:test';
import { pickBestPaymentPerk } from '../../src/runtime/shopping-decision.ts';
import { searchTikiProducts } from '../../src/runtime/shopping-retail-search.ts';
import { buildShoppingClarification } from '../../src/runtime/shopping-advisor.ts';

// ---------- L-C8 (b): ưu đãi thanh toán bịa ----------
test('[S10][L-C8b] không nêu ưu đãi của thẻ người dùng không có', () => {
  // Người dùng mẫu chỉ có Techcombank và Ví MoMo. DEFAULT_PAYMENT_PERKS (shopping-decision.ts dòng 121–145)
  // luôn có "Thẻ tín dụng Cashback 5%" nên thẻ mua sắm nào trên 500k cũng ra "tiết kiệm tới 300.000 ₫".
  const r = pickBestPaymentPerk(2_900_000, 'Mua sắm');
  assert.doesNotMatch(r.providerName, /Thẻ tín dụng|Thẻ Du lịch/, `${r.providerName}: ${r.title}, tiết kiệm ${r.estimatedSavingVnd}`);
});

test('[S10][L-C8b gác] ưu đãi người dùng tự khai thì được dùng', () => {
  const r = pickBestPaymentPerk(2_900_000, 'Mua sắm', [
    { id: 'u1', providerName: 'Thẻ của tôi', title: 'Hoàn 2%', categoryScope: 'all', cashbackRate: 0.02, maxDiscountVnd: 0, minSpendVnd: 0 } as any,
  ]);
  assert.ok(r.estimatedSavingVnd >= 58_000);
});

// ---------- L-C8 (a): gợi ý lạc loại hàng ----------
const tikiItem = (id: number, name: string, price: number, reviews = 200, sold = 1500) => ({
  id,
  name,
  price,
  list_price: Math.round(price * 1.15),
  rating_average: 4.7,
  review_count: reviews,
  quantity_sold: { value: sold },
  url_path: `san-pham-${id}.html`,
  thumbnail_url: `https://salt.tikicdn.com/${id}.jpg`,
  inventory_status: 'available',
});

const TIKI_HEADPHONES = [
  // Hai món production đã gợi ý cho câu "tai nghe 2,9 triệu" (đo 15/12):
  tikiItem(1, 'Tai nghe kiểm âm phòng thu Audio-Technica ATH-M50x', 2_790_000, 900, 4000),
  tikiItem(2, 'Bộ Tai Nghe 4 Cổng Cho Phòng Thu Behringer HA400', 1_590_000, 300, 2000),
  // Tai nghe dùng hằng ngày:
  tikiItem(3, 'Tai nghe Bluetooth chụp tai Sony WH-CH720N chống ồn', 2_490_000),
  tikiItem(4, 'Tai nghe True Wireless Samsung Galaxy Buds FE', 1_990_000),
  tikiItem(5, 'Tai nghe Bluetooth JBL Tune 770NC chống ồn', 2_690_000),
  tikiItem(6, 'Tai nghe không dây Soundpeats Air4 Pro', 1_490_000),
];

test('[S10][L-C8a] hỏi "tai nghe 2,9 triệu" không ra tai nghe phòng thu hay bộ chia 4 cổng', async () => {
  const fetcher: typeof fetch = async () =>
    new Response(JSON.stringify({ data: TIKI_HEADPHONES }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const r = await searchTikiProducts('Mua tai nghe 2,9 triệu bây giờ có ổn không?', 2_900_000, { fetcher });
  assert.ok(r && r.products.length >= 2, 'không ra sản phẩm nào');
  const titles = r!.products.map((p) => p.title);
  const wrong = titles.filter((t) => /phòng thu|kiểm âm|4 cổng/i.test(t));
  assert.deepEqual(wrong, [], `gợi ý: ${titles.join(' | ')}`);
});

// ---------- #28: mốc ngân sách không hợp loại hàng ----------
test('[S10][#28] hỏi iPhone 17 Pro Max thì mốc ngân sách không bắt đầu từ "Dưới 2 triệu"', () => {
  const r = buildShoppingClarification('có nên mua iphone 17 pro max không');
  const budget = r.questions.find((q) => q.id === 'budget');
  if (!budget) return; // không hỏi ngân sách cũng được
  assert.ok(!budget.choices.includes('Dưới 2 triệu'), `mốc: ${budget.choices.join(' · ')} (shopping-advisor.ts dòng 75–79 cố định)`);
});

test('[S10][#28 thêm] mốc ngân sách theo loại hàng: laptop, xe máy', () => {
  const wrong: string[] = [];
  for (const q of ['có nên mua laptop gaming không', 'có nên mua xe máy Vision không']) {
    const b = buildShoppingClarification(q).questions.find((x) => x.id === 'budget');
    if (b?.choices.includes('Dưới 2 triệu')) wrong.push(`${q}: ${b.choices.join(' · ')}`);
  }
  assert.deepEqual(wrong, []);
});

test('[S10][#28 gác] câu đã có ngân sách thì không hỏi lại ngân sách', () => {
  const r = buildShoppingClarification('tìm tai nghe chống ồn dưới 3 triệu để đi làm');
  assert.equal(r.questions.some((q) => q.id === 'budget'), false);
});
