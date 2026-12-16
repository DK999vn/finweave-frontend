// Quét chuỗi hiện lên giao diện trong mã nguồn web và landing.
// Không dùng công cụ CI tools/check-glossary-ui.mjs: chính công cụ đó đang thiếu từ (S6 §2.1), test phải độc lập với nó.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
export const REPO = resolve(WEB, '..');

export const read = (relFromRepo: string) => readFileSync(join(REPO, relFromRepo), 'utf8');
export const rel = (abs: string) => relative(REPO, abs).replace(/\\/g, '/');

/** Thư mục giao diện người dùng. Bỏ src/design (trang cho lập trình viên, glossary §8 cho phép), mocks, contracts, native. */
export const UI_DIRS = ['src/app', 'src/components', 'src/features', 'src/domain', 'src/services'];

export function walk(dirAbs: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dirAbs)) {
    const p = join(dirAbs, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, exts));
    else if (exts.some(e => name.endsWith(e)) && !name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

export function uiSourceFiles(): string[] {
  return UI_DIRS.flatMap(d => walk(join(WEB, d), ['.ts', '.tsx']));
}

export interface UiString {
  file: string;
  line: number;
  text: string;
  /** jsx: chữ nằm giữa thẻ JSX/HTML (chắc chắn hiện ra); literal: chuỗi trong code. */
  kind: 'jsx' | 'literal';
}

const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
export const hasVietnamese = (s: string) => VI.test(s);

/** Tách chuỗi và chữ JSX khỏi file TS/TSX; bỏ chú thích. Bộ tách đơn giản, đủ cho mã giao diện. */
export function extractStrings(fileAbs: string): UiString[] {
  const src = readFileSync(fileAbs, 'utf8');
  const file = rel(fileAbs);
  const out: UiString[] = [];
  let i = 0;
  let line = 1;
  let jsxStart = -1;
  let jsxLine = 1;
  const flushJsx = (end: number) => {
    if (jsxStart < 0) return;
    const text = src.slice(jsxStart, end).replace(/\s+/g, ' ').trim();
    jsxStart = -1;
    if (text && /\p{L}/u.test(text) && !/&&|\|\||[;=(){}]/.test(text)) out.push({ file, line: jsxLine, text, kind: 'jsx' });
  };
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '\n') line++;
    if (c === '/' && n === '/') {
      flushJsx(i);
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') {
      flushJsx(i);
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      flushJsx(i);
      const startLine = line;
      let j = i + 1;
      let buf = '';
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') {
          buf += src[j + 1] ?? '';
          j += 2;
          continue;
        }
        if (src[j] === '\n') {
          line++;
          if (c !== '`') break;
        }
        buf += src[j];
        j++;
      }
      out.push({ file, line: startLine, text: buf, kind: 'literal' });
      i = j + 1;
      continue;
    }
    if (c === '>') {
      flushJsx(i);
      jsxStart = i + 1;
      jsxLine = line;
    } else if (c === '<' || c === '{' || c === '}') {
      flushJsx(i);
    }
    i++;
  }
  return out;
}

/** Chữ hiện ra của landing/index.html: nội dung thẻ và các thuộc tính alt, title, aria-label, content. */
export function landingHtmlStrings(): UiString[] {
  const file = 'finweave-web/landing/index.html';
  const html = read(file)
    .replace(/<script[\s\S]*?<\/script>/g, m => m.replace(/[^\n]/g, ' '))
    .replace(/<style[\s\S]*?<\/style>/g, m => m.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '));
  const out: UiString[] = [];
  html.split('\n').forEach((l, idx) => {
    for (const m of l.matchAll(/(?:alt|title|aria-label|content)="([^"]*)"/g)) {
      if (/\p{L}/u.test(m[1])) out.push({ file, line: idx + 1, text: m[1], kind: 'jsx' });
    }
    const text = l.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (text && /\p{L}/u.test(text)) out.push({ file, line: idx + 1, text, kind: 'jsx' });
  });
  return out;
}

export function landingScriptStrings(): UiString[] {
  return walk(join(WEB, 'landing'), ['.ts']).flatMap(extractStrings);
}

/** Toàn bộ chuỗi giao diện: web (src) và landing. */
export function allUiStrings(): UiString[] {
  return [...uiSourceFiles().flatMap(extractStrings), ...landingHtmlStrings(), ...landingScriptStrings()];
}

/** Chuỗi chắc chắn là chữ cho người đọc: chữ JSX/HTML, hoặc chuỗi trong code có dấu tiếng Việt. */
export const isHumanText = (s: UiString) => s.kind === 'jsx' || hasVietnamese(s.text);

/** Từ đứng riêng (không dính chữ cái hay số khác), không phân biệt hoa thường. */
export function wordRegex(term: string): RegExp {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}_])${esc}(?![\\p{L}\\p{N}_])`, 'iu');
}

/** Bảng §8 của glossary: cột trái, tách theo dấu phẩy, bỏ phần ghi chú trong ngoặc. */
export function glossaryBannedTerms(): { term: string; standaloneOnly: boolean }[] {
  const md = read('docs/domain/glossary.md');
  const sec = md.split(/^## 8\./m)[1]?.split(/^## 9\./m)[0] ?? '';
  const terms: { term: string; standaloneOnly: boolean }[] = [];
  for (const row of sec.split('\n')) {
    const m = row.match(/^\|\s*([^|]+?)\s*\|/);
    if (!m || /^-+$/.test(m[1]) || m[1] === 'Không dùng') continue;
    const standaloneOnly = /đứng một mình/.test(m[1]);
    for (const t of m[1].replace(/\(.*?\)/g, '').split(',')) {
      const term = t.trim();
      if (term) terms.push({ term, standaloneOnly });
    }
  }
  return terms;
}

export const show = (hits: UiString[], max = 12) =>
  hits
    .slice(0, max)
    .map(h => `  ${h.file}:${h.line} «${h.text.slice(0, 110)}»`)
    .join('\n') + (hits.length > max ? `\n  … và ${hits.length - max} chỗ khác` : '');
