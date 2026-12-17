import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { recognizeScreenshot, selectOcrText, hasCorruptedVietnameseOcr } from '../src/runtime/screenshot-ocr.ts';
import { cleanRetailItemName } from '../src/runtime/screenshot-fields.ts';
import { parseScreenshot } from '../src/runtime/screenshot-parser.ts';

const execFileAsync = promisify(execFile);
// Thư mục ảnh mẫu nằm ngoài repo (ảnh thật, không commit). Tìm ở các thư mục cha để chạy được cả trong git worktree.
const SAMPLE_FOLDER = 'Mẫu OCR và Plan&Aim Function';
const sampleDir =
  process.env.FW_OCR_SAMPLES_DIR ??
  [2, 3, 4, 5, 6].map((up) => resolve(process.cwd(), '../'.repeat(up), SAMPLE_FOLDER)).find((p) => existsSync(p)) ??
  resolve(process.cwd(), '../..', SAMPLE_FOLDER);
const psScript = resolve(process.cwd(), 'scripts/recognize-screenshot.ps1');

const SAMPLE_EXPECTATIONS: {
  file: string;
  minRows: number;
  check: (rows: ReturnType<typeof parseScreenshot>) => void;
}[] = [
  {
    file: 'Mẫu Ảnh Hóa đơn siêu thị Fujimart01.jpg',
    minRows: 1,
    check: (rows) => {
      assert.equal(rows[0].kind, 'expense');
      assert.equal(rows[0].amount, '106500');
      assert.equal(rows[0].date, '2026-11-21');
      assert.match(rows[0].description, /FujiMart/i);
    },
  },
  {
    file: 'Mẫu Ảnh Hóa đơn siêu thị Fujimart02.jpg',
    minRows: 1,
    check: (rows) => {
      assert.equal(rows[0].kind, 'expense');
      assert.equal(rows[0].amount, '106500');
      assert.equal(rows[0].date, '2026-11-21');
      assert.match(rows[0].description, /FujiMart/i);
    },
  },
  {
    file: 'Mẫu Ảnh Hóa đơn siêu thị Fujimart03.jpg',
    minRows: 1,
    check: (rows) => {
      assert.equal(rows[0].kind, 'expense');
      assert.equal(rows[0].amount, '106500');
      assert.equal(rows[0].date, '2026-11-21');
      assert.match(rows[0].description, /FujiMart/i);
    },
  },
  {
    file: 'Mẫu Ảnh chụp màn hình TPBank01.jpg',
    minRows: 5,
    check: (rows) => {
      assert(rows.every((r) => Number(r.amount) > 0 && r.date && r.kind !== 'unknown'));
      assert(rows.every((r) => !r.warnings.some((w) => w.startsWith('BLOCKED'))));
    },
  },
  {
    file: 'Mẫu Ảnh chụp màn hình TPBank02.jpg',
    minRows: 5,
    check: (rows) => {
      assert(rows.every((r) => Number(r.amount) > 0 && r.date && r.kind !== 'unknown'));
      assert(rows.every((r) => !r.bank || r.bank === 'TPBank'));
    },
  },
  {
    file: 'Mẫu Ảnh chụp màn hình TPBank03.jpg',
    minRows: 5,
    check: (rows) => {
      assert(rows.every((r) => Number(r.amount) > 0 && r.date && r.kind !== 'unknown'));
    },
  },
  {
    file: 'Mẫu Ảnh chụp màn hình Zalopay01.jpg',
    minRows: 5,
    check: (rows) => {
      assert(rows.every((r) => Number(r.amount) > 0 && r.date && r.kind !== 'unknown'));
    },
  },
  {
    file: 'Mẫu Ảnh chụp màn hình Zalopay02.jpg',
    minRows: 5,
    check: (rows) => {
      assert(rows.every((r) => Number(r.amount) > 0 && r.date && r.kind !== 'unknown'));
      assert(rows.every((r) => !/Dan\s*to\s*100000/i.test(r.description)));
    },
  },
  {
    file: 'Mẫu Ảnh chụp màn hình Zalopay03.jpg',
    minRows: 5,
    check: (rows) => {
      assert(rows.every((r) => Number(r.amount) > 0 && r.date && r.kind !== 'unknown'));
      assert(rows.every((r) => !/Dan\s*to\s*100000/i.test(r.description)));
    },
  },
  // Mẫu thêm ngày 30/11/2026. So với ảnh: số tiền, tiền vào/ra, ngày.
  {
    file: 'Mẫu BIDV 1.jpg',
    minRows: 6,
    check: (rows) => {
      assert.deepEqual(rows.map((r) => `${r.kind} ${r.amount} ${r.date}`), [
        'income 118 2026-11-28', 'income 5000 2026-11-26', 'expense 271000 2026-11-24',
        'expense 25000 2026-11-23', 'expense 55000 2026-11-23', 'expense 104000 2026-11-23',
      ]);
    },
  },
  {
    file: 'Mẫu OCB 1.jpg',
    minRows: 8,
    check: (rows) => {
      assert.deepEqual(rows.map((r) => `${r.kind} ${r.amount} ${r.date}`), [
        'expense 20000 2026-11-26', 'expense 5000 2026-11-26', 'expense 10000 2026-11-26',
        'expense 30000 2026-11-25', 'expense 35000 2026-11-25', 'expense 5000 2026-11-25', 'expense 225000 2026-11-25',
        'expense 48000 2026-11-24',
      ]);
    },
  },
  {
    file: 'Mẫu OCB 2.jpg',
    minRows: 8,
    check: (rows) => {
      assert.deepEqual(rows.map((r) => `${r.kind} ${r.amount} ${r.date}`), [
        'expense 30000 2026-11-27', 'expense 25000 2026-11-27', 'expense 10000 2026-11-27', 'expense 100000 2026-11-27',
        'expense 35000 2026-11-26', 'expense 5000 2026-11-26', 'expense 20000 2026-11-26', 'expense 20000 2026-11-26',
      ]);
    },
  },
  {
    file: 'Mẫu MoMo.jpg',
    minRows: 5,
    check: (rows) => {
      assert.deepEqual(rows.map((r) => `${r.kind} ${r.amount} ${r.date}`), [
        'expense 22300 2026-11-28', 'income 10000 2026-11-27', 'expense 20000 2026-11-27',
        'income 20000 2026-11-27', 'income 100000 2026-11-27',
      ]);
    },
  },
];

