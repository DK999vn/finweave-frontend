import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NUMERIC_MISMATCH_TEMPLATE,
  collectToolNumbers,
  extractNumbers,
  verifyAnswerNumbers,
} from '../src/runtime/ai-numeric-guard.ts';

const ok = (text: string) => ({ text, verified: true, violations: [] as string[] });

test('FR-AI-09: tách số tiền kiểu Việt, kiểu rút gọn và phần trăm', () => {
  const nums = extractNumbers('Chi 2.412.000 ₫, còn 2,4 triệu, cà phê 45k, mua nhà 1 tỷ, xe 12 triệu 500 nghìn, tăng 12,5%.');
  assert.deepEqual(
    nums.map((n) => [n.kind, n.value]),
    [
      ['vnd', 2_412_000],
      ['vnd', 2_400_000],
      ['vnd', 45_000],
      ['vnd', 1_000_000_000],
      ['vnd', 12_500_000],
      ['percent', 12.5],
    ],
  );
  assert.deepEqual(collectToolNumbers([{ a: { value: '38000000' }, b: [7_500_000, 'Còn 1,2 triệu'] }]), [38_000_000, 7_500_000, 1_200_000]);
});

test('FR-AI-09: số khớp (kể cả làm tròn ≤ 5%) thì giữ nguyên câu trả lời', () => {
  const tools = [{ category: 'Ăn uống', totalVnd: 2_412_000, sharePct: 0.183 }];
  const res = verifyAnswerNumbers(ok('Tháng này bạn chi Ăn uống khoảng 2,4 triệu. Chiếm 18% tổng chi.'), tools);
  assert.equal(res.verified, true);
  assert.deepEqual(res.numericMismatches, []);
  assert.equal(res.text, 'Tháng này bạn chi Ăn uống khoảng 2,4 triệu. Chiếm 18% tổng chi.');
});

test('FR-AI-09: câu có số bịa bị thay bằng câu mẫu, câu còn lại giữ nguyên', () => {
  const tools = [{ totalVnd: 2_412_000 }];
  const res = verifyAnswerNumbers(ok('Bạn chi Ăn uống 2.412.000 ₫. Bạn còn dư 9 triệu để đầu tư.\nCứ thế nhé.'), tools);
  assert.equal(res.verified, false);
  assert(res.violations.includes('NUMERIC_MISMATCH'));
  assert.deepEqual(res.numericMismatches, ['9 triệu']);
  assert.equal(res.text, `Bạn chi Ăn uống 2.412.000 ₫. ${NUMERIC_MISMATCH_TEMPLATE}\nCứ thế nhé.`);
});

test('FR-AI-09: số người dùng tự nói không bị chặn; không có tool thì bỏ qua', () => {
  const tools = [{ balanceVnd: 60_000_000 }];
  const res = verifyAnswerNumbers(ok('Với ngân sách 4 triệu bạn nêu, số dư 60 triệu là đủ.'), tools, 'Mình có 4 triệu, mua tai nghe được không?');
  assert.equal(res.verified, true);
  const noTools = verifyAnswerNumbers(ok('Gửi tiết kiệm 100 triệu lãi 6% mỗi năm.'), []);
  assert.equal(noTools.verified, true);
});
