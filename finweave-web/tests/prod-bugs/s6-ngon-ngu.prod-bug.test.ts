// S6 · Ngôn ngữ giao diện (L-A8, L-B6, L-C3, L-C4, L-C7). Tài liệu: docs/planning/sua-loi-production/S6-ngon-ngu-giao-dien.md
// Danh sách từ cấm đọc thẳng từ docs/domain/glossary.md §8, nên glossary thêm từ thì test tự thêm theo.
import { describe, expect, it } from 'vitest';
import { allUiStrings, glossaryBannedTerms, isHumanText, read, show, uiSourceFiles, wordRegex, rel, REPO } from './ui-scan';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const STRINGS = allUiStrings();
const HUMAN = STRINGS.filter(isHumanText);

describe('[S6] Không có từ cấm của glossary §8 trong chuỗi giao diện (web + landing)', () => {
  const terms = glossaryBannedTerms();
  it('[S6][gác] đọc được bảng §8 của glossary (ít nhất 15 từ)', () => {
    expect(terms.length).toBeGreaterThanOrEqual(15);
  });
  for (const { term, standaloneOnly } of terms) {
    it(`[S6] từ cấm "${term}"`, () => {
      const re = wordRegex(term);
      let hits = HUMAN.filter(s => re.test(s.text));
      if (standaloneOnly) hits = hits.filter(s => !/vân tay|khuôn mặt/i.test(s.text));
      expect(hits, `"${term}" hiện ra giao diện ở:\n${show(hits)}`).toEqual([]);
    });
  }
});

describe('[S6][L-A8][L-C7] Không có thuật ngữ kỹ thuật tiếng Anh đã thấy trên production', () => {
  // Các chữ ở S6 §2.2, thấy trên màn Trợ lý, /me/privacy, thanh bên.
  const JARGON = [
    'Text-to-SQL', 'Zero-Hallucination', 'Price-Creep', 'Cashflow', 'Đốt tiền BQ', 'P10/P50/P90',
    'Xác nhận thực thi hàm hệ thống', 'Cơ sở dữ liệu', 'Sổ kép',
    'AES-256-GCM', 'FORCE RLS', 'Data Lineage', 'Health Score', 'Open Banking', 'PSD2', 'PersonalDataPort', 'Crypto-shredding',
  ];
  for (const j of JARGON) {
    it(`[S6] không hiện "${j}"`, () => {
      const hits = STRINGS.filter(s => s.text.includes(j) && !/^\.{1,2}\//.test(s.text)); // bỏ đường dẫn import
      expect(hits, `"${j}" hiện ra giao diện ở:\n${show(hits)}`).toEqual([]);
    });
  }
});

describe('[S6][L-C7] Mức quyền AI của máy chủ đều có nhãn tiếng Việt trên /me/privacy', () => {
  const backend = read('finweave-backend/src/runtime/ai-pii-shield.ts');
  const modes = [...(backend.match(/export type AiPermissionMode\s*=([^;]+);/)?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map(m => m[1]);
  const privacy = read('finweave-web/src/features/PrivacyCenter.tsx');
  const labels = privacy.match(/AI_TIER_LABELS[^=]*=\s*\{([^}]*)\}/)?.[1] ?? '';
  it('[S6][gác] đọc được danh sách mức quyền của backend', () => {
    expect(modes.length).toBeGreaterThanOrEqual(3);
  });
  for (const mode of modes) {
    it(`[S6][L-C7] mức "${mode}" có nhãn (không in mã thô "Quyền AI: ${mode}")`, () => {
      expect(new RegExp(`\\b${mode}\\s*:`).test(labels), `AI_TIER_LABELS trong PrivacyCenter.tsx không có khóa "${mode}" → giao diện in "${mode}"`).toBe(true);
    });
  }
});

// Dòng đã tự đổi dấu chấm sang dấu phẩy thì không tính.
const COMMA_FIX = /\.replace\(\s*(['"])\.\1\s*,\s*(['"]),\2\s*\)|\.replace\(\/\\\.\//;

describe('[S6][L-C4] Phần trăm dùng dấu phẩy thập phân ("74,3%"), không ghép toFixed với "%"', () => {
  it('[S6][L-C4] không còn mẫu toFixed(n) nối thẳng "%" trong mã giao diện', () => {
    const hits = uiSourceFiles().flatMap(f =>
      readFileSync(f, 'utf8')
        .split('\n')
        .flatMap((l, i) => (/toFixed\(\d\)\s*(\}\s*%|\+\s*['"`]\s*%)/.test(l) && !COMMA_FIX.test(l) ? [{ file: rel(f), line: i + 1, text: l.trim(), kind: 'literal' as const }] : [])),
    );
    expect(hits, `Phần trăm ra dấu chấm thập phân ở:\n${show(hits)}`).toEqual([]);
  });
  it('[S6][L-C4] backend không dựng chuỗi phần trăm dấu chấm (toFixed rồi "%") cho câu trả lời', () => {
    const dir = join(REPO, 'finweave-backend/src/runtime');
    const lines = readdirSync(dir)
      .filter(f => f.endsWith('.ts'))
      .flatMap(f =>
        readFileSync(join(dir, f), 'utf8')
          .split('\n')
          .flatMap((l, i) => (/toFixed\(\d\)[^\n]*%/.test(l) && !COMMA_FIX.test(l) ? [`  ${f}:${i + 1} ${l.trim().slice(0, 120)}`] : [])),
      );
    expect(lines, `Backend in phần trăm dấu chấm:\n${lines.slice(0, 12).join('\n')}`).toEqual([]);
  });
  it('[S6][L-C4][gác] bảng phân tích chi tiêu (ai-analytics.ts) đã dùng dấu phẩy', () => {
    expect(read('finweave-backend/src/runtime/ai-analytics.ts')).toMatch(COMMA_FIX);
  });
});

// L-C3 ("manual-owner" hiện thẳng): Home.tsx đã có nhãn "Giá bạn khai báo" nên không kiểm tĩnh được chỗ lọt;
// kiểm trên trang đã dựng ở giao-dien.prod-bug.spec.ts.

describe('[S6] Công cụ CI kiểm thuật ngữ phải đủ từ của glossary §8 (S6 §2.1)', () => {
  const tool = read('tools/check-glossary-ui.mjs');
  for (const { term } of glossaryBannedTerms()) {
    it(`[S6] tools/check-glossary-ui.mjs có kiểm "${term}"`, () => {
      expect(tool.toLowerCase().includes(term.toLowerCase()), `Công cụ CI không có "${term}" nên chữ này qua được cổng CI`).toBe(true);
    });
  }
  it('[S6] công cụ CI quét cả landing', () => {
    expect(tool, 'Công cụ chỉ quét src/features, components, app; không quét landing/').toMatch(/landing/);
  });
});
