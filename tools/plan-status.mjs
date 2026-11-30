#!/usr/bin/env node
// Đếm tiến độ kế hoạch theo module (docs/planning/modules/*.md) và kiểm khớp với SRS (docs/requirements/fr/*.md).
// - Mỗi FR trong SRS phải có mặt đúng một lần trong bảng FR của các file module.
// - Mỗi thẻ "### Mxx-Tyy · …" phải có dòng "- Trạng thái: <ký hiệu>".
// Dùng: node tools/plan-status.mjs [--json]   (thoát 1 nếu thiếu, trùng FR hoặc thẻ thiếu trạng thái)
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const srsDir = join(root, 'docs/requirements/fr');
const modDir = join(root, 'docs/planning/modules');

const FR_MARKS = ['✅', '🟨', '⬜', '🔍', '→'];
const CARD_MARKS = ['✅', '🔵', '🟡', '⛔', '⬜'];

function srsIds() {
  const ids = [];
  for (const f of readdirSync(srsDir).filter(n => n.endsWith('.md')).sort()) {
    for (const line of readFileSync(join(srsDir, f), 'utf8').split(/\r?\n/)) {
      const h = /^### (FR-[A-Z0-9-]+?)\.?\s/.exec(line) ?? /^\|\s*(FR-[A-Z0-9-]+)\s*\|/.exec(line);
      if (h) ids.push(h[1]);
    }
  }
  return ids;
}

function parseModule(file) {
  const text = readFileSync(join(modDir, file), 'utf8');
  const frs = [];
  const cards = [];
  let card = null;
  for (const line of text.split(/\r?\n/)) {
    const row = /^\|\s*(FR-[A-Z0-9-]+)\s*\|[^|]*\|([^|]*)\|/.exec(line);
    if (row) {
      const mark = FR_MARKS.find(m => row[2].includes(m)) ?? '?';
      frs.push({ id: row[1], mark });
      continue;
    }
    const head = /^### (M\d{2}-T\d{2})\b/.exec(line);
    if (head) {
      card = { id: head[1], mark: '?' };
      cards.push(card);
      continue;
    }
    const st = /^- Trạng thái:\s*(.*)$/.exec(line);
    if (st && card && card.mark === '?') card.mark = CARD_MARKS.find(m => st[1].includes(m)) ?? '?';
  }
  return { module: file.replace(/\.md$/, ''), frs, cards };
}

const modules = readdirSync(modDir).filter(n => /^M\d{2}-.*\.md$/.test(n)).sort().map(parseModule);
const required = srsIds();
const seen = new Map();
for (const m of modules) for (const fr of m.frs) seen.set(fr.id, [...(seen.get(fr.id) ?? []), m.module]);

const missing = required.filter(id => !seen.has(id));
const duplicated = [...seen].filter(([, where]) => where.length > 1).map(([id, where]) => `${id} (${where.join(', ')})`);
const unknown = [...seen.keys()].filter(id => !required.includes(id));
const cardsWithoutStatus = modules.flatMap(m => m.cards.filter(c => c.mark === '?').map(c => c.id));
const count = (items, marks) => Object.fromEntries(marks.map(k => [k, items.filter(i => i.mark === k).length]).filter(([, n]) => n > 0));

const summary = {
  srsFr: required.length,
  modules: modules.map(m => ({ module: m.module, fr: m.frs.length, frStatus: count(m.frs, FR_MARKS), cards: m.cards.length, cardStatus: count(m.cards, CARD_MARKS) })),
  totals: { frStatus: count(modules.flatMap(m => m.frs), FR_MARKS), cardStatus: count(modules.flatMap(m => m.cards), CARD_MARKS) },
  problems: { missing, duplicated, unknown, cardsWithoutStatus },
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  const fmt = o => Object.entries(o).map(([k, n]) => `${k} ${n}`).join(' · ') || '—';
  console.log(`SRS: ${summary.srsFr} FR`);
  for (const m of summary.modules) console.log(`${m.module.padEnd(28)} FR ${String(m.fr).padStart(2)}: ${fmt(m.frStatus).padEnd(28)} | thẻ ${String(m.cards).padStart(2)}: ${fmt(m.cardStatus)}`);
  console.log(`Tổng FR: ${fmt(summary.totals.frStatus)} | Tổng thẻ: ${fmt(summary.totals.cardStatus)}`);
  for (const [k, v] of Object.entries(summary.problems)) if (v.length) console.log(`LỖI ${k}: ${v.join(', ')}`);
}
const bad = missing.length + duplicated.length + unknown.length + cardsWithoutStatus.length;
process.exitCode = bad ? 1 : 0;