test('OCR + parser succeeds across all 13 real sample images (TPBank, ZaloPay, rotated FujiMart, BIDV, OCB, MoMo)', async (t) => {
  if (!existsSync(sampleDir) || process.platform !== 'win32') {
    t.skip('Mẫu OCR folder or Windows OCR runtime not available on this host');
    return;
  }

  for (const spec of SAMPLE_EXPECTATIONS) {
    const filePath = resolve(sampleDir, spec.file);
    assert(existsSync(filePath), `Missing sample file: ${filePath}`);
    const statBytes = readFileSync(filePath);
    let rows: ReturnType<typeof parseScreenshot>;

    if (statBytes.length <= 160 * 1024) {
      const ocr = await recognizeScreenshot(statBytes);
      rows = parseScreenshot(ocr.text, { startDate: '2026-01-01', endDate: '2026-12-31' });
    } else {
      const res = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psScript, '-ImagePath', filePath],
        { windowsHide: true, timeout: 35000, maxBuffer: 256 * 1024, encoding: 'utf8' },
      );
      const parsed = JSON.parse(res.stdout.replace(/^\uFEFF/, ''));
      const sel = selectOcrText([parsed.text, ...(parsed.alternatives ?? [])]);
      rows = parseScreenshot(sel.text, { startDate: '2026-01-01', endDate: '2026-12-31' });
    }

    assert(
      rows.length >= spec.minRows,
      `${spec.file}: expected >= ${spec.minRows} rows, got ${rows.length}: ${JSON.stringify(rows)}`,
    );
    spec.check(rows);
  }
});

test('cleanRetailItemName and hasCorruptedVietnameseOcr repair FujiMart Windows OCR Nordic artifacts and trailing numbers', () => {
  const dirtyItems = [
    'Lavie+Ki6rn Nddc khoång chai 5L',
    'Vietcoco Nudc dita tutai höp 330ml',
    'FJM Trå thåi',
    'COOL AIR KCS boc hd khuynh diep',
    'FJM Trå bi dao suang såo hqt chia',
    'quy nhån socola 1059',
  ];
  assert.equal(hasCorruptedVietnameseOcr(dirtyItems.join(', ')), true);
  const cleaned = dirtyItems.map(cleanRetailItemName);
  assert.deepEqual(cleaned, [
    'Lavie+Kiềm Nước khoáng chai 5L',
    'Vietcoco Nước dừa tươi hộp 330ml',
    'FJM Trà thái',
    'COOL AIR KCS bạc hà khuynh diệp',
    'FJM Trà bí đao sương sáo hạt chia',
    'Bánh quy nhân socola',
  ]);
  assert.equal(hasCorruptedVietnameseOcr(cleaned.join(', ')), false);

  const syntheticReceipt = [
    'SIÊU THỊ FUJIMART',
    'PHIẾU TÍNH TIỀN',
    'Ngày hóa đơn: 21/11/2026 17:45',
    'Số GD: FJM20261121001',
    ...dirtyItems.map((item, i) => `${100001 + i} ${item}`),
    'Tổng cộng: 106.500 VND',
    'VnPay: 106.500 VND',
  ].join('\n');
  const rows = parseScreenshot(syntheticReceipt, { startDate: '2026-01-01', endDate: '2026-12-31' });
  assert.equal(rows[0].amount, '106500');
  assert.match(rows[0].description, /Lavie\+Kiềm Nước khoáng chai 5L/);
  assert.match(rows[0].description, /Bánh quy nhân socola/);
  assert.doesNotMatch(rows[0].description, /1059|[åö]/);
});
