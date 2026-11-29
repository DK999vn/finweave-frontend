import type { Brand } from './ids.ts';
import type { Clock } from './ports.ts';
import { err, ok, type Result } from './result.ts';

export type BusinessDate = Brand<string, 'BusinessDate'>;
export type BusinessMonth = Brand<string, 'BusinessMonth'>;

export interface DateRange {
  readonly start: BusinessDate;
  readonly end: BusinessDate;
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

export function parseBusinessDate(raw: string): Result<BusinessDate, 'INVALID_BUSINESS_DATE'> {
  if (typeof raw !== 'string') return err('INVALID_BUSINESS_DATE');
  const trimmed = raw.trim();
  const match = DATE_PATTERN.exec(trimmed);
  if (!match) return err('INVALID_BUSINESS_DATE');

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return err('INVALID_BUSINESS_DATE');
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return err('INVALID_BUSINESS_DATE');
  }
  return ok(trimmed as BusinessDate);
}

export function parseBusinessMonth(raw: string): Result<BusinessMonth, 'INVALID_BUSINESS_MONTH'> {
  if (typeof raw !== 'string') return err('INVALID_BUSINESS_MONTH');
  const trimmed = raw.trim();
  const match = MONTH_PATTERN.exec(trimmed);
  if (!match) return err('INVALID_BUSINESS_MONTH');
  const month = Number(match[2]);
  if (month < 1 || month > 12) return err('INVALID_BUSINESS_MONTH');
  return ok(trimmed as BusinessMonth);
}

export function fromInstantInVietnam(epochMs: number): Result<BusinessDate, 'INVALID_BUSINESS_DATE'> {
  if (!Number.isFinite(epochMs)) return err('INVALID_BUSINESS_DATE');
  const vnDate = new Date(epochMs + VN_OFFSET_MS).toISOString().slice(0, 10);
  return ok(vnDate as BusinessDate);
}

export function todayInVietnam(clock: Clock): BusinessDate {
  const vnDate = new Date(clock.nowMs() + VN_OFFSET_MS).toISOString().slice(0, 10);
  return vnDate as BusinessDate;
}

export function parseDateRange(
  startRaw: string,
  endRaw: string,
): Result<DateRange, 'INVALID_BUSINESS_DATE' | 'INVALID_DATE_RANGE'> {
  const start = parseBusinessDate(startRaw);
  if (!start.ok) return start;
  const end = parseBusinessDate(endRaw);
  if (!end.ok) return end;
  if (start.value >= end.value) return err('INVALID_DATE_RANGE');
  return ok({ start: start.value, end: end.value });
}

export function formatVnDate(date: BusinessDate): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}
