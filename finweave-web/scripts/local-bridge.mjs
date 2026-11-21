import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const runExec = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const ocrScriptPath = resolve(here, '../../finweave-backend/scripts/recognize-screenshot.ps1');
const localStateDir = resolve(here, '../../.local');
const localTagRulesPath = resolve(localStateDir, 'tag-rules.json');
const localPlanAimPath = resolve(localStateDir, 'plan-aim-workbook.json');
const localLatestOtpPath = resolve(localStateDir, 'mail/latest-otp.json');
const localVaultPath = resolve(localStateDir, 'vault-store.json');

let activeOcr = 0;




export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

const normalize = (s) => s.normalize('NFC')
  .replace(/[−–—﹣]/g, '-')
  .replace(/＋/g, '+')
  .replace(/\u00a0/g, ' ')
  .replace(/\b(?:sd|s0|s6)\s*du(?=\s|tk)/gi, 'So du ')
  .replace(/(TK)([a-z]{2,24})(?=\s*[:#]?\s*[\d*])/gi, '$1 $2')
  .replace(/th[d0]i\s*gian/gi, 'Thoi gian')
  .replace(/t[ad]i\s+kho[ad]n/gi, 'Tai khoan')
  .replace(/n[eéèê]i\s*dung/gi, 'Noi dung')
  .replace(/th[oö]ng\s*b[d0]o/gi, 'Thong bao')
  .replace(/bi[eé]'?n\s+d[eé]ng/gi, 'bien dong')
  .replace(/\b([1Il])([oO]):([oO]{2})(?=\s*-\s*\d{2}\/\d{2}\/\d{4})/g, '10:00')
  .replace(/([\dx*])[1Il](?=(?:GD|SD|ND|DEN|TU)\s*:)/gi, '$1\n')
  .replace(/(VND)[1Il](?=(?:GD|SD|ND|DEN|TU)\s*:)/gi, '$1\n')
  .replace(/\|/g, '\n');

const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const addDays = (iso, days) => new Date(Date.parse(iso + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);

const amountLabel = '(?:so\\s*tien(?:\\s*(?:gd|cd|giao dich|thanh toan))?|gia tri(?: giao dich)?|giao dich|transaction amount|amount|phat sinh|ps|gd)';
const balanceTail = /(?:s[oö0d]\s*(?:d[uư]|dd)?(?:\s*(?:cuoi|kha dung|hien tai|con lai|vi))?|sd\s*(?:du\s*)?vi|sd\s*dur?\s*v[ilr]|available\s*balance|balance|sdc?|sdkd|t[oö0d]ng\s*(?:thu|chi|cong)|total(?:\s*(?:in|out))?)\s*[:=.]?\s*$/;
const credit = /(?:\bghi\s*co\b|\bcredit(?:ed)?\b|\bnhan(?: duoc)?\b|\btien\s*vao\b|\bcong\s*tien\b|\bcash\s*in\b)/;
const debit = /(?:\bghi\s*no\b|\bdebit(?:ed)?\b|\btru\s*tien\b|\btien\s*ra\b|\bda\s*(?:chi|thanh toan|chuyen)\b|\bwithdraw(?:al|n)?\b|\bcash\s*out\b)/;
const fieldEnd = /(?:ma\s*(?:giao dich|tham chieu)|so\s*tham chieu|ref(?:erence)?(?=\s|:|$)|transaction\s*(?:id|reference)|so\s*du|balance|noi\s*dung|\bnd\s*:|description|tai\s*khoan|\btk\b|ngan\s*hang|bank\s*:|ngay\s*giao dich|thoi\s*gian)/;
const refLabel = /(?:ma\s*(?:giao dich|tham chieu|gd)|so\s*tham chieu|\bref(?:erence)?\b|transaction\s*(?:id|reference)|trans\s*id|trace(?:\s*id)?)\s*[:#.]?\s*/i;

const bankAliases = [
  ['VCB', /\b(?:vcb|vietcombank)\b/],
  ['BIDV', /\bbidv\b/],
  ['VietinBank', /\b(?:vietinbank|vietin bank|ctg)\b/],
  ['MB', /\b(?:mbbank|mb bank|mb)\b/],
  ['Techcombank', /\b(?:techcombank|tcb)\b/],
  ['ACB', /\bacb\b/],
  ['VPBank', /\b(?:vpbank|vp bank)\b/],
  ['TPBank', /\b(?:tpbank|tp bank)\b/],
  ['Sacombank', /\bsacombank\b/],
  ['Agribank', /\bagribank\b/],
  ['HDBank', /\bhdbank\b/],
  ['SHB', /\bshb\b/],
  ['VIB', /\bvib\b/],
  ['MSB', /\bmsb\b/],
  ['OCB', /\bocb\b/],
  ['SeABank', /\bseabank\b/],
  ['Eximbank', /\beximbank\b/],
  ['LPBank', /\b(?:lpbank|lienvietpostbank)\b/],
  ['Bac A Bank', /\bbac\s*a\s*bank\b/],
  ['Nam A Bank', /\bnam\s*a\s*bank\b/],
  ['Shinhan', /\bshinhan\b/],
  ['HSBC', /\bhsbc\b/],
  ['Standard Chartered', /\bstandard\s*chartered\b/],
  ['UOB', /\buob\b/],
  ['ZaloPay', /\b(?:zalopay|vizalopay|vi\s*zalopay)\b/],
  ['MoMo', /\bmomo\b/],
  ['VNPay', /\bvnpay\b/],
  ['ShopeePay', /\bshopeepay\b/],
];

export function parseVnd(raw) {
  let s = raw.trim();
  if (/\s/.test(s)) {
    if (!/^\d{1,3}(?: \d{3})+$/.test(s)) return null;
    s = s.replace(/ /g, '');
  }
  if (/^\d{1,3}(?:[.,]\d{3})+[.,]00$/.test(s)) s = s.slice(0, -3);
  else if (/^\d+[.,]00$/.test(s)) s = s.slice(0, -3);
  if (!/^\d+$/.test(s) && !/^\d{1,3}(?:,\d{3})+$/.test(s) && !/^\d{1,3}(?:\.\d{3})+$/.test(s)) return null;
  s = s.replace(/[.,]/g, '').replace(/^0+(?=\d)/, '');
  return /^[1-9]\d{0,17}$/.test(s) ? s : null;
}

function moneyCandidates(text) {
  const normalized = fold(text);
  const items = [];
  const add = (m, sign, raw, currency) => {
    const start = m.index;
    const before = normalized.slice(Math.max(0, start - 100), start);
    if (balanceTail.test(before) || /(?:\bphi(?: giao dich| chuyen tien)?|fee)\s*[:=]?\s*$/.test(before)) return;
    if (/\bsd\s*:\s*(?:\S+\s+)?$/i.test(before.slice(-30))) return;
    const curFold = fold(currency);
    if (curFold === 'd' && !sign && !/[.,]/.test(raw) && raw.length < 4) return;
    const explicit = new RegExp(amountLabel + '\\s*[:=]?\\s*$').test(before) || credit.test(before.slice(-40)) || debit.test(before.slice(-40));
    if (!sign && !explicit) return;
    if (start > 0 && /[\d.,+\-]/.test(text[start - 1])) return;
    items.push({
      start,
      end: start + m[0].length,
      amount: parseVnd(raw.replace(/[Oo]/g, '0')) ?? '',
      sign,
      currency: curFold,
      context: before.slice(-80),
      repaired: /[Oo]/.test(raw),
      rawMatch: m[0],
    });
  };
  const currencyMoney = /(?<![\p{L}\d.,])([+\-]?)\s*(\d[\dOo., ]{0,45}?)\s*(VND|VNĐ|USD|EUR|GBP|JPY|₫|đ|d)(?![\p{L}\d])/giu;
  for (const m of text.matchAll(currencyMoney)) add(m, m[1], m[2], m[3]);
  const noCurrency = new RegExp('(?:' + amountLabel + '|ghi\\s*(?:co|no)|credited|debited)\\s*[:=]?\\s*([+\\-]?)\\s*(\\d[\\d., ]{0,45})(?=\\n|$)', 'gim');
  for (const m of normalized.matchAll(noCurrency)) {
    if (items.some((item) => item.start >= m.index && item.start < m.index + m[0].length)) continue;
    const offset = m[0].search(/[+\-]?\s*\d/);
    const start = m.index + offset;
    items.push({
      start,
      end: m.index + m[0].length,
      amount: parseVnd(m[2]) ?? '',
      sign: m[1],
      currency: '',
      context: normalized.slice(Math.max(0, start - 80), start),
      rawMatch: m[0].slice(offset),
    });
  }
  return items.sort((a, b) => a.start - b.start);
}

function splitNotifications(text) {
  const money = moneyCandidates(text);
  const lines = text.split('\n');
  const starts = [];
  let offset = 0;
  for (const line of lines) {
    const n = fold(line);
    const greeting = /\bxin\s*(?:thong bao|chao)\b|\bthong bao (?:bien dong|giao dich)\b|^(?:hom nay|hom qua|today|yesterday)\s*[•·-]?\s*\d{2}:\d{2}/.test(n);
    const account = /^(?:so\s*du\s*)?(?:tk|tai\s*khoan(?:\s*thanh toan)?|account|a\/c|acct)\b/.test(n) && !/thu huong|nguoi nhan|recipient|beneficiary|tai khoan nhan/.test(n);
    const dated = /^(?:(?:thoi\s*(?:gian|diem)|ngay)(?:\s*giao dich)?\s*:|\d{2}[/.\-]\d{2}[/.\-]\d{4}\s*[•·]?\s*\d{2}:)/.test(n);
    if (greeting || account || dated) {
      const previous = starts.at(-1);
      if (previous === undefined || money.some((item) => item.start >= previous && item.start < offset)) {
        const priorHasDate = previous !== undefined && /\b\d{2,4}[/.\-]\d{2}[/.\-]\d{2,4}\b/.test(text.slice(previous, offset));
        if (!dated || greeting || account || (priorHasDate && money.some((item) => item.start >= offset))) starts.push(offset);
      }
    }
    offset += line.length + 1;
  }
  if (starts.length < 2) return [text];
  starts[0] = 0;
  return starts.map((start, n) => text.slice(start, starts[n + 1] ?? text.length).trim()).filter(Boolean);
}

function field(text, pattern) {
  const m = pattern.exec(fold(text));
  if (!m) return '';
  const tail = text.slice(m.index + m[0].length).replace(/^\s*[:=]\s*/, '');
  const next = fieldEnd.exec(fold(tail));
  return tail.slice(0, next?.index ?? tail.length).trim();
}

function accountFrom(text) {
  const normalized = fold(text);
  const values = [];
  const pattern = /(?:\b(?:tai\s*khoan(?:\s*thanh toan)?|account(?:\s*number)?|a\/c|acct|tk))\s*(?:(?:nguon|trich no|cua ban)\s*)?[:#]?\s*(?:[a-z][a-z0-9-]{1,24}\s+)?([\d*x•][\d*x• .]{3,30})/gi;
  for (const m of normalized.matchAll(pattern)) {
    if (/(?:nguoi nhan|thu huong|recipient|beneficiary|den|\bto)\s*$/.test(normalized.slice(Math.max(0, m.index - 25), m.index))) continue;
    const value = m[1].replace(/[ .-]/g, '');
    if (/^[\d*x•]{4,24}$/.test(value) && /\d{3}/.test(value)) values.push(value);
  }
  const unique = [...new Set(values)];
  return { value: unique.length === 1 ? unique[0] : '', ambiguous: unique.length > 1 };
}

function sourceBank(text, money) {
  const prefix = text.slice(0, money[0]?.start ?? text.length).split('\n').filter((line) => !/nguoi nhan|thu huong|beneficiary|recipient|\bto bank/.test(fold(line))).join('\n');
  const n = fold(prefix);
  const explicit = /(?:ngan\s*hang|\bbank)\s*:\s*([^\n:]{2,32})/.exec(n);
  if (explicit) {
    const name = prefix.slice(explicit.index + explicit[0].length - explicit[1].length, explicit.index + explicit[0].length).trim().slice(0, 32);
    return bankAliases.find(([, pattern]) => pattern.test(fold(name)))?.[0] ?? name;
  }
  const alias = bankAliases.find(([, pattern]) => pattern.test(n));
  if (alias) return alias[0];
  const title = prefix.split('\n').find((line) => /\b[a-z][a-z0-9]*bank\b/i.test(line));
  return title?.match(/\b[a-z][a-z0-9]*bank\b/i)?.[0].slice(0, 32) ?? '';
}

function referenceFrom(text) {
  const region = field(text, refLabel);
  if (!region) return { reference: '', remainder: '', overflow: false };
  const value = region.replace(/([A-Za-z0-9#._/-])\n(?=[a-z0-9][A-Za-z0-9#._/-]*\d)/g, '$1').replace(/\n/g, ' ').trim();
  const token = value.match(/^[A-Za-z0-9#._/-]+/)?.[0] ?? '';
  const humanSuffix = token.search(/\.(?=[A-Z][a-z]{2,}$|[A-Z]{2,}$)/);
  const reference = humanSuffix >= 0 ? token.slice(0, humanSuffix) : token;
  return { reference: reference.slice(0, 80).replace(/[.,;-]+$/, ''), remainder: value.slice(reference.length).replace(/^[.\s]+/, ''), overflow: reference.length > 80 };
}

const isStandaloneDateHeader = (line) => {
  const n = fold(line).trim();
  if (/\b\d{2}:\d{2}\b/.test(n)) return null;
  const m = n.match(/^(?:(?:hom nay|hom qua|today|yesterday)\s*[-•·]?\s*)?(\d{2})[/.\-](\d{2})[/.\-](\d{4})(?:\s*[-•·]\s*.*)?$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return validDate(iso) ? iso : null;
};

const isHeaderChrome = (line) => {
  const n = fold(line).trim();
  if (!n) return true;
  if (/^\d{1,2}:\d{2}(?:\s+.*)?$/.test(n) && !/^\d{2}\/\d{2}\/\d{4}/.test(n) && n.length < 24) return true;
  if (/^\d{4}(?:\s+\d{3,4}){1,4}(?:\s*[v▾▼])?$/.test(n)) return true;
  if (/^(?:lich\s*s[uưd]|thong\s*tin\s*tai|q?\s*tim\s*kiem|loc\s*theo|\d+\s*giao\s*dich|thang\s*\d{1,2}\/\d{4}|tong\s*(?:thu|chi)|hien\s*so\s*du|lay\s*sao\s*ke|sao\s*ke)/.test(n)) return true;
  return false;
};

const isItemNoiseLine = (line) => {
  const n = fold(line).trim();
  return !n || /^(?:sd\s*:|so\s*du|sd\s*(?:du\s*)?vi|sd\s*dur?\s*v[ilr]|vi\s*zalopay|vizalopay|thanh\s*cong|0)$/.test(n);
};

const stripOcrLineArtifacts = (line) => line
  .replace(/\bSD\s*:\s*(?:[\d.,Oo]+\s*)?(?:VND|VNĐ|₫|đ)?/gi, '')
  .replace(/\bS[oö0d]\s*(?:d[uư]|dd|dur?)\s*(?:v[ií]|vi|vr|vl)?\s*:?.*$/gi, '')
  .replace(/\b(?:Vi\s*Zalopay|ViZalopay|Th[aå]nh\s*c[oö]ng)\b/gi, '')
  .replace(/\b\d{2}:\d{2}(?::\d{2})?\s*-\s*\d{2}\/\d{2}\/\d{4}\b/g, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

function cleanHistoryDescription(lines, amountTokens) {
  let joined = lines.map(stripOcrLineArtifacts).filter(Boolean).join(' ');
  for (const tok of amountTokens) if (tok) joined = joined.replace(tok, ' ');
  joined = joined
    .replace(/^[„"'`•·.,\s]+/, '')
    .replace(/^(?:Q\s+)?T[il1]m\s+ki[eéèêế]m\b\s*/i, '')
    .replace(/\bT[dớoöi]{1,3}:\s*/g, 'Tới: ')
    .replace(/\bNh[aåä]n\s*ti[eé]n(?:\s*t[uưừ])?\s*/gi, 'Nhận tiền từ ')
    .replace(/\bChuy[eé]n\s*ti[eé]n\/thanh\s*to[aå]n\s*d[eé]n\s*/gi, 'Chuyển tiền/thanh toán đến ')
    .replace(/\bTRA\s*TWOC\b/gi, 'TRẢ TRƯỚC')
    .replace(/\s+[„"'`•·]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (joined || 'Biến động số dư từ ảnh').slice(0, 500);
}

function tryParseHistoryList(text, context) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const signedLines = lines.filter((l) => moneyCandidates(l).filter((c) => c.amount && (c.sign === '+' || c.sign === '-')).length === 1);
  if (signedLines.length < 2) return null;
  if (signedLines.every((l) => new RegExp('^\\s*' + amountLabel + '\\s*[:=]', 'i').test(fold(l)))) return null;
  if (signedLines.some((l) => new RegExp('^\\s*' + amountLabel + '\\s*[:=]', 'i').test(fold(l))) && lines.filter((l) => isStandaloneDateHeader(l) || /\b\d{2}:\d{2}\s*-\s*\d{2}\/\d{2}\/\d{4}\b/.test(l)).length === 0) return null;

  const nAll = fold(text);
  const headerBank = bankAliases.find(([, pat]) => pat.test(nAll))?.[0] ?? '';
  let headerAccount = '';
  for (const line of lines.slice(0, 8)) {
    const acctMatch = line.match(/^\s*(\d{4}(?:\s+\d{3,4}){1,4})(?:\s*[v▾▼])?\s*$/i);
    if (acctMatch) { headerAccount = acctMatch[1].replace(/\s+/g, ''); break; }
    const explicitAcct = accountFrom(line).value;
    if (explicitAcct) { headerAccount = explicitAcct; break; }
  }

  const blocks = [];
  let currentSectionDate = null;
  let firstSectionDate = null;
  let current = null;
  let pendingTitle = null;
  let started = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const headerDate = isStandaloneDateHeader(line);
    if (headerDate) {
      currentSectionDate = headerDate;
      if (!firstSectionDate) firstSectionDate = headerDate;
      pendingTitle = null;
      continue;
    }
    const mc = moneyCandidates(line).filter((c) => c.amount && (c.sign === '+' || c.sign === '-'));
    if (mc.length === 1) {
      started = true;
      const withoutAmt = stripOcrLineArtifacts(line.replace(mc[0].rawMatch, '')).replace(/^[„"'`•·.,\s]+|[„"'`•·.,\s]+$/g, '');
      const itemLines = [];
      if (!withoutAmt && pendingTitle) { itemLines.push(pendingTitle); pendingTitle = null; }
      else if (pendingTitle && !current) { itemLines.push(pendingTitle); pendingTitle = null; }
      itemLines.push(line);
      current = { lines: itemLines, sectionDate: currentSectionDate };
      blocks.push(current);
      pendingTitle = null;
      continue;
    }
    if (!started) {
      if (!isHeaderChrome(line)) pendingTitle = line;
      continue;
    }
    if (current) {
      if (isItemNoiseLine(line)) {
        const nextLine = lines[idx + 1];
        const nextMc = nextLine ? moneyCandidates(nextLine).filter((c) => c.amount && (c.sign === '+' || c.sign === '-')) : [];
        if (!nextMc.length && nextLine && !isStandaloneDateHeader(nextLine) && !isItemNoiseLine(nextLine)) {
          const afterNext = lines[idx + 2];
          const afterMc = afterNext ? moneyCandidates(afterNext).filter((c) => c.amount && (c.sign === '+' || c.sign === '-')) : [];
          if (afterMc.length === 1 && !stripOcrLineArtifacts(afterNext.replace(afterMc[0].rawMatch, '')).replace(/[„"'`•·.,\s]/g, '')) {
            pendingTitle = nextLine;
            idx++;
            continue;
          }
        }
        continue;
      }
      current.lines.push(line);
    }
  }
  if (blocks.length < 2) return null;

  const inferredTopDate = firstSectionDate
    ? (context?.endDate && validDate(context.endDate) && context.endDate > firstSectionDate && context.endDate <= addDays(firstSectionDate, 7)
      ? context.endDate
      : addDays(firstSectionDate, 1))
    : '';

  return blocks.slice(0, 20).map((b, index) => {
    const blockText = b.lines.join('\n');
    const mc = moneyCandidates(blockText).filter((c) => c.amount && (c.sign === '+' || c.sign === '-'));
    const candidate = mc[0];
    const warnings = [];
    const amount = candidate?.amount ?? '';
    if (candidate?.repaired) warnings.push('Số tiền có ký tự OCR giống chữ O đã được chuẩn hóa; cần đối chiếu với ảnh.');
    if (!amount) warnings.push('Chưa đọc được một số tiền giao dịch VND nguyên, dương.');
    const kind = candidate?.sign === '+' ? 'income' : candidate?.sign === '-' ? 'expense' : 'unknown';
    if (kind === 'unknown') warnings.push('Chưa xác định được tiền vào/ra.');

    let date = b.sectionDate ?? '';
    let time = '';
    const dt = blockText.match(/\b(\d{2}:\d{2}(?::\d{2})?)\s*-\s*(\d{2})\/(\d{2})\/(\d{4})\b/);
    if (dt) {
      time = dt[1];
      const iso = `${dt[4]}-${dt[3]}-${dt[2]}`;
      if (validDate(iso)) date = iso;
    }
    if (!date) date = inferredTopDate;
    if (!date) warnings.push('Chưa đọc được ngày giao dịch.');

    const blockBank = bankAliases.find(([, pat]) => pat.test(fold(blockText)))?.[0] || headerBank;
    const blockAcct = accountFrom(blockText).value || headerAccount;
    const ref = referenceFrom(blockText).reference;
    const description = cleanHistoryDescription(b.lines, mc.map((c) => c.rawMatch));

    return {
      index,
      amount,
      kind,
      date,
      time,
      description,
      reference: ref,
      bankAccount: blockAcct,
      bank: blockBank,
      warnings,
    };
  });
}

const isHeaderChromeV2 = (line) => {
  const n = fold(line).trim();
  if (!n) return true;
  if (/^\d{1,2}:\d{2}(?:\s+.*)?$/.test(n) && !/^\d{2}\/\d{2}\/\d{4}/.test(n) && n.length < 24) return true;
  if (/^\d{4}(?:\s+\d{3,4}){1,4}(?:\s*[v▾▼])?$/.test(n)) return true;
  if (/^(?:lich\s*s[uưd]|thong\s*tin\s*tai|q?\s*tim\s*(?:kiem|giao\s*dich)|loc\s*theo|\d+\s*giao\s*dich|thang\s*\d{1,2}\/\d{4}|tong\s*(?:thu|chi)|hien\s*so\s*du|lay\s*sao\s*ke|sao\s*ke)/.test(n)) return true;
  if (/(?:uu\s*dai.*hoa\s*don|thanh\s*toan\s*ngay|nhap\s*ma.*giam|nuoczl|16\/11\s*-\s*20\/11|12h-13h|t[a5]t\s*c[a5]\s+nhan\s*tien|dien\s*tho[a5q]i.*hoa\s*don.*n[ae]p\s*tien|d[ao]n\s*t[eo]\s*100[.,]?000)/.test(n)) return true;
  return false;
};

const isItemNoiseLineV2 = (line) => {
  const n = fold(line).trim();
  return !n || /^(?:sd\s*:|so\s*du|sd\s*(?:du\s*)?vi|sd\s*dur?\s*v[ilr]|vi\s*zalopay|vizalopay|thanh\s*cong|0|[oq0]\s*[oq0]?\/?|trang\s*chu.*lich.*(?:vietqr|ma\s*thanh\s*toan)|ma\s*thanh\s*toan.*tai\s*khoan)$/.test(n);
};

const stripOcrLineArtifactsV2 = (line) => line
  .replace(/\bSD\s*:\s*(?:[\d.,Oo]+\s*)?(?:VND|VNĐ|₫|đ)?/gi, '')
  .replace(/\bS[oö0d]\s*(?:d[uư]|dd|dur?)\s*(?:v[ií]|vi|vr|vl|lfvi)?\s*:?.*$/gi, '')
  .replace(/\b(?:Vi\s*Zalopay|ViZalopay|Th[aå]nh\s*c[oö]ng)\b/gi, '')
  .replace(/\bD[ao]n\s*t[eo]\s*100[.,]?000[dđ]?\b/gi, '')
  .replace(/\b(?:[01]\d|2[0-3])[:.]?[0-5]\d(?::[0-5]\d)?\s*-\s*\d{2}\/\d{2}\/\d{4}\b/g, '')
  .replace(/\bTrang\s*Ch[uü]\s+L[iị]ch(?:\s+S[uư])?.*$/gi, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

function cleanHistoryDescriptionV2(lines, amountTokens) {
  let joined = lines.map(stripOcrLineArtifactsV2).filter(Boolean).join(' ');
  for (const tok of amountTokens) if (tok) joined = joined.replace(tok, ' ');
  joined = joined
    .replace(/^[„"'`•·.,\s]+/, '')
    .replace(/^(?:Q\s+)?T[il1]m\s+ki[eéèêế]m\b\s*/i, '')
    .replace(/\bT[dớoöi]{1,3}:\s*/g, 'Tới: ')
    .replace(/\bNh[aåä]n\s*ti[eé]n(?:\s*t[uưừ])?\s*/gi, 'Nhận tiền từ ')
    .replace(/\bChuy[eé]n\s*ti[eé]n\/thanh\s*to[aå]n\s*d[eé]n\s*/gi, 'Chuyển tiền/thanh toán đến ')
    .replace(/\bTRA\s*TWOC\b/gi, 'TRẢ TRƯỚC')
    .replace(/\s*[„"'`•·.,]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (joined || 'Biến động số dư từ ảnh').slice(0, 500);
}

function tryParseHistoryListV2(text, context) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const signedLines = lines.filter((l) => {
    const mc = moneyCandidates(l).filter((c) => c.amount && (c.sign === '+' || c.sign === '-'));
    return mc.length === 1;
  });
  if (signedLines.length < 2) return null;
  if (signedLines.every((l) => new RegExp('^\\s*' + amountLabel + '\\s*[:=]', 'i').test(fold(l)))) return null;
  if (signedLines.some((l) => new RegExp('^\\s*' + amountLabel + '\\s*[:=]', 'i').test(fold(l))) && lines.filter((l) => isStandaloneDateHeader(l) || /\b\d{2}:\d{2}\s*-\s*\d{2}\/\d{2}\/\d{4}\b/.test(l)).length === 0) return null;

  const nAll = fold(text);
  let headerBank = bankAliases.find(([, pat]) => pat.test(nAll))?.[0] ?? '';
  if (!headerBank && /\b(?:3\s*thang\s*gan\s*nhat|la[vy]\s*sao\s*ke)\b/.test(nAll)) headerBank = 'TPBank';
  let headerAccount = '';
  for (const line of lines.slice(0, 8)) {
    const acctMatch = line.match(/^\s*(\d{4}(?:\s+\d{3,4}){1,4})(?:\s*[v▾▼])?\s*$/i);
    if (acctMatch) { headerAccount = acctMatch[1].replace(/\s+/g, ''); break; }
    const explicitAcct = accountFrom(line).value;
    if (explicitAcct) { headerAccount = explicitAcct; break; }
  }
  if (!headerBank && /\bchuyen\s*tien\s*qr\b/.test(nAll) && headerAccount.length === 11) headerBank = 'TPBank';

  const blocks = [];
  let currentSectionDate = null;
  let firstSectionDate = null;
  let current = null;
  let pendingTitle = null;
  let started = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const headerDate = isStandaloneDateHeader(line);
    if (headerDate) {
      currentSectionDate = headerDate;
      if (!firstSectionDate) firstSectionDate = headerDate;
      pendingTitle = null;
      continue;
    }
    const mc = moneyCandidates(line).filter((c) => c.amount && (c.sign === '+' || c.sign === '-'));
    if (mc.length === 1) {
      started = true;
      const withoutAmt = stripOcrLineArtifactsV2(line.replace(mc[0].rawMatch, '')).replace(/^[„"'`•·.,\s]+|[„"'`•·.,\s]+$/g, '');
      const itemLines = [];
      if (!withoutAmt && pendingTitle) { itemLines.push(pendingTitle); pendingTitle = null; }
      else if (pendingTitle && !current) { itemLines.push(pendingTitle); pendingTitle = null; }
      itemLines.push(line);
      current = { lines: itemLines, sectionDate: currentSectionDate, beforeFirstHeader: firstSectionDate === null };
      blocks.push(current);
      pendingTitle = null;
      continue;
    }
    if (!started) {
      if (!isHeaderChromeV2(line)) pendingTitle = line;
      continue;
    }
    if (current) {
      if (isItemNoiseLineV2(line)) {
        const nextLine = lines[idx + 1];
        const nextMc = nextLine ? moneyCandidates(nextLine).filter((c) => c.amount && (c.sign === '+' || c.sign === '-')) : [];
        if (!nextMc.length && nextLine && !isStandaloneDateHeader(nextLine) && !isItemNoiseLineV2(nextLine) && !isHeaderChromeV2(nextLine)) {
          const afterNext = lines[idx + 2];
          const afterMc = afterNext ? moneyCandidates(afterNext).filter((c) => c.amount && (c.sign === '+' || c.sign === '-')) : [];
          if (afterMc.length === 1 && !stripOcrLineArtifactsV2(afterNext.replace(afterMc[0].rawMatch, '')).replace(/[„"'`•·.,\s]/g, '')) {
            pendingTitle = nextLine; idx++; continue;
          }
        }
        continue;
      }
      current.lines.push(line);
    }
  }
  if (blocks.length < 2) return null;

  const inferredTopDate = firstSectionDate
    ? (context?.endDate && validDate(context.endDate) && context.endDate > firstSectionDate && context.endDate <= addDays(firstSectionDate, 7) ? context.endDate : addDays(firstSectionDate, 1))
    : '';

  return blocks.slice(0, 20).map((b, index) => {
    const blockText = b.lines.join('\n');
    const n = fold(blockText);
    const mc = moneyCandidates(blockText).filter((c) => c.amount && (c.sign === '+' || c.sign === '-'));
    const candidate = mc[0];
    const warnings = [];
    const amount = candidate?.amount ?? '';
    if (candidate?.repaired) warnings.push('Số tiền có ký tự OCR giống chữ O đã được chuẩn hóa; cần đối chiếu với ảnh.');
    if (!amount) warnings.push('Chưa đọc được một số tiền giao dịch VND nguyên, dương.');
    const kind = candidate?.sign === '+' ? 'income' : candidate?.sign === '-' ? 'expense' : 'unknown';
    if (kind === 'unknown') warnings.push('Chưa xác định được tiền vào/ra.');

    const dtMatch = blockText.match(/\b([01]\d|2[0-3])[:.]?([0-5]\d)(?::([0-5]\d))?\s*-\s*(\d{2})\/(\d{2})\/(\d{4})\b/);
    const inlineDates = [...n.matchAll(/\b(?:(\d{4})[/.\-](\d{2})[/.\-](\d{2})|(\d{2})[/.\-](\d{2})[/.\-](\d{4}))\b/g)].map((m) => m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6]}-${m[5]}-${m[4]}`).filter(validDate);
    const date = (dtMatch && validDate(`${dtMatch[6]}-${dtMatch[5]}-${dtMatch[4]}`) ? `${dtMatch[6]}-${dtMatch[5]}-${dtMatch[4]}` : inlineDates[0]) ?? b.sectionDate ?? (b.beforeFirstHeader ? inferredTopDate : '');
    if (!date) warnings.push('Ngày giao dịch thiếu, không hợp lệ hoặc có nhiều ngày.');

    const timeMatch = blockText.match(/\b([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/);
    const time = dtMatch ? (dtMatch[3] ? `${dtMatch[1]}:${dtMatch[2]}:${dtMatch[3]}` : `${dtMatch[1]}:${dtMatch[2]}`) : (timeMatch ? timeMatch[0] : '');
    const ref = referenceFrom(blockText);
    const acct = accountFrom(blockText);
    const bankAccount = acct.value || headerAccount;
    const bank = headerBank || (bankAliases.find(([, pat]) => pat.test(n))?.[0] ?? '');
    const description = cleanHistoryDescriptionV2(b.lines, mc.map((c) => c.rawMatch));
    if (/that bai|khong thanh cong|failed|huy giao dich|cancelled/.test(n)) warnings.push('BLOCKED: Ảnh ghi nhận giao dịch thất bại hoặc bị hủy.');
    if (/dang xu ly|cho xu ly|pending|hoan tien|refund/.test(n)) warnings.push('Trạng thái hoặc hoàn tiền cần kiểm tra riêng.');
    return { index, amount, kind, date, time, description, reference: ref.reference, bankAccount, bank, warnings };
  });
}

function repairReceiptDatesV2(input) {
  return input
    .replace(/\b(\d{2})\/(\d)\s+(\d)\/(\d{4})\b/g, '$1/$2$3/$4')
    .replace(/\b(\d{2})\/(\d)\s*[lIt]{1,2}[t/]?(\d{4})\b/g, '$1/$21/$3')
    .replace(/\b(\d{2})\/(\d{2})[1lIt](\d{4})\b/g, '$1/$2/$3')
    .replace(/\b(\d{2})[1lIt](\d{2})\/(\d{4})\b/g, '$1/$2/$3');
}

function tryParseRetailReceiptV2(text, context) {
  const repaired = repairReceiptDatesV2(text);
  const n = fold(repaired);
  const cues = [
    /\b(?:sieu\s*t(?:hi|ill|h1)|fujimart|winmart|coopmart|co\.opmart|aeon|bach\s*hoa\s*xanh|circle\s*k|gs25|highlands|phuc\s*long)\b/,
    /\b(?:phieu\s*tinh\s*tien|hoa\s*don(?:\s*gtgt|\s*ban\s*le)?|bien\s*lai)\b/,
    /\b(?:t[68do0]ng\s*c[+oea][^\n]{0,6}ng|tong\s*thanh\s*toan|tong\s*tien)\b/,
    /\bti[eio]n\s*kh[a5]ch\s*tr[a5]\b/,
    /\b(?:hang\s*h[o06]a|dvt|thu\s*ngan|ky\s*hi[#e]u\s*h[do0])\b/,
  ];
  if (cues.filter((re) => re.test(n)).length < 2) return null;

  const lines = repaired.split('\n').map((l) => l.trim()).filter(Boolean);
  let merchant = 'Hóa đơn bán lẻ';
  if (/fujimart|sieu\s*t(?:hi|ill|h1)\s*fujimart/.test(n)) merchant = 'Siêu thị FujiMart';
  else if (/winmart/.test(n)) merchant = 'Siêu thị WinMart';
  else if (/coopmart|co\.opmart/.test(n)) merchant = 'Siêu thị Co.opmart';
  else if (/aeon/.test(n)) merchant = 'Siêu thị AEON';
  else if (/bach\s*hoa\s*xanh/.test(n)) merchant = 'Bách Hóa Xanh';
  else if (/circle\s*k/.test(n)) merchant = 'Circle K';

  const totalAmounts = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const nf = fold(lines[idx]);
    const isTotalLine = /\b(?:t[68do0]ng\s*c[+oea\u00e0-\u00ff]{1,4}ng|tong\s*thanh\s*toan|tong\s*tien|ti[eio]n\s*kh[a5]ch\s*tr[a5])\b/.test(nf) || /^\+?\s*(?:vnpay|momo|zalopay|tien\s*mat|chuyen\s*khoan|card|the)\s*:/.test(nf);
    if (!isTotalLine) continue;
    const searchSlice = [lines[idx], lines[idx + 1] ?? ''].join(' ');
    for (const m of searchSlice.matchAll(/\b(\d{1,3}(?:\s*[.,]\s*\d{3})+|\d{4,12})\b/g)) {
      const parsed = parseVnd(m[1].replace(/\s+/g, '').replace(/[Oo]/g, '0'));
      if (parsed && BigInt(parsed) >= 1000n) totalAmounts.push(parsed);
    }
  }
  const amount = [...new Set(totalAmounts)][0] ?? '';
  const warnings = [];
  if (!amount) warnings.push('Chưa đọc được tổng tiền thanh toán trên hóa đơn.');

  const labeledDates = [];
  const allDates = [];
  for (const line of lines) {
    const isInv = /ngay\s*h[o06a]\s*d[o0]n|ngay\s*gd/.test(fold(line));
    for (const m of line.matchAll(/\b(\d{2})[/.\-](\d{2})[/.\-](\d{4})\b/g)) {
      const iso = `${m[3]}-${m[2]}-${m[1]}`;
      if (!validDate(iso)) continue;
      allDates.push(iso);
      if (isInv) labeledDates.push(iso);
    }
  }
  const uLab = [...new Set(labeledDates)];
  const uAll = [...new Set(allDates)];
  let date = uLab.length === 1 ? uLab[0] : '';
  if (!date && context && validDate(context.startDate) && validDate(context.endDate)) {
    const inR = uAll.filter((d) => d >= context.startDate && d <= context.endDate);
    date = inR[0] ?? uLab[0] ?? '';
  }
  if (!date && uAll.length === 1) date = uAll[0];
  if (!date && uAll.length > 1) date = uAll.filter((d) => d >= '2024-01-01')[0] ?? '';
  if (!date) warnings.push('Ngày hóa đơn thiếu hoặc chưa xác nhận được.');

  let time = '';
  for (const line of lines) {
    if (/ngay|gio|\d{2}\/\d{2}\/\d{4}/.test(fold(line))) {
      const tm = line.match(/\b([01]\d|2[0-3]):([0-5]\d)\b/);
      if (tm) { time = `${tm[1]}:${tm[2]}`; break; }
    }
  }
  const gdMatch = repaired.match(/\bS[oố0]\s*(?:GD|HD)\s*[:.]?\s*([A-Z0-9-]{6,40})/i);
  const kyMatch = repaired.match(/\bK[yý]\s*hi[#eệöê]u\s*H[DĐO0]\s*[:.]?\s*([A-Z0-9-]{4,24})/i);
  const reference = (gdMatch?.[1] ?? kyMatch?.[1] ?? '').slice(0, 80);
  const tender = /vnpay/.test(n) ? 'VnPay' : /momo/.test(n) ? 'MoMo' : /zalopay/.test(n) ? 'ZaloPay' : /tien\s*mat/.test(n) ? 'Tiền mặt' : '';
  const itemNames = [];
  for (const line of lines) {
    const m = line.match(/^\d{5,7}\s+(.+)$/);
    if (!m) continue;
    const cleaned = m[1].replace(/_/g, ' ').replace(/\b\d+(?:\.\d{2})?\s*(?:CHA|HOP|CH|H|G|KG|CAI|GOI)\b.*$/i, '').replace(/\b\d{1,3}(?:[.,]\d{3})+\b.*$/, '').replace(/\bT\s*\d+\b/gi, '').replace(/\s+/g, ' ').trim();
    if (cleaned.length >= 3) itemNames.push(cleaned);
  }
  const descParts = [merchant + (tender ? ` (${tender})` : '')];
  if (itemNames.length) descParts.push(`${itemNames.length} món: ${itemNames.slice(0, 6).join(', ')}`);
  else descParts.push('Hóa đơn mua sắm siêu thị');
  return [{ index: 0, amount, kind: 'expense', date, time, description: descParts.join(' · ').slice(0, 500), reference, bankAccount: '', bank: '', warnings }];
}

export function parseScreenshot(rawText, context) {
  const clean = normalize(rawText);
  const historyRows = tryParseHistoryListV2(clean, context);
  if (historyRows) return historyRows;
  const receiptRows = tryParseRetailReceiptV2(clean, context);
  if (receiptRows) return receiptRows;

  const blocks = splitNotifications(clean).slice(0, 20);
  let headerDate = '';
  if (blocks.length > 1) {
    const firstNonHeader = clean.slice(0, clean.indexOf(blocks[0]) + blocks[0].length);
    const m = firstNonHeader.match(/(?:^|\n)\s*(\d{2})[/.\-](\d{2})[/.\-](\d{4})\s*-\s*[^\n]*(?=\n)/);
    if (m) {
      const iso = `${m[3]}-${m[2]}-${m[1]}`;
      if (validDate(iso)) headerDate = iso;
    }
  }
  return blocks.map((raw, index) => {
    const warnings = [];
    const n = fold(raw);
    const allMoney = moneyCandidates(raw);
    const vnd = allMoney.filter((c) => !c.currency || ['vnd', 'd', '₫'].includes(c.currency));
    const foreign = allMoney.filter((c) => c.currency && !['vnd', 'd', '₫'].includes(c.currency));
    let amount = '';
    if (foreign.length) warnings.push('Ảnh chứa số tiền ngoại tệ; chỉ hỗ trợ VND.');
    const uniqueVnd = [...new Set(vnd.map((c) => c.amount).filter(Boolean))];
    if (vnd.length === 1 && vnd[0].amount) {
      amount = vnd[0].amount;
      if (vnd[0].repaired) warnings.push('Số tiền có ký tự OCR giống chữ O đã được chuẩn hóa; cần đối chiếu với ảnh.');
    } else if (uniqueVnd.length > 1) warnings.push('Ảnh có nhiều số tiền khác nhau; hãy chọn đúng số tiền.');
    else if (vnd.length > 1) warnings.push('Ảnh có nhiều dòng số tiền; cần kiểm tra lại.');
    else warnings.push('Chưa đọc được một số tiền giao dịch VND nguyên, dương.');

    const mc = vnd[0];
    let kind = 'unknown';
    if (mc?.sign === '+') kind = 'income';
    else if (mc?.sign === '-') kind = 'expense';
    else if (credit.test(n) && !debit.test(n)) kind = 'income';
    else if (debit.test(n) && !credit.test(n)) kind = 'expense';
    else warnings.push('Chưa xác định được tiền vào/ra.');

    let date = '';
    let time = '';
    const d4 = [...raw.matchAll(/\b(\d{4})[/.\-](\d{2})[/.\-](\d{2})\b|\b(\d{2})[/.\-](\d{2})[/.\-](\d{4})\b/g)];
    const valid4 = [...new Set(d4.map((m) => m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6]}-${m[5]}-${m[4]}`).filter(validDate))];
    if (valid4.length === 1) date = valid4[0];
    else if (valid4.length > 1) warnings.push('Có nhiều ngày trên ảnh; hãy chọn đúng ngày giao dịch.');
    else if (headerDate) date = headerDate;
    else warnings.push('Chưa đọc được ngày giao dịch.');

    const tm = raw.match(/\b(\d{2}:\d{2}(?::\d{2})?)\b/);
    if (tm && !new RegExp('^' + tm[1].replace(/:/g, ':') + '\\b').test(raw.trim())) time = tm[1];

    const ref = referenceFrom(raw);
    const description = field(raw, /(?:noi\s*dung(?:\s*giao dich|\s*chuyen khoan)?|dien\s*giai|mo\s*ta|ghi\s*chu|content|description|remark|details|\bnd\b)/i) || ref.remainder || raw.replace(/\s+/g, ' ').trim();
    const acct = accountFrom(raw);
    const bank = sourceBank(raw, vnd);
    return {
      index,
      amount,
      kind,
      date,
      time,
      description: description.slice(0, 500),
      reference: ref.reference,
      bankAccount: acct.value,
      bank,
      warnings,
    };
  });
}

export function selectOcrText(texts) {
  const candidates = [...new Set(texts)]
    .map((text) => {
      const rows = parseScreenshot(text);
      const complete = rows.filter((r) => r.amount && r.kind !== 'unknown' && r.date);
      return { text, rows, complete, score: complete.length * 100 - rows.reduce((s, r) => s + r.warnings.length, 0) };
    })
    .sort((a, b) => b.score - a.score || b.text.length - a.text.length);
  const best = candidates[0];
  const warnings = [];
  for (const other of candidates.slice(1)) {
    if (!best.complete.length || !other.complete.length) continue;
    const sameRow = (r, p) => r.amount === p.amount && r.kind === p.kind && r.date === p.date && (!r.bankAccount || !p.bankAccount || r.bankAccount === p.bankAccount);
    let cursor = 0;
    const isOrderedSubset = best.complete.length > other.complete.length && other.complete.every((p) => {
      while (cursor < best.complete.length) {
        if (sameRow(best.complete[cursor++], p)) return true;
      }
      return false;
    });
    if (isOrderedSubset) continue;
    if (best.complete.length !== other.complete.length || best.complete.some((r, n) => { const p = other.complete[n]; return p && !sameRow(r, p); })) {
      warnings.push('Các lượt đọc ảnh không thống nhất về thông tin giao dịch; cần kiểm tra trước khi lưu.');
    }
  }
  return { text: best?.text ?? '', warnings: [...new Set(warnings)] };
}

export async function recognizeLocalScreenshot({ accountId, mimeType, imageBase64, startDate, endDate, geminiKey }) {
  const winAvailable = process.platform === 'win32';
  const activeGeminiKey = (typeof geminiKey === 'string' && geminiKey.trim()) || process.env.GEMINI_API_KEY?.trim() || '';
  if (!winAvailable && !activeGeminiKey) {
    const err = new Error('Bộ đọc ảnh Windows OCR chỉ chạy trên Windows (hoặc cần cấu hình Gemini Vision Key).');
    err.status = 503;
    err.code = 'OCR_UNAVAILABLE';
    throw err;
  }
  if (typeof imageBase64 !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(imageBase64)) {
    const err = new Error('Dữ liệu ảnh không hợp lệ.');
    err.status = 400;
    err.code = 'SCREENSHOT_INVALID';
    throw err;
  }
  const bytes = Buffer.from(imageBase64, 'base64');
  if (bytes.length < 32 || bytes.length > 512 * 1024) {
    const err = new Error('Kích thước ảnh sau nén vượt giới hạn.');
    err.status = 400;
    err.code = 'SCREENSHOT_INVALID';
    throw err;
  }
  const isPng = mimeType === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpg = mimeType === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!isPng && !isJpg) {
    const err = new Error('Chỉ hỗ trợ ảnh PNG hoặc JPEG hợp lệ.');
    err.status = 400;
    err.code = 'SCREENSHOT_INVALID';
    throw err;
  }
  if (activeOcr >= 2) {
    const err = new Error('Đang có quá nhiều lượt quét ảnh đồng thời.');
    err.status = 503;
    err.code = 'SERVICE_UNAVAILABLE';
    throw err;
  }
  activeOcr++;
  let dir;
  try {
    let rawText = '';
    let engineName = 'windows-ocr';
    let languageName = 'vi-VN';
    let alternatives = [];

    if (winAvailable) {
      try {
        dir = await mkdtemp(join(tmpdir(), 'finweave-ocr-'));
        const imgPath = join(dir, isPng ? 'image.png' : 'image.jpg');
        await writeFile(imgPath, bytes, { flag: 'wx' });
        const result = await runExec(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ocrScriptPath, '-ImagePath', imgPath],
          { windowsHide: true, timeout: 14000, maxBuffer: 256 * 1024, encoding: 'utf8' },
        );
        const value = JSON.parse(result.stdout.replace(/^\uFEFF/, ''));
        rawText = String(value.text || '');
        engineName = value.engine || 'windows-ocr';
        languageName = value.language || 'vi-VN';
        alternatives = Array.isArray(value.alternatives) ? value.alternatives : [];
      } catch {
        // Fall through to Gemini Vision if available
      }
    }

    const preliminary = selectOcrText([rawText, ...alternatives].filter(Boolean));
    let finalText = preliminary.text;
    let extraWarnings = [...preliminary.warnings];

    if ((!finalText.trim() || parseScreenshot(finalText).length === 0) && activeGeminiKey) {
      for (const model of ['gemini-3.1-flash-lite-preview', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-2.5-flash']) {
        try {

          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST',

            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': activeGeminiKey },
            body: JSON.stringify({
              contents: [{
                role: 'user',
                parts: [
                  { inlineData: { mimeType, data: imageBase64 } },
                  { text: 'Transcribe every transaction visible in this Vietnamese banking/e-wallet screenshot verbatim as plain text lines. Keep exact dates, +/- signs, amounts in VND, counterparties, reference IDs, and account numbers.' },
                ],
              }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 1200 },
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (res.ok) {
            const json = await res.json();
            const geminiText = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
            if (geminiText) {
              finalText = geminiText;
              engineName = `${model}-vision`;
              languageName = 'vi+en';
              extraWarnings = [];
              break;
            }
          }
          continue;
        } catch {
          // Ignore upstream error and try next model
          continue;
        }
      }
    }

    const rows = parseScreenshot(finalText, {
      startDate: startDate || '2026-01-01',
      endDate: endDate || '2026-11-30',
    }).map((r) => ({ ...r, warnings: [...extraWarnings, ...r.warnings] }));
    const imageDigest = createHash('sha256').update(bytes).digest('hex');
    return {
      id: 'LOCAL-SCAN-' + randomUUID().slice(0, 8).toUpperCase(),
      accountId: String(accountId || 'bank'),
      engine: engineName,
      language: languageName,
      imageDigest,
      rawText: finalText,
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      rows,
    };
  } finally {
    activeOcr--;
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}

export async function fetchLiveMarketSnapshot() { const r = await fetch('http://127.0.0.1:4310/v2/market/live', { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw Error('Không có dữ liệu giá thật từ backend.'); return r.json(); }

function readJsonBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 1024 * 1024) {
        const err = new Error('Payload quá lớn (>1MB).');
        err.status = 413;
        rejectBody(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolveBody(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        const err = new Error('JSON không hợp lệ.');
        err.status = 400;
        rejectBody(err);
      }
    });
    req.on('error', rejectBody);
  });
}

export async function handleLocalBridgeRequest(req, res) {
  const remote = req.socket?.remoteAddress || '';
  const isLoopback = !remote || remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (!isLoopback && process.env.FW_ALLOW_LAN_BRIDGE !== '1') {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ code: 'FORBIDDEN', message: 'Local bridge is restricted to loopback.' }));
    return true;
  }
  const fullUrl = new URL(req.url || '/', 'http://localhost');
  const url = fullUrl.pathname;
  if (url === '/__local/ocr-status' && req.method === 'GET') {
    const winOk = process.platform === 'win32';
    const geminiOk = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({
      available: winOk || geminiOk,
      windowsOcr: winOk,
      geminiVision: geminiOk,
      engines: [
        ...(winOk ? ['Windows.Media.Ocr (vi-VN / en-US)'] : []),
        'Gemini 3.8 Flash Vision (Multimodal)',
        'FinWeave Bank/Wallet Parser v3 (TPBank/ZaloPay/VCB/MB)',
      ],
    }));
    return true;
  }
  if (url === '/__local/ocr' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const data = await recognizeLocalScreenshot(body);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(data));
    } catch (e) {
      res.statusCode = e?.status || 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ code: e?.code || 'OCR_ERROR', message: e?.message || 'Lỗi đọc ảnh cục bộ.' }));
    }
    return true;
  }
  if (url === '/__local/market' && req.method === 'GET') {
    try {
      const symsParam = fullUrl.searchParams.get('symbols') || '';
      const extraSymbols = symsParam.split(',').map((s) => s.trim()).filter(Boolean);
      const data = await fetchLiveMarketSnapshot(extraSymbols);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(data));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ code: 'MARKET_ERROR', message: e?.message || 'Lỗi lấy giá thị trường.' }));
    }
    return true;
  }
  if (url === '/__local/vault' && req.method === 'GET') {
    try {
      const raw = await readFile(localVaultPath, 'utf8');
      const parsed = JSON.parse(raw);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ exists: true, store: parsed }));
    } catch {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ exists: false, store: null }));
    }
    return true;
  }
  if (url === '/__local/vault' && req.method === 'PUT') {
    try {
      const body = await readJsonBody(req);
      if (!body?.store || typeof body.store !== 'object') {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ saved: false, message: 'Thiếu dữ liệu store.' }));
        return true;
      }
      await mkdir(localStateDir, { recursive: true });
      await writeFile(localVaultPath, JSON.stringify(body.store, null, 2));
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ saved: true, version: body.store.version ?? null }));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ saved: false, message: e?.message || 'Lỗi lưu vault.' }));
    }
    return true;
  }
  if (url === '/__local/tag-rules' && req.method === 'GET') {
    try {
      const raw = await readFile(localTagRulesPath, 'utf8');
      const parsed = JSON.parse(raw);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ rules: Array.isArray(parsed) ? parsed : [] }));
    } catch {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ rules: null }));
    }
    return true;
  }
  if (url === '/__local/tag-rules' && req.method === 'PUT') {
    try {
      const body = await readJsonBody(req);
      const rules = Array.isArray(body?.rules) ? body.rules.slice(0, 200) : [];
      await mkdir(localStateDir, { recursive: true });
      await writeFile(localTagRulesPath, JSON.stringify(rules, null, 2));
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ saved: true, count: rules.length }));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ saved: false, message: e?.message || 'Lỗi lưu quy tắc.' }));
    }
    return true;
  }
  if (url === '/__local/plan-aim' && req.method === 'GET') {
    try {
      const raw = await readFile(localPlanAimPath, 'utf8');
      const parsed = JSON.parse(raw);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ exists: true, workbook: parsed }));
    } catch {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ exists: false, workbook: null }));
    }
    return true;
  }
  if (url === '/__local/plan-aim' && req.method === 'PUT') {
    try {
      const body = await readJsonBody(req);
      if (!body?.workbook || typeof body.workbook !== 'object') {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ saved: false, message: 'Thiếu dữ liệu workbook.' }));
        return true;
      }
      await mkdir(localStateDir, { recursive: true });
      await writeFile(localPlanAimPath, JSON.stringify(body.workbook, null, 2));
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ saved: true, workbook: body.workbook }));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ saved: false, message: e?.message || 'Lỗi lưu Plan & Aim workbook.' }));
    }
    return true;
  }
  if (url === '/__local/ai-agent' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const key = process.env.GEMINI_API_KEY?.trim();
      if (!key || !body?.sanitizedQuestion) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ available: false }));
        return true;
      }
      const model = process.env.GEMINI_CHAT_MODEL?.trim() || 'gemini-3.1-flash-lite-preview';
      const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'Bạn là Trợ lý FinWeave tiếng Việt. Không tư vấn đầu tư mạo hiểm, margin, forex hay cam kết lợi nhuận. Chỉ dùng số liệu từ ngữ cảnh đã ẩn danh.' }] },
          contents: [{ role: 'user', parts: [{ text: `${body.contextSummary || ''}\n\nCâu hỏi đã ẩn danh PII: ${body.sanitizedQuestion}` }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 450 },
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!upstream.ok) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ available: false }));
        return true;
      }
      const json = await upstream.json();
      const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ available: Boolean(text), model, text }));
    } catch {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ available: false }));
    }
    return true;
  }
  if (url === '/__local/ai-chat' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const question = String(body?.question || '').trim().slice(0, 2000);
      const groundedContext = String(body?.groundedContext || '').trim().slice(0, 6000);
      const key = process.env.GEMINI_API_KEY?.trim();
      if (key && question) {
        for (const model of ['gemini-3.1-flash-lite-preview', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-2.5-flash']) {
          try {

            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: `Bạn là Cố vấn Tài chính Cá nhân FinWeave. Chỉ dùng số liệu dưới đây, trả lời súc tích tiếng Việt.\n\nDỮ LIỆU SỔ SÁCH:\n${groundedContext}\n\nCÂU HỎI:\n${question}` }] }],
                generationConfig: { temperature: 0.25, maxOutputTokens: 700 },
              }),
              signal: AbortSignal.timeout(8000),
            });
            if (r.ok) {
              const json = await r.json();
              const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
              if (text) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ available: true, text, engine: `${model} (Bridge Proxy)` }));
                return true;
              }
            }
            continue;
          } catch {
            continue;
          }
        }
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ available: false, message: 'Server GEMINI_API_KEY not configured' }));
    } catch {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ available: false }));
    }
    return true;
  }
  if (url === '/__local/latest-otp' && req.method === 'GET') {
    const candidates = [localLatestOtpPath];
    try {
      const runtimeState = JSON.parse(await readFile(resolve(here, '../../finweave-backend/.local/runtime-state.json'), 'utf8'));
      if (runtimeState?.dir) candidates.unshift(resolve(runtimeState.dir, 'mail/latest-otp.json'));
    } catch { }
    for (const candidate of candidates) {
      try {
        const raw = await readFile(candidate, 'utf8');
        const parsed = JSON.parse(raw);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ available: true, email: parsed.email, code: parsed.code, challengeId: parsed.challengeId, createdAt: parsed.createdAt }));
        return true;
      } catch { }
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ available: false }));
    return true;
  }
  return false;
}
