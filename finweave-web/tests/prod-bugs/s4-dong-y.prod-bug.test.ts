// S4 · Đồng ý xử lý dữ liệu và chính sách (N1, N2, L-B8). Tài liệu: docs/planning/sua-loi-production/S4-dong-y-va-chinh-sach.md
// Test ĐỎ khi lỗi còn, XANH khi đã sửa. Test có chữ "gác" là hành vi đang đúng, phải giữ xanh.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DemoEntryRoute } from '../../src/components/DemoEntryRoute';
import { allUiStrings, read, show, uiSourceFiles, extractStrings } from './ui-scan';

const demoHtml = () => renderToStaticMarkup(createElement(DemoEntryRoute, { onSessionReady() {} }));

function isChecked(html: string, testId: string): boolean {
  const tag = html.match(new RegExp(`<input[^>]*data-testid="${testId}"[^>]*>`))?.[0];
  if (!tag) throw Error(`Không thấy ô có data-testid="${testId}" trên màn Dùng thử`);
  return /\schecked(=""|\s|\/|>)/.test(tag);
}

describe('[S4][N1] Màn Dùng thử: ô đồng ý mặc định chưa tích (CON-L02, FR-PRIV-02 mục 2)', () => {
  const processing = [
    ['consent-transaction-analysis', 'Phân tích giao dịch bằng AI'],
    ['consent-ocr-receipts', 'Đọc hóa đơn (OCR)'],
    ['consent-personalized-advice', 'Cá nhân hóa tư vấn'],
  ] as const;
  for (const [id, label] of processing) {
    it(`[S4][N1] ô "${label}" chưa tích khi mở màn`, () => {
      expect(isChecked(demoHtml(), id), `Ô "${label}" đang TÍCH SẴN. CON-L02: ô tích sẵn không được tính là đồng ý.`).toBe(false);
    });
  }
  it('[S4][N1][gác] ô "Ghi âm giọng nói" chưa tích', () => {
    expect(isChecked(demoHtml(), 'consent-voice-recording')).toBe(false);
  });
  it('[S4][N1][gác] ô "Đủ 18 tuổi" chưa tích (CON-V03)', () => {
    expect(isChecked(demoHtml(), 'consent-age-18')).toBe(false);
  });
});

describe('[S4][L-B8] Chính sách theo NĐ 356/2025, không còn NĐ 13/2023', () => {
  it('[S4][L-B8] không còn chữ "13/2023" hay "Nghị định 13" trong chuỗi giao diện web', () => {
    const hits = allUiStrings().filter(s => /13\/2023|Nghị định 13(?![\d/])|NĐ 13(?![\d/])/.test(s.text));
    expect(hits, `Còn dẫn nghị định cũ ở:\n${show(hits)}`).toEqual([]);
  });
  it('[S4][L-B8] hộp chính sách ở trang đăng nhập/đăng ký dẫn NĐ 356/2025', () => {
    const src = read('finweave-web/src/components/AuthPolicyModal.tsx');
    expect(src, 'AuthPolicyModal.tsx không nhắc NĐ 356/2025').toMatch(/356\/2025/);
  });
  it('[S4][L-B8] hộp chính sách kê bên nhận dữ liệu (Google Gemini, Neon, Cloudflare) và việc chuyển dữ liệu ra nước ngoài', () => {
    const src = read('finweave-web/src/components/AuthPolicyModal.tsx');
    const missing = ['Gemini', 'Neon', 'Cloudflare'].filter(n => !src.includes(n));
    // Cho phép hộp dùng chung nguồn với DataProcessorsTable thay vì viết tay.
    const usesSharedTable = /DataProcessorsTable|PROCESSORS|processors/.test(src);
    expect(usesSharedTable || missing.length === 0, `Hộp chính sách không kê bên xử lý: thiếu ${missing.join(', ')}`).toBe(true);
    expect(src, 'Hộp chính sách không nói dữ liệu được chuyển ra nước ngoài').toMatch(/nước ngoài|ngoài Việt Nam|Hoa Kỳ|Singapore/);
  });
});

describe('[S4][N2] /me/privacy: khối "Đồng ý theo mục đích" phải có hiệu lực trên máy chủ (FR-PRIV-02 mục 3)', () => {
  it('[S4][N2] PrivacySections ghi đồng ý qua API máy chủ, không chỉ localStorage', () => {
    const src = read('finweave-web/src/components/PrivacySections.tsx');
    const callsServer = /syncBackendConsents|\/v2\/privacy\/consents|privacy-api/.test(src);
    expect(callsServer, 'togglePurpose chỉ ghi localStorage "fw.privacy.nd356_purposes.v1" rồi báo "có hiệu lực ngay" — máy chủ không biết gì').toBe(true);
  });
  it('[S4][N2] câu báo "có hiệu lực ngay" chỉ hiện sau khi máy chủ nhận', () => {
    const file = uiSourceFiles().find(f => f.replace(/\\/g, '/').endsWith('components/PrivacySections.tsx'))!;
    const src = read('finweave-web/src/components/PrivacySections.tsx');
    const notices = extractStrings(file).filter(s => /hiệu lực ngay/.test(s.text));
    // Có câu báo thì trong hàm phải có await/then tới API trước khi setNotice.
    const awaitsServer = /await\s+syncBackendConsents|syncBackendConsents\([^)]*\)\s*\.then/.test(src);
    expect(notices.length === 0 || awaitsServer, `Câu báo "${notices[0]?.text}" hiện ngay khi bấm, không chờ máy chủ`).toBe(true);
  });
});

// Quyết định 16/12/2026: đồng ý theo mục đích hỏi ở ConsentGate (lần đầu vào app), không ở trang đăng ký (FR-AUTH-01 đã sửa theo).
// ConsentGate chỉ chạy với backend thật nên bản giả lập của Playwright không thấy; kiểm ở mã nguồn.
describe('[S4][L-B7] Đồng ý theo mục đích ở ConsentGate (FR-AUTH-01, FR-PRIV-02)', () => {
  const gate = () => read('finweave-web/src/components/ConsentGate.tsx');
  it('[S4][L-B7] ConsentGate có đủ 6 mục đích của FR-PRIV-02, mỗi mục đích một ô', () => {
    for (const id of ['transaction_analysis', 'ocr_receipts', 'voice_recording', 'ai_memory', 'personalized_advice', 'analytics_per_user']) {
      expect(gate(), `ConsentGate thiếu mục đích "${id}"`).toMatch(new RegExp(`id:\\s*'${id}'`));
    }
  });
  it('[S4][L-B7] mọi ô của ConsentGate mặc định chưa tích, kể cả đủ 18 tuổi (CON-L02, CON-V03)', () => {
    expect(gate()).toMatch(/useState<ConsentPurpose\[\]>\(\[\]\)/);
    expect(gate()).toMatch(/\[adult,\s*setAdult\]\s*=\s*useState\(false\)/);
  });
  it('[S4][L-B7] App gắn ConsentGate cho mọi màn sau đăng nhập', () => {
    expect(read('finweave-web/src/app/App.tsx')).toMatch(/<ConsentGate\s*\/>/);
  });
});
