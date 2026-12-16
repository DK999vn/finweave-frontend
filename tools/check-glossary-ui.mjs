import fs from 'node:fs';
import path from 'node:path';

/**
 * Thuật ngữ kỹ thuật / tiếng Anh không được hiện nguyên văn trên UI cho người dùng cuối
 * (docs/domain/glossary.md §8).
 */
const FORBIDDEN_UI_TERMS = [
  { term: 'Sandbox', pattern: /\bSandbox\b/i, strictOnAnyString: true, suggestion: 'Dữ liệu mẫu / Dùng thử với dữ liệu mẫu' },
  { term: 'OTP', pattern: /\bOTP\b/, strictOnAnyString: true, suggestion: 'Mã xác nhận' },
  { term: 'Passkey', pattern: /\bPasskey\b/i, strictOnAnyString: true, suggestion: 'Đăng nhập bằng vân tay hoặc khuôn mặt' },
  { term: 'Safe-to-Spend', pattern: /\bSafe-to-Spend\b/i, strictOnAnyString: true, suggestion: 'Tiêu được / Tiêu được hôm nay' },
  { term: 'Privacy Mask', pattern: /\bPrivacy Mask\b/i, strictOnAnyString: true, suggestion: 'Ẩn số tiền' },
  { term: 'Weekly Recap', pattern: /\bWeekly Recap\b/i, strictOnAnyString: true, suggestion: 'Bản tin tuần' },
  { term: 'ActionProposal', pattern: /\bActionProposal\b/, strictOnAnyString: true, suggestion: 'Đề xuất của Trợ lý' },
  { term: 'Tool Card', pattern: /\bTool Card\b/i, strictOnAnyString: true, suggestion: 'Đề xuất của Trợ lý' },
  { term: 'Review case', pattern: /\bReview case\b/i, strictOnAnyString: true, suggestion: 'Cần bạn xem' },
  { term: 'Bút toán', pattern: /\bbút toán\b/i, strictOnAnyString: false, suggestion: 'Giao dịch / Ghi chép' },
  { term: 'entry group', pattern: /\bentry group\b/i, strictOnAnyString: true, suggestion: 'Giao dịch' },
  { term: 'SQL', pattern: /\bSQL\b/, strictOnAnyString: true, suggestion: 'Đối chiếu trực tiếp từ sổ' },
  { term: 'vector', pattern: /\bvector\b/i, strictOnAnyString: false, suggestion: 'Ngữ cảnh / Ký ức / Ghi nhớ' },
  { term: 'token', pattern: /\btoken\b/i, strictOnAnyString: false, suggestion: 'Số ký tự / Mã phiên' },
  { term: 'RAG', pattern: /\bRAG\b/, strictOnAnyString: true, suggestion: 'Tìm từ sổ của bạn' },
  { term: 'LLM', pattern: /\bLLM\b/, strictOnAnyString: true, suggestion: 'Trợ lý AI' },
  { term: 'Workspace', pattern: /\bWorkspace\b/i, strictOnAnyString: false, suggestion: 'Không gian dữ liệu của bạn' },
  { term: 'Runway', pattern: /\bRunway\b/i, strictOnAnyString: false, suggestion: 'Số ngày còn đủ chi' },
];

const EXCLUDED_FILES = new Set(['Design.tsx', 'DesignPage.tsx']);
const ALLOWED_EXTS = new Set(['.tsx', '.ts', '.html']);
const HAS_VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ₫]/;

function walkUiFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkUiFiles(full, out);
    else if (ALLOWED_EXTS.has(path.extname(ent.name)) && !EXCLUDED_FILES.has(ent.name)) out.push(full);
  }
  return out;
}

function stripNonUiSyntax(line) {
  const trimmed = line.trim();
  if (
    !trimmed ||
    trimmed.startsWith('import ') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('*')
  ) {
    return '';
  }
  return line
    .replace(/\/\/.*$/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/v2\/[A-Za-z0-9_/-]+/g, '')
    .replace(/\?demo=[a-z]+/gi, '');
}

function extractUiFragments(filePath, content) {
  const fragments = [];
  if (filePath.endsWith('.html')) {
    const body = content
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ');
    const lines = body.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const stripped = lines[i].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (stripped) fragments.push({ line: i + 1, text: stripped, isHuman: true, isStrictEligible: true });
      const attrRe = /\b(?:title|placeholder|aria-label|alt)="([^"]+)"/g;
      let am;
      while ((am = attrRe.exec(lines[i])) !== null) {
        fragments.push({ line: i + 1, text: am[1], isHuman: true, isStrictEligible: true });
      }
    }
    return fragments;
  }

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const cleaned = stripNonUiSyntax(lines[i]);
    if (!cleaned) continue;
    // Extract JSX text between tags: >text<
    const jsxRe = />([^<>{}]+)</g;
    let jm;
    while ((jm = jsxRe.exec(cleaned)) !== null) {
      const text = jm[1].trim();
      if (text) fragments.push({ line: i + 1, text, isHuman: true, isStrictEligible: true });
    }
    // Extract string and template literals (stripping ${...} expressions)
    const strRe = /'([^'\\]*(?:\\.[^'\\]*)*)'|"([^"\\]*(?:\\.[^"\\]*)*)"|`([^`\\]*(?:\\.[^`\\]*)*)`/g;
    let sm;
    while ((sm = strRe.exec(cleaned)) !== null) {
      const raw = sm[1] ?? sm[2] ?? sm[3] ?? '';
      const text = raw.replace(/\$\{[^}]*\}/g, ' ').trim();
      if (!text) continue;
      if (text.startsWith('/') || text.startsWith('http://') || text.startsWith('https://')) continue;
      const isHuman = HAS_VIETNAMESE.test(text);
      const isStrictEligible = isHuman || /\s/.test(text);
      fragments.push({ line: i + 1, text, isHuman, isStrictEligible });
    }
  }
  return fragments;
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
        path.join(repoRoot, 'finweave-web', 'src', 'domain'),
        path.join(repoRoot, 'finweave-web', 'src', 'services'),
        path.join(repoRoot, 'finweave-web', 'landing'),
      ];

const files = dirs.flatMap((d) => walkUiFiles(d));
const violations = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const fragments = extractUiFragments(file, content);
  for (const frag of fragments) {
    for (const rule of FORBIDDEN_UI_TERMS) {
      if (rule.strictOnAnyString ? !frag.isStrictEligible : !frag.isHuman) continue;
      if (rule.pattern.test(frag.text)) {
        violations.push({
          file: path.relative(repoRoot, file).replace(/\\/g, '/'),
          line: frag.line,
          term: rule.term,
          suggestion: rule.suggestion,
          snippet: frag.text.slice(0, 140),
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
