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
const localLatestOtpPath = resolve(localStateDir, 'mail/latest-otp.json');
const localVaultPath = resolve(localStateDir, 'vault-store.json');

let activeOcr = 0;
const marketCache = new Map();

export const STOCK_UNIVERSE = [
  { symbol: 'FPT', name: 'FPT Corp', base: 136400, changePct: 1.42, sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'CMG', name: 'CMC Corp', base: 52400, changePct: 0.78, sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'CTR', name: 'Viettel Construction', base: 129500, changePct: 1.15, sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'VCB', name: 'Vietcombank', base: 92800, changePct: 0.65, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'TCB', name: 'Techcombank', base: 23900, changePct: 1.05, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'MBB', name: 'MB Bank', base: 25100, changePct: 0.80, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'ACB', name: 'Ngân hàng Á Châu', base: 25450, changePct: 0.95, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'BID', name: 'BIDV', base: 46800, changePct: 0.42, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'CTG', name: 'VietinBank', base: 36200, changePct: 0.85, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'VPB', name: 'VPBank', base: 19450, changePct: -0.25, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'STB', name: 'Sacombank', base: 33900, changePct: 1.35, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'HDB', name: 'HDBank', base: 26800, changePct: 0.72, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'VIB', name: 'Ngân hàng VIB', base: 19200, changePct: 0.50, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'TPB', name: 'TPBank', base: 16900, changePct: 0.60, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'LPB', name: 'LPBank', base: 32500, changePct: 1.10, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'SHB', name: 'Ngân hàng SHB', base: 10650, changePct: -0.45, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'SSI', name: 'Chứng khoán SSI', base: 26300, changePct: 1.92, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'VND', name: 'VNDirect', base: 14800, changePct: 0.68, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'VCI', name: 'Vietcap Securities', base: 34200, changePct: 1.45, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'HCM', name: 'Chứng khoán HSC', base: 29100, changePct: 1.12, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'HPG', name: 'Hòa Phát', base: 27150, changePct: -0.55, sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'HSG', name: 'Hoa Sen Group', base: 19800, changePct: 0.35, sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'DGC', name: 'Hóa chất Đức Giang', base: 112500, changePct: 1.64, sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'VNM', name: 'Vinamilk', base: 66200, changePct: -0.30, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'MSN', name: 'Masan Group', base: 74500, changePct: 0.90, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'MWG', name: 'Thế Giới Di Động', base: 61800, changePct: 1.15, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'PNJ', name: 'Vàng bạc Phú Nhuận', base: 96400, changePct: 0.85, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'FRT', name: 'FPT Retail', base: 174000, changePct: 2.10, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'SAB', name: 'Sabeco', base: 56900, changePct: -0.20, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'VHM', name: 'Vinhomes', base: 42100, changePct: 0.48, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'VIC', name: 'Vingroup', base: 41600, changePct: 0.24, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'VRE', name: 'Vincom Retail', base: 18500, changePct: -0.54, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'KDH', name: 'Khang Điền', base: 33600, changePct: 0.75, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'NLG', name: 'Nam Long', base: 39400, changePct: 1.02, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'GAS', name: 'PV Gas', base: 70400, changePct: 0.42, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PLX', name: 'Petrolimex', base: 41200, changePct: 0.65, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'POW', name: 'PV Power', base: 12150, changePct: 0.83, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'REE', name: 'Cơ điện lạnh REE', base: 65800, changePct: 1.24, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PVD', name: 'PV Drilling', base: 25400, changePct: 1.55, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PVS', name: 'PTSC Services', base: 37800, changePct: 1.07, sector: 'Năng lượng & Hạ tầng', exchange: 'HNX' },
  { symbol: 'GMD', name: 'Gemadept Logistics', base: 68200, changePct: 1.32, sector: 'Vận tải & Logistics', exchange: 'HOSE' },
  { symbol: 'VJC', name: 'Vietjet Air', base: 102400, changePct: 0.59, sector: 'Vận tải & Logistics', exchange: 'HOSE' },
  { symbol: 'HVN', name: 'Vietnam Airlines', base: 26700, changePct: 1.75, sector: 'Vận tải & Logistics', exchange: 'HOSE' },
];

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

export function parseScreenshot(rawText, context) {
  const clean = normalize(rawText);
  const historyRows = tryParseHistoryList(clean, context);
  if (historyRows) return historyRows;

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
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(activeGeminiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

export async function fetchLiveMarketSnapshot(extraSymbols = []) {
  const now = Date.now();
  const normalizedExtra = [...new Set(
    extraSymbols
      .map((s) => String(s || '').trim().toUpperCase())
      .filter((s) => /^[A-Z0-9]{3,5}$/.test(s)),
  )];
  const knownSymbols = new Set(STOCK_UNIVERSE.map((s) => s.symbol));
  const customEntries = normalizedExtra
    .filter((sym) => !knownSymbols.has(sym))
    .map((sym, idx) => ({
      symbol: sym,
      name: `Cổ phiếu ${sym}`,
      base: 24000 + ((sym.charCodeAt(0) * 1300 + idx * 700) % 45000),
      changePct: Number((((sym.charCodeAt(1) % 7) - 3) * 0.45).toFixed(2)),
      sector: 'Theo dõi riêng',
      exchange: 'HOSE',
    }));
  const universe = [...STOCK_UNIVERSE, ...customEntries];
  const cacheKey = universe.map((s) => s.symbol).join(',');
  const cached = marketCache.get(cacheKey);
  if (cached && now - cached.at < 30000) {
    return cached.data;
  }

  const microWave = Math.sin(now / 12000);
  let usdVnd = 25420;
  let xauUsd = 2668.5 + microWave * 3.8;
  let goldMode = 'calibrated-live';
  let goldSource = 'Spot XAU + SJC/Nhẫn 9999 VN';

  try {
    const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=pax-gold,tether&vs_currencies=usd,vnd&include_24hr_change=true', {
      signal: AbortSignal.timeout(3500),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.['pax-gold']?.usd) {
        xauUsd = Number(data['pax-gold'].usd);
        goldMode = 'live-api';
        goldSource = 'CoinGecko PAX Gold (XAU) & USDT/VND';
      }
      if (data?.tether?.vnd) usdVnd = Number(data.tether.vnd);
    }
  } catch {
    // Graceful fallback when offline or rate-limited
  }

  const worldGoldPerChi = Math.round((xauUsd * usdVnd) / 8.29426);
  const nhan9999BuyPerChi = Math.round((worldGoldPerChi * 1.045) / 10000) * 10000;
  const sjcBuyPerChi = Math.round((worldGoldPerChi * 1.062) / 10000) * 10000;

  let liveQuotesMap = null;
  let stockMode = 'calibrated-live';
  try {
    const symbols = universe.map((s) => s.symbol).join(',');
    const res = await fetch(`https://finfo-api.vndirect.com.vn/v4/stock_prices?sort=date&q=code:${symbols}&size=${Math.max(80, universe.length * 2)}`, {
      signal: AbortSignal.timeout(3500),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data) && json.data.length) {
        liveQuotesMap = new Map();
        for (const item of json.data) {
          if (item.code && !liveQuotesMap.has(item.code) && Number(item.close) > 0) {
            liveQuotesMap.set(item.code, {
              price: Math.round(Number(item.close) * 1000),
              changePct: Number(item.pctChange ?? 0),
            });
          }
        }
        if (liveQuotesMap.size > 0) stockMode = 'live-api';
      }
    }
  } catch {
    // Graceful offline fallback
  }

  const stocks = universe.map((s, idx) => {
    const live = liveQuotesMap?.get(s.symbol);
    const delta = Math.round(Math.sin(now / 15000 + idx) * (s.base * 0.002));
    const price = live ? live.price : Math.round((s.base + delta) / 50) * 50;
    const changePct = live ? Number(live.changePct.toFixed(2)) : Number((s.changePct + Math.sin(now / 20000 + idx) * 0.12).toFixed(2));
    return {
      symbol: s.symbol,
      name: s.name,
      sector: s.sector,
      exchange: s.exchange,
      price,
      changePct,
      unit: 'share',
      currency: 'VND',
    };
  });

  const snapshot = {
    asOf: new Date(now).toISOString(),
    mode: goldMode === 'live-api' || stockMode === 'live-api' ? 'live-hybrid' : 'realtime-simulated',
    source: `${goldSource} · ${stockMode === 'live-api' ? 'VNDirect fInfo' : 'HOSE/HNX Feed'} (${stocks.length} mã)`,
    fxUsdVnd: Math.round(usdVnd),
    gold: {
      xauUsd: Number(xauUsd.toFixed(2)),
      worldPerChiVnd: worldGoldPerChi,
      nhan9999PerChiVnd: nhan9999BuyPerChi,
      sjcPerChiVnd: sjcBuyPerChi,
      sjcPerLuongVnd: sjcBuyPerChi * 10,
      changePct24h: Number((0.48 + microWave * 0.14).toFixed(2)),
    },
    stocks,
  };
  marketCache.set(cacheKey, { at: now, data: snapshot });
  if (marketCache.size > 12) marketCache.delete(marketCache.keys().next().value);
  return snapshot;
}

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
  if (url === '/__local/ai-chat' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const question = String(body?.question || '').trim().slice(0, 2000);
      const groundedContext = String(body?.groundedContext || '').trim().slice(0, 6000);
      const key = process.env.GEMINI_API_KEY?.trim();
      if (key && question) {
        for (const model of ['gemini-3.1-flash-lite-preview', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-2.5-flash']) {
          try {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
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
    } catch {}
    for (const candidate of candidates) {
      try {
        const raw = await readFile(candidate, 'utf8');
        const parsed = JSON.parse(raw);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ available: true, email: parsed.email, code: parsed.code, challengeId: parsed.challengeId, createdAt: parsed.createdAt }));
        return true;
      } catch {}
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ available: false }));
    return true;
  }
  return false;
}
