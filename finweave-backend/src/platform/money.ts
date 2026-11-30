import { err, ok, type Result } from './result.ts';

export const SUPPORTED_CURRENCIES = ['VND', 'USD'] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const CURRENCY_MINOR_UNITS: Readonly<Record<CurrencyCode, number>> = {
  VND: 0,
  USD: 2,
};

export interface Money {
  readonly amount: bigint;
  readonly currency: CurrencyCode;
}

export type MoneyError =
  | 'INVALID_MONEY_AMOUNT'
  | 'UNSUPPORTED_CURRENCY'
  | 'CURRENCY_MISMATCH'
  | 'INVALID_ALLOCATION_WEIGHTS'
  | 'INVALID_PERCENT';

export const PPM_SCALE = 1_000_000n;
const MAX_ABS_MINOR = 999_999_999_999_999_999n;
const INTEGER_STRING = /^-?(?:0|[1-9]\d{0,17})$/;

export function isCurrencyCode(value: string): value is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

export function money(
  amount: bigint | string,
  currency: CurrencyCode = 'VND',
): Result<Money, 'INVALID_MONEY_AMOUNT' | 'UNSUPPORTED_CURRENCY'> {
  if (!isCurrencyCode(currency)) {
    return err('UNSUPPORTED_CURRENCY');
  }
  let parsed: bigint;
  if (typeof amount === 'bigint') {
    parsed = amount;
  } else if (typeof amount === 'string') {
    const trimmed = amount.trim();
    if (!INTEGER_STRING.test(trimmed)) {
      return err('INVALID_MONEY_AMOUNT');
    }
    parsed = BigInt(trimmed);
  } else {
    return err('INVALID_MONEY_AMOUNT');
  }

  if (parsed < -MAX_ABS_MINOR || parsed > MAX_ABS_MINOR) {
    return err('INVALID_MONEY_AMOUNT');
  }
  return ok({ amount: parsed, currency });
}

export function add(a: Money, b: Money): Result<Money, 'CURRENCY_MISMATCH'> {
  if (a.currency !== b.currency) return err('CURRENCY_MISMATCH');
  return ok({ amount: a.amount + b.amount, currency: a.currency });
}

export function subtract(a: Money, b: Money): Result<Money, 'CURRENCY_MISMATCH'> {
  if (a.currency !== b.currency) return err('CURRENCY_MISMATCH');
  return ok({ amount: a.amount - b.amount, currency: a.currency });
}

/**
 * Multiplies Money by a parts-per-million integer (e.g. 125_000 = 12.5%),
 * rounding half-up (away from zero on ties) to the smallest currency unit.
 */
export function multiplyPercent(m: Money, ppm: number | bigint): Result<Money, 'INVALID_PERCENT'> {
  let scalePpm: bigint;
  if (typeof ppm === 'bigint') {
    scalePpm = ppm;
  } else if (typeof ppm === 'number' && Number.isSafeInteger(ppm)) {
    scalePpm = BigInt(ppm);
  } else {
    return err('INVALID_PERCENT');
  }

  const product = m.amount * scalePpm;
  if (product === 0n) {
    return ok({ amount: 0n, currency: m.currency });
  }
  const sign = product < 0n ? -1n : 1n;
  const absProduct = product < 0n ? -product : product;
  const roundedAbs = (absProduct + PPM_SCALE / 2n) / PPM_SCALE;
  return ok({ amount: sign * roundedAbs, currency: m.currency });
}

/**
 * Allocates Money proportionally by integer weights using the largest remainder
 * method so the sum of parts always equals `m.amount` down to 1 minor unit.
 */
export function allocate(
  m: Money,
  weights: readonly (bigint | number)[],
): Result<readonly Money[], 'INVALID_ALLOCATION_WEIGHTS'> {
  if (!weights.length) return err('INVALID_ALLOCATION_WEIGHTS');
  const parsedWeights: bigint[] = [];
  let totalWeight = 0n;
  for (const w of weights) {
    const bw = typeof w === 'bigint' ? w : Number.isSafeInteger(w) ? BigInt(w) : -1n;
    if (bw < 0n) return err('INVALID_ALLOCATION_WEIGHTS');
    parsedWeights.push(bw);
    totalWeight += bw;
  }
  if (totalWeight <= 0n) return err('INVALID_ALLOCATION_WEIGHTS');

  const sign = m.amount < 0n ? -1n : 1n;
  const absTotal = m.amount < 0n ? -m.amount : m.amount;

  const shares: bigint[] = [];
  const remainders: { index: number; rem: bigint }[] = [];
  let distributed = 0n;

  for (let i = 0; i < parsedWeights.length; i++) {
    const numerator = absTotal * parsedWeights[i]!;
    const base = numerator / totalWeight;
    const rem = numerator % totalWeight;
    shares.push(base);
    remainders.push({ index: i, rem });
    distributed += base;
  }

  let leftover = absTotal - distributed;
  remainders.sort((a, b) => (a.rem > b.rem ? -1 : a.rem < b.rem ? 1 : a.index - b.index));
  for (let i = 0; i < remainders.length && leftover > 0n; i++, leftover--) {
    const idx = remainders[i]!.index;
    shares[idx] = shares[idx]! + 1n;
  }

  return ok(shares.map(part => ({ amount: sign * part, currency: m.currency })));
}

export function toJson(m: Money): { readonly amount: string; readonly currency: CurrencyCode } {
  return { amount: m.amount.toString(), currency: m.currency };
}

export function formatVnd(m: Money): string {
  const formatted = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(m.amount);
  return `${formatted} ₫`;
}

export function formatMasked(): string {
  return '•••••• ₫';
}
