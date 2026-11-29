import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_UI_TERMS = [
  { term: 'Sandbox', pattern: /\bSandbox\b/, suggestion: 'Dữ liệu mẫu / Dùng thử với dữ liệu mẫu' },
  { term: 'Safe-to-Spend', pattern: /\bSafe-to-Spend\b/, suggestion: 'Tiêu được / Tiêu được hôm nay' },
  { term: 'Privacy Mask', pattern: /\bPrivacy Mask\b/, suggestion: 'Ẩn số tiền' },
  { term: 'Weekly Recap', pattern: /\bWeekly Recap\b/, suggestion: 'Bản tin tuần' },
  { term: 'ActionProposal', pattern: /\bActionProposal\b/, suggestion: 'Đề xuất của Trợ lý' },
  { term: 'Tool Card', pattern: /\bTool Card\b/, suggestion: 'Đề xuất của Trợ lý' },
  { term: 'Review case', pattern: /\bReview case\b/, suggestion: 'Cần bạn xem' },
  { term: 'entry group', pattern: /\bentry group\b/, suggestion: 'Giao dịch' },
];

const EXCLUDED_FILES = new Set(['Design.tsx', 'DesignPage.tsx']);

function walkTsx(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTsx(full, out);
    else if (ent.name.endsWith('.tsx') && !EXCLUDED_FILES.has(ent.name)) out.push(full);
  }
  return out;
}

function stripNonUiSyntax(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('import ') || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return '';
  }
  // Remove inline comments, URL paths (e.g. /v2/demo/sandbox), and type annotations / internal code identifiers
  return line
    .replace(/\/\/.*$/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/v2\/[A-Za-z0-9_/-]+/g, '')
    .replace(/\?demo=[a-z]+/gi, '');
}

const args = process.argv.slice(2);
const dirArgIdx = args.indexOf('--dir');
const repoRoot = path.resolve(import.meta.dirname, '..');

const dirs =
  dirArgIdx >= 0 && args[dirArgIdx + 1]
    ? [path.resolve(args[dirArgIdx + 1])]
    : [
        path.join(repoRoot, 'finweave-web', 'src', 'features'),
        path.join(repoRoot, 'finweave-web', 'src', 'components'),
        path.join(repoRoot, 'finweave-web', 'src', 'app'),
      ];

const files = dirs.flatMap(d => walkTsx(d));
const violations = [];

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const cleaned = stripNonUiSyntax(lines[i]);
    if (!cleaned) continue;
    for (const rule of FORBIDDEN_UI_TERMS) {
      if (rule.pattern.test(cleaned)) {
        violations.push({
          file: path.relative(repoRoot, file).replace(/\\/g, '/'),
          line: i + 1,
          term: rule.term,
          suggestion: rule.suggestion,
          snippet: lines[i].trim().slice(0, 140),
        });
      }
    }
  }
}

const report = {
  ok: violations.length === 0,
  scannedFiles: files.length,
  violationCount: violations.length,
  violations,
};
console.log(JSON.stringify(report, null, 2));
if (!report.ok) {
  process.exit(1);
}
