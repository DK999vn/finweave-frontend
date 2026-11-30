import test from 'node:test';
import assert from 'node:assert/strict';
import {
  add,
  allocate,
  err,
  fixedClock,
  flatMapResult,
  formatMasked,
  formatVnDate,
  formatVnd,
  fromInstantInVietnam,
  isErr,
  isOk,
  mapResult,
  money,
  multiplyPercent,
  ok,
  parseAccountId,
  parseBusinessDate,
  parseBusinessMonth,
  parseDateRange,
  parseRefCode,
  parseWorkspaceId,
  PROBLEM_CONTENT_TYPE,
  seededRandom,
  sequenceIdGen,
  subtract,
  todayInVietnam,
  toJson,
  toProblemDetails,
  unwrapOr,
} from '../src/platform/index.ts';
import { ApiError } from '../src/runtime/errors.ts';

test('P2-09: Result combinators behave purely and predictably', () => {
  const r1 = mapResult(ok(10), x => x * 2);
  assert.equal(isOk(r1) && r1.value, 20);
  const r2 = flatMapResult(err<'E1'>('E1'), () => ok(99));
  assert.equal(isErr(r2) && r2.error, 'E1');
  assert.equal(unwrapOr(r2, 42), 42);
});

test('P2-09: Money arithmetic, currency guard, half-up percent, and largest-remainder allocation', () => {
  const a = money(100_000n, 'VND');
  const b = money('25000', 'VND');
  const usd = money(1000n, 'USD');
  assert.ok(a.ok && b.ok && usd.ok);

  const sumRes = add(a.value, b.value);
  assert.ok(sumRes.ok && sumRes.value.amount === 125_000n);

  const diffRes = subtract(a.value, b.value);
  assert.ok(diffRes.ok && diffRes.value.amount === 75_000n);

  const mismatch = add(a.value, usd.value);
  assert.ok(!mismatch.ok && mismatch.error === 'CURRENCY_MISMATCH');

  assert.equal(money('12.34', 'VND').ok, false);
  assert.equal(money('not-a-number', 'VND').ok, false);

  // 12.5% = 125_000 ppm on 5 VND -> 0.625 -> rounds half-up to 1 VND; tie 500_000 ppm on 3 VND -> 1.5 -> 2 VND
  const tie = money(3n, 'VND');
  assert.ok(tie.ok);
  const tieHalf = multiplyPercent(tie.value, 500_000);
  assert.ok(tieHalf.ok && tieHalf.value.amount === 2n);

  // Largest remainder exact sum invariant across arbitrary totals and weight vectors
  const weightCases = [
    [1n, 1n, 1n],
    [10n, 20n, 70n],
    [3n, 7n, 11n, 13n],
    [0n, 5n, 5n],
  ];
  for (let amount = 0n; amount <= 25n; amount++) {
    for (const weights of weightCases) {
      const m = money(amount, 'VND');
      assert.ok(m.ok);
      const alloc = allocate(m.value, weights);
      assert.ok(alloc.ok);
      const total = alloc.value.reduce((acc, part) => acc + part.amount, 0n);
      assert.equal(total, amount, `Sum invariant failed for amount=${amount}`);
    }
  }
  assert.equal(allocate(a.value, []).ok, false);
  assert.equal(allocate(a.value, [0n, 0n]).ok, false);

  assert.deepEqual(toJson(a.value), { amount: '100000', currency: 'VND' });
  assert.match(formatVnd(a.value), /^100[.,]000 ₫$/);
  assert.equal(formatMasked(), '•••••• ₫');
});

test('P2-09: Branded IDs, RefCode, and Vietnam BusinessDate', () => {
  assert.equal(parseWorkspaceId('ws-01').ok, true);
  assert.equal(parseWorkspaceId('bad workspace!').ok, false);
  assert.equal(parseAccountId('').ok, false);

  assert.equal(parseRefCode('gd-7k3m9q2a').ok, true);
  assert.equal(parseRefCode('GD-7K3M9Q2I').ok, false); // I is excluded in Crockford base32
  assert.equal(parseRefCode('GD-7K3M9Q2O').ok, false); // O is excluded in Crockford base32

  // 2026-11-29T16:59:59Z is 23:59:59 +07:00 on 2026-11-29
  const beforeMidnight = fromInstantInVietnam(Date.parse('2026-11-29T16:59:59.000Z'));
  // 2026-11-29T17:00:00Z is 00:00:00 +07:00 on 2026-11-30
  const afterMidnight = fromInstantInVietnam(Date.parse('2026-11-29T17:00:00.000Z'));
  assert.ok(beforeMidnight.ok && beforeMidnight.value === '2026-11-29');
  assert.ok(afterMidnight.ok && afterMidnight.value === '2026-11-30');
  assert.equal(formatVnDate(afterMidnight.value), '30/11/2026');

  assert.equal(parseBusinessDate('2024-02-29').ok, true);
  assert.equal(parseBusinessDate('2025-02-29').ok, false);
  assert.equal(parseBusinessMonth('2026-11').ok, true);
  assert.equal(parseBusinessMonth('2026-13').ok, false);
  assert.equal(parseDateRange('2026-11-01', '2026-12-01').ok, true);
  assert.equal(parseDateRange('2026-12-01', '2026-12-01').ok, false);
});

test('P2-09: Injected Clock, IdGen, and SeededRandom produce deterministic results', () => {
  const run = () => {
    const clock = fixedClock(Date.parse('2026-11-29T17:00:00.000Z'));
    const ids = sequenceIdGen('tx');
    const rng = seededRandom(20261129);
    const d1 = todayInVietnam(clock);
    clock.advance(86_400_000);
    const d2 = todayInVietnam(clock);
    return {
      d1,
      d2,
      ids: [ids.nextId(), ids.nextId('eg')],
      nums: [rng.nextInt(10, 100), rng.nextInt(10, 100), rng.nextFloat()],
    };
  };

  assert.deepEqual(run(), run());
});

test('P2-09: RFC 9457 Problem Details preserves outcome, retryable, and redacts unexpected internals', () => {
  assert.equal(PROBLEM_CONTENT_TYPE, 'application/problem+json');

  const conflict = toProblemDetails(new ApiError('VERSION_CONFLICT', 409, 'not_committed', null), {
    requestId: 'req-123',
    instance: '/v2/operations/createTransaction',
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.code, 'VERSION_CONFLICT');
  assert.equal(conflict.outcome, 'not_committed');
  assert.equal(conflict.retryable, false);
  assert.equal(conflict.requestId, 'req-123');

  const throttled = toProblemDetails(new ApiError('RATE_LIMITED', 429, 'not_committed'), { retryAfterSeconds: 30 });
  assert.equal(throttled.retryable, true);
  assert.equal(throttled.retryAfterSeconds, 30);

  const unexpectedInTx = toProblemDetails(new Error('pg password leaked in stack'), {
    inMoneyTransaction: true,
    requestId: 'req-999',
  });
  assert.equal(unexpectedInTx.status, 500);
  assert.equal(unexpectedInTx.outcome, 'unknown');
  assert.equal(unexpectedInTx.retryable, true);
  assert.doesNotMatch(unexpectedInTx.detail, /pg password/i);
});
