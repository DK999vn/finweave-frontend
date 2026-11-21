import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { recognizeScreenshot, selectOcrText } from '../src/runtime/screenshot-ocr.ts';
import { parseScreenshot } from '../src/runtime/screenshot-parser.ts';

const execFileAsync = promisify(execFile);
const sampleDir = resolve(process.cwd(), '../../Mẫu OCR và Plan&Aim Function');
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
];

test('OCR + parser succeeds across all 9 real sample images (TPBank, ZaloPay, rotated FujiMart)', async (t) => {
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
