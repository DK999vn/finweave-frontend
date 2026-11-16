import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

if (!fs.existsSync(outDir1)) fs.mkdirSync(outDir1, { recursive: true });
if (!fs.existsSync(outDir2)) fs.mkdirSync(outDir2, { recursive: true });

console.log('Generating 6 Architecture Diagrams...');

// Helper functions for SVG generation
function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// -------------------------------------------------------------
// DIAGRAM 1: System Context Diagram (DFD Level 0)
// -------------------------------------------------------------
function buildDiagram1() {
  const width = 1600;
  const height = 1200;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#f8fafc; font-family:'Segoe UI',Roboto,Helvetica,sans-serif;">
  <defs>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#0f172a" flood-opacity="0.08"/>
    </filter>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="0" stdDeviation="16" flood-color="#0284c7" flood-opacity="0.25"/>
    </filter>
    <marker id="arrow" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto">
      <path d="M0,0 L10,4 L0,8 Z" fill="#0284c7"/>
    </marker>
    <marker id="arrow-green" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto">
      <path d="M0,0 L10,4 L0,8 Z" fill="#059669"/>
    </marker>
    <marker id="arrow-purple" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto">
      <path d="M0,0 L10,4 L0,8 Z" fill="#7c3aed"/>
    </marker>
    <marker id="arrow-slate" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto">
      <path d="M0,0 L10,4 L0,8 Z" fill="#475569"/>
    </marker>
    <linearGradient id="core-grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </linearGradient>
  </defs>

  <!-- Title Banner -->
  <rect x="0" y="0" width="${width}" height="100" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
  <text x="50" y="48" font-size="28" font-weight="800" fill="#0f172a">1. SYSTEM CONTEXT DIAGRAM (DFD LEVEL 0)</text>
  <text x="50" y="78" font-size="16" font-weight="500" fill="#64748b">FinWeave Personal Financial Platform • Ranh giới hệ thống, các tác nhân bên ngoài &amp; luồng dữ liệu hai chiều</text>
  <rect x="1380" y="32" width="170" height="36" rx="18" fill="#e0f2fe"/>
  <text x="1465" y="55" font-size="14" font-weight="700" fill="#0284c7" text-anchor="middle">SOP-PROD-01 • G4</text>

  <!-- Central System Core -->
  <g transform="translate(800, 620)">
    <circle r="195" fill="#e0f2fe" stroke="#38bdf8" stroke-width="4"/>
    <circle r="175" fill="url(#core-grad)" stroke="#0284c7" stroke-width="3"/>
    <circle r="162" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="6 4" opacity="0.6"/>
    
    <text x="0" y="-55" font-size="14" font-weight="800" fill="#bae6fd" letter-spacing="2" text-anchor="middle">HỆ THỐNG TRUNG TÂM</text>
    <text x="0" y="-15" font-size="32" font-weight="900" fill="#ffffff" text-anchor="middle">FinWeave Platform</text>
    <text x="0" y="15" font-size="18" font-weight="700" fill="#e0f2fe" text-anchor="middle">Core Financial Ledger &amp; AI</text>
    
    <rect x="-130" y="35" width="260" height="75" rx="10" fill="#075985" opacity="0.9"/>
    <text x="0" y="58" font-size="13" font-weight="600" fill="#ffffff" text-anchor="middle">• Double-Entry General Ledger</text>
    <text x="0" y="78" font-size="13" font-weight="600" fill="#ffffff" text-anchor="middle">• 3-Pass OCR &amp; Tag-Rules Engine</text>
    <text x="0" y="98" font-size="13" font-weight="600" fill="#ffffff" text-anchor="middle">• Quantitative Advisor &amp; Tool Gateway</text>
  </g>

  <!-- Entity 1: User / Consumer (Top Left) -->
  <g transform="translate(140, 200)">
    <rect width="320" height="150" rx="16" fill="#ffffff" stroke="#0284c7" stroke-width="2" filter="url(#shadow)"/>
    <rect x="0" y="0" width="320" height="42" rx="16" fill="#f0f9ff"/>
    <path d="M0 26 h320 v16 h-320 z" fill="#f0f9ff"/>
    <text x="18" y="28" font-size="15" font-weight="800" fill="#0369a1">👤 Người dùng (User)</text>
    <text x="18" y="70" font-size="13" font-weight="500" fill="#334155">• Web Application (Vite / React 18)</text>
    <text x="18" y="92" font-size="13" font-weight="500" fill="#334155">• Mobile PWA / Android Native Shell</text>
    <text x="18" y="114" font-size="13" font-weight="500" fill="#334155">• Két tiền mặt, quản lý thu chi, đầu tư</text>
    <rect x="235" y="10" width="70" height="22" rx="6" fill="#bae6fd"/>
    <text x="270" y="25" font-size="11" font-weight="700" fill="#0369a1" text-anchor="middle">PRIMARY</text>
  </g>

  <!-- Entity 2: Admin & Compliance (Top Right) -->
  <g transform="translate(1140, 200)">
    <rect width="320" height="150" rx="16" fill="#ffffff" stroke="#7c3aed" stroke-width="2" filter="url(#shadow)"/>
    <rect x="0" y="0" width="320" height="42" rx="16" fill="#faf5ff"/>
    <path d="M0 26 h320 v16 h-320 z" fill="#faf5ff"/>
    <text x="18" y="28" font-size="15" font-weight="800" fill="#6d28d9">🛡️ Quản trị viên (Admin/Ops)</text>
    <text x="18" y="70" font-size="13" font-weight="500" fill="#334155">• Admin Web Portal (Build riêng biệt)</text>
    <text x="18" y="92" font-size="13" font-weight="500" fill="#334155">• Kiểm soát Release, Rollback, Diệt job treo</text>
    <text x="18" y="114" font-size="13" font-weight="500" fill="#334155">• Quản lý Audit Trail &amp; Quyền riêng tư</text>
    <rect x="235" y="10" width="70" height="22" rx="6" fill="#e9d5ff"/>
    <text x="270" y="25" font-size="11" font-weight="700" fill="#6d28d9" text-anchor="middle">SEPARATE</text>
  </g>

  <!-- Entity 3: Banking & E-Wallets (Mid Left) -->
  <g transform="translate(80, 560)">
    <rect width="320" height="150" rx="16" fill="#ffffff" stroke="#059669" stroke-width="2" filter="url(#shadow)"/>
    <rect x="0" y="0" width="320" height="42" rx="16" fill="#ecfdf5"/>
    <path d="M0 26 h320 v16 h-320 z" fill="#ecfdf5"/>
    <text x="18" y="28" font-size="15" font-weight="800" fill="#047857">🏦 Ngân hàng &amp; Ví điện tử</text>
    <text x="18" y="70" font-size="13" font-weight="500" fill="#334155">• TPBank, Vietcombank, Techcombank</text>
    <text x="18" y="92" font-size="13" font-weight="500" fill="#334155">• ZaloPay, MoMo, VNPay, ShopeePay</text>
    <text x="18" y="114" font-size="13" font-weight="500" fill="#334155">• Ảnh chụp màn hình giao dịch / Sao kê CSV</text>
    <rect x="225" y="10" width="80" height="22" rx="6" fill="#a7f3d0"/>
    <text x="265" y="25" font-size="11" font-weight="700" fill="#047857" text-anchor="middle">OCR INPUT</text>
  </g>

  <!-- Entity 4: Market Data Feeds (Mid Right) -->
  <g transform="translate(1200, 560)">
    <rect width="320" height="150" rx="16" fill="#ffffff" stroke="#d97706" stroke-width="2" filter="url(#shadow)"/>
    <rect x="0" y="0" width="320" height="42" rx="16" fill="#fffbeb"/>
    <path d="M0 26 h320 v16 h-320 z" fill="#fffbeb"/>
    <text x="18" y="28" font-size="15" font-weight="800" fill="#b45309">📈 Thị trường (Market Feeds)</text>
    <text x="18" y="70" font-size="13" font-weight="500" fill="#334155">• Giá Vàng SJC, Nhẫn 9999, Spot XAU/USD</text>
    <text x="18" y="92" font-size="13" font-weight="500" fill="#334155">• Bảng điện VN30 (FPT, VCB, HPG, TCB...)</text>
    <text x="18" y="114" font-size="13" font-weight="500" fill="#334155">• Tỷ giá USD/VND &amp; CoinGecko Spot Feed</text>
    <rect x="235" y="10" width="70" height="22" rx="6" fill="#fde68a"/>
    <text x="270" y="25" font-size="11" font-weight="700" fill="#b45309" text-anchor="middle">REALTIME</text>
  </g>

  <!-- Entity 5: AI & LLM Providers (Bottom Left) -->
  <g transform="translate(140, 920)">
    <rect width="320" height="150" rx="16" fill="#ffffff" stroke="#0284c7" stroke-width="2" filter="url(#shadow)"/>
    <rect x="0" y="0" width="320" height="42" rx="16" fill="#f0f9ff"/>
    <path d="M0 26 h320 v16 h-320 z" fill="#f0f9ff"/>
    <text x="18" y="28" font-size="15" font-weight="800" fill="#0369a1">🧠 Trí tuệ Nhân tạo (AI Engine)</text>
    <text x="18" y="70" font-size="13" font-weight="500" fill="#334155">• Google Gemini 2.5 Flash ($0 Free API Key)</text>
    <text x="18" y="92" font-size="13" font-weight="500" fill="#334155">• Local Ollama (Qwen 2.5 / Llama 3 on-device)</text>
    <text x="18" y="114" font-size="13" font-weight="500" fill="#334155">• ToolGateway: Sinh draft kế hoạch chi tiêu</text>
    <rect x="235" y="10" width="70" height="22" rx="6" fill="#bae6fd"/>
    <text x="270" y="25" font-size="11" font-weight="700" fill="#0369a1" text-anchor="middle">HYBRID AI</text>
  </g>

  <!-- Entity 6: Email & Notifications (Bottom Center) -->
  <g transform="translate(640, 970)">
    <rect width="320" height="140" rx="16" fill="#ffffff" stroke="#475569" stroke-width="2" filter="url(#shadow)"/>
    <rect x="0" y="0" width="320" height="42" rx="16" fill="#f8fafc"/>
    <path d="M0 26 h320 v16 h-320 z" fill="#f8fafc"/>
    <text x="18" y="28" font-size="15" font-weight="800" fill="#334155">✉️ Email &amp; OTP Sink</text>
    <text x="18" y="70" font-size="13" font-weight="500" fill="#334155">• Resend API (3,000 email/tháng $0)</text>
    <text x="18" y="92" font-size="13" font-weight="500" fill="#334155">• Local Mail Sink (File JSON .local/mail)</text>
    <text x="18" y="114" font-size="13" font-weight="500" fill="#334155">• Mã OTP đăng nhập &amp; Cảnh báo bảo mật</text>
    <rect x="235" y="10" width="70" height="22" rx="6" fill="#e2e8f0"/>
    <text x="270" y="25" font-size="11" font-weight="700" fill="#334155" text-anchor="middle">AUTH 0$</text>
  </g>

  <!-- Entity 7: Observability & Cold Storage (Bottom Right) -->
  <g transform="translate(1140, 920)">
    <rect width="320" height="150" rx="16" fill="#ffffff" stroke="#dc2626" stroke-width="2" filter="url(#shadow)"/>
    <rect x="0" y="0" width="320" height="42" rx="16" fill="#fef2f2"/>
    <path d="M0 26 h320 v16 h-320 z" fill="#fef2f2"/>
    <text x="18" y="28" font-size="15" font-weight="800" fill="#b91c1c">📊 Giám sát &amp; Backup (DR)</text>
    <text x="18" y="70" font-size="13" font-weight="500" fill="#334155">• Grafana Cloud Free (10k metrics, 50GB logs)</text>
    <text x="18" y="92" font-size="13" font-weight="500" fill="#334155">• Backblaze B2 Free (10GB S3 AES-256 backup)</text>
    <text x="18" y="114" font-size="13" font-weight="500" fill="#334155">• Cloudflare D1 (Sao lưu bản ghi quy tắc #Tag)</text>
    <rect x="220" y="10" width="85" height="22" rx="6" fill="#fecaca"/>
    <text x="262" y="25" font-size="11" font-weight="700" fill="#b91c1c" text-anchor="middle">BACKUP/DR</text>
  </g>

  <!-- FLOW ARROWS & LABELS -->
  
  <!-- Flow 1: User <-> Core -->
  <path d="M460, 275 Q600, 360 670, 500" fill="none" stroke="#0284c7" stroke-width="2.5" marker-end="url(#arrow)"/>
  <rect x="490" y="320" width="175" height="44" rx="6" fill="#ffffff" stroke="#bae6fd" filter="url(#shadow)"/>
  <text x="498" y="338" font-size="12" font-weight="700" fill="#0369a1">Gửi ảnh Bill, Nhập tiền mặt,</text>
  <text x="498" y="354" font-size="12" font-weight="700" fill="#0369a1">Yêu cầu tư vấn, OTP Code</text>

  <path d="M685, 520 Q580, 420 460, 315" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="6 4" marker-end="url(#arrow)"/>
  <rect x="520" y="440" width="165" height="44" rx="6" fill="#ffffff" stroke="#bae6fd" filter="url(#shadow)"/>
  <text x="528" y="458" font-size="12" font-weight="700" fill="#0369a1">Báo cáo tài chính, Dự báo,</text>
  <text x="528" y="474" font-size="12" font-weight="700" fill="#0369a1">Lời khuyên an toàn quỹ</text>

  <!-- Flow 2: Admin <-> Core -->
  <path d="M1140, 280 Q980, 370 915, 500" fill="none" stroke="#7c3aed" stroke-width="2.5" marker-end="url(#arrow-purple)"/>
  <rect x="940" y="330" width="180" height="44" rx="6" fill="#ffffff" stroke="#e9d5ff" filter="url(#shadow)"/>
  <text x="948" y="348" font-size="12" font-weight="700" fill="#6d28d9">Khóa hệ thống, Kích hoạt</text>
  <text x="948" y="364" font-size="12" font-weight="700" fill="#6d28d9">Sao lưu, Diệt job quá hạn</text>

  <path d="M930, 525 Q1020, 430 1140, 320" fill="none" stroke="#7c3aed" stroke-width="2.5" stroke-dasharray="6 4" marker-end="url(#arrow-purple)"/>
  <rect x="955" y="450" width="165" height="44" rx="6" fill="#ffffff" stroke="#e9d5ff" filter="url(#shadow)"/>
  <text x="963" y="468" font-size="12" font-weight="700" fill="#6d28d9">Báo cáo kiểm toán Audit,</text>
  <text x="963" y="484" font-size="12" font-weight="700" fill="#6d28d9">Trạng thái hạ tầng Ops</text>

  <!-- Flow 3: Banking -> Core -->
  <path d="M400, 635 L610, 635" fill="none" stroke="#059669" stroke-width="2.5" marker-end="url(#arrow-green)"/>
  <rect x="410" y="605" width="180" height="30" rx="6" fill="#ffffff" stroke="#a7f3d0" filter="url(#shadow)"/>
  <text x="418" y="625" font-size="12" font-weight="700" fill="#047857">Ảnh hóa đơn, File sao kê CSV</text>

  <!-- Flow 4: Market -> Core -->
  <path d="M1200, 635 L990, 635" fill="none" stroke="#d97706" stroke-width="2.5" marker-end="url(#arrow)"/>
  <rect x="1010" y="605" width="175" height="30" rx="6" fill="#ffffff" stroke="#fde68a" filter="url(#shadow)"/>
  <text x="1018" y="625" font-size="12" font-weight="700" fill="#b45309">Bảng giá Vàng, Cổ phiếu VN30</text>

  <!-- Flow 5: Core <-> AI -->
  <path d="M660, 720 Q560, 800 460, 930" fill="none" stroke="#0284c7" stroke-width="2.5" marker-end="url(#arrow)"/>
  <rect x="470" y="790" width="175" height="44" rx="6" fill="#ffffff" stroke="#bae6fd" filter="url(#shadow)"/>
  <text x="478" y="808" font-size="12" font-weight="700" fill="#0369a1">Context tài chính đã ẩn danh,</text>
  <text x="478" y="824" font-size="12" font-weight="700" fill="#0369a1">Các tham số mục tiêu chi tiêu</text>

  <path d="M475, 950 Q590, 840 680, 745" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="6 4" marker-end="url(#arrow)"/>
  <rect x="525" y="865" width="170" height="44" rx="6" fill="#ffffff" stroke="#bae6fd" filter="url(#shadow)"/>
  <text x="533" y="883" font-size="12" font-weight="700" fill="#0369a1">Gợi ý phân bổ tài sản,</text>
  <text x="533" y="899" font-size="12" font-weight="700" fill="#0369a1">Dự thảo kế hoạch (Draft)</text>

  <!-- Flow 6: Core -> Email -->
  <path d="M800, 810 L800, 970" fill="none" stroke="#475569" stroke-width="2.5" marker-end="url(#arrow-slate)"/>
  <rect x="710" y="870" width="180" height="30" rx="6" fill="#ffffff" stroke="#cbd5e1" filter="url(#shadow)"/>
  <text x="718" y="890" font-size="12" font-weight="700" fill="#334155">Phát mã OTP xác thực email</text>

  <!-- Flow 7: Core -> Observability/Storage -->
  <path d="M940, 720 Q1040, 800 1140, 930" fill="none" stroke="#dc2626" stroke-width="2.5" marker-end="url(#arrow)"/>
  <rect x="975" y="790" width="185" height="44" rx="6" fill="#ffffff" stroke="#fecaca" filter="url(#shadow)"/>
  <text x="983" y="808" font-size="12" font-weight="700" fill="#b91c1c">Logs &amp; Metrics OTLP,</text>
  <text x="983" y="824" font-size="12" font-weight="700" fill="#b91c1c">Backup mã hóa AES-256-GCM</text>
</svg>
`;
}

// -------------------------------------------------------------
// DIAGRAM 2: Web Application Architecture (Component & Layered)
// -------------------------------------------------------------
function buildDiagram2() {
  const width = 1800;
  const height = 1350;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#f8fafc; font-family:'Segoe UI',Roboto,Helvetica,sans-serif;">
  <defs>
    <filter id="shadow2" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#0f172a" flood-opacity="0.06"/>
    </filter>
    <marker id="arr2" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <path d="M0,0 L8,3 L0,6 Z" fill="#0284c7"/>
    </marker>
    <marker id="arr2-purple" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <path d="M0,0 L8,3 L0,6 Z" fill="#7c3aed"/>
    </marker>
  </defs>

  <!-- Header -->
  <rect x="0" y="0" width="${width}" height="90" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
  <text x="50" y="44" font-size="26" font-weight="800" fill="#0f172a">2. WEB APPLICATION ARCHITECTURE (LAYERED MODULAR MONOLITH)</text>
  <text x="50" y="72" font-size="15" font-weight="500" fill="#64748b">Kiến trúc chi tiết phân tầng: Client Tier • Edge Gateway • Core API • Application Modules • Background Workers • Storage Layer • CI/CD</text>
  <rect x="1570" y="28" width="180" height="34" rx="17" fill="#e0f2fe"/>
  <text x="1660" y="50" font-size="13" font-weight="700" fill="#0284c7" text-anchor="middle">SOP-PROD-01 • G4/G9</text>

  <!-- Layer 1: Client & Presentation Tier -->
  <rect x="50" y="110" width="1700" height="150" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow2)"/>
  <rect x="50" y="110" width="220" height="150" rx="14" fill="#f1f5f9"/>
  <path d="M256 110 h14 v150 h-14 z" fill="#f1f5f9"/>
  <text x="75" y="165" font-size="18" font-weight="800" fill="#1e293b">1. CLIENT TIER</text>
  <text x="75" y="195" font-size="13" font-weight="600" fill="#64748b">Giao diện người dùng</text>
  <text x="75" y="215" font-size="12" font-weight="500" fill="#94a3b8">React 18 / TypeScript</text>

  <!-- User Web -->
  <rect x="300" y="130" width="420" height="110" rx="10" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.5"/>
  <text x="320" y="160" font-size="16" font-weight="800" fill="#0369a1">User Web SPA (Vite 8 + React 18)</text>
  <text x="320" y="185" font-size="13" font-weight="500" fill="#334155">• Feature Slices: Transactions, OCR Import, Cash Modal</text>
  <text x="320" y="205" font-size="13" font-weight="500" fill="#334155">• AI Decision Studio, Live Market Ticker, Assets</text>
  <text x="320" y="225" font-size="12" font-weight="600" fill="#0284c7">Botanical Forest Palette • Dark/Light Mode • GSAP</text>

  <!-- Android Native Shell -->
  <rect x="760" y="130" width="440" height="110" rx="10" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/>
  <text x="780" y="160" font-size="16" font-weight="800" fill="#047857">Android Shell (Capacitor + Kotlin)</text>
  <text x="780" y="185" font-size="13" font-weight="500" fill="#334155">• Signed APK v0.1.9 pilot • Native Bridge Interface</text>
  <text x="780" y="205" font-size="13" font-weight="500" fill="#334155">• Room DB Local Outbox • WorkManager background sync</text>
  <text x="780" y="225" font-size="12" font-weight="600" fill="#059669">Tùy chọn: Notification Collector (VCB / ZaloPay)</text>

  <!-- Admin Web -->
  <rect x="1240" y="130" width="480" height="110" rx="10" fill="#faf5ff" stroke="#7c3aed" stroke-width="1.5"/>
  <text x="1260" y="160" font-size="16" font-weight="800" fill="#6d28d9">Admin Operations Portal (Build độc lập)</text>
  <text x="1260" y="185" font-size="13" font-weight="500" fill="#334155">• vite.admin.config.ts riêng • Bundled JS không chung User Web</text>
  <text x="1260" y="205" font-size="13" font-weight="500" fill="#334155">• Xác thực phiên Ops riêng • Không có quyền truy cập Finance Ledger</text>
  <text x="1260" y="225" font-size="12" font-weight="600" fill="#7c3aed">Quản lý Job Worker, Audit Log, Emergency Controls</text>

  <!-- Layer 2: Edge & Gateway Tier -->
  <rect x="50" y="290" width="1700" height="135" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow2)"/>
  <rect x="50" y="290" width="220" height="135" rx="14" fill="#f8fafc"/>
  <path d="M256 290 h14 v135 h-14 z" fill="#f8fafc"/>
  <text x="75" y="340" font-size="18" font-weight="800" fill="#1e293b">2. EDGE GATEWAY</text>
  <text x="75" y="368" font-size="13" font-weight="600" fill="#64748b">Phân phối &amp; Biên mạng</text>
  <text x="75" y="388" font-size="12" font-weight="500" fill="#94a3b8">Cloudflare $0 Free Tier</text>

  <!-- Cloudflare Pages -->
  <rect x="300" y="308" width="310" height="100" rx="10" fill="#f8fafc" stroke="#64748b" stroke-width="1.5"/>
  <text x="315" y="335" font-size="15" font-weight="700" fill="#0f172a">Cloudflare Pages</text>
  <text x="315" y="358" font-size="12" font-weight="500" fill="#475569">• Host Static HTML/CSS/JS (dist)</text>
  <text x="315" y="378" font-size="12" font-weight="500" fill="#475569">• Unlimited Bandwidth Free</text>
  <text x="315" y="398" font-size="11" font-weight="700" fill="#0284c7">Auto Global Edge CDN</text>

  <!-- Worker Gateway -->
  <rect x="640" y="308" width="560" height="100" rx="10" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.5"/>
  <text x="655" y="335" font-size="15" font-weight="700" fill="#0369a1">Cloudflare Worker Gateway (worker-gateway.ts)</text>
  <text x="655" y="358" font-size="12" font-weight="500" fill="#334155">• Bắt buộc HTTPS, Strict CORS (Allow-Credentials, cấm *)</text>
  <text x="655" y="378" font-size="12" font-weight="500" fill="#334155">• D1 Market Cache (30s TTL XAU/SJC/VN30) • Đồng bộ quy tắc #Tag</text>
  <text x="655" y="398" font-size="11" font-weight="700" fill="#0284c7">Reverse Proxy /v2/* &amp; /health tới Backend Origin</text>

  <!-- Ingress Options -->
  <rect x="1230" y="308" width="490" height="100" rx="10" fill="#fffbeb" stroke="#d97706" stroke-width="1.5"/>
  <text x="1245" y="335" font-size="15" font-weight="700" fill="#b45309">Ingress Control: Cloudflare Tunnel / Nginx</text>
  <text x="1245" y="358" font-size="12" font-weight="500" fill="#475569">• Cloudflare Tunnel (cloudflared): Không cần mở port Inbound</text>
  <text x="1245" y="378" font-size="12" font-weight="500" fill="#475569">• Nginx Container: client_max_body_size 12m, SPA Fallback</text>
  <text x="1245" y="398" font-size="11" font-weight="700" fill="#b45309">Zero-Trust Network Perimeter</text>

  <!-- Layer 3: Backend Core API & Modules (Fastify Node 24) -->
  <rect x="50" y="455" width="1700" height="340" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow2)"/>
  <rect x="50" y="455" width="220" height="340" rx="14" fill="#f8fafc"/>
  <path d="M256 455 h14 v340 h-14 z" fill="#f8fafc"/>
  <text x="75" y="515" font-size="18" font-weight="800" fill="#1e293b">3. CORE BACKEND</text>
  <text x="75" y="545" font-size="13" font-weight="600" fill="#64748b">Modular Monolith</text>
  <text x="75" y="565" font-size="12" font-weight="500" fill="#94a3b8">Node.js 24 + Fastify</text>
  <text x="75" y="605" font-size="12" font-weight="700" fill="#0284c7">Profiles Tách Rời:</text>
  <text x="75" y="625" font-size="12" font-weight="600" fill="#334155">• FW_PROFILE=user</text>
  <text x="75" y="645" font-size="12" font-weight="600" fill="#7c3aed">• FW_PROFILE=ops</text>
  <text x="75" y="675" font-size="11" font-weight="700" fill="#dc2626">Fail-Closed Gate:</text>
  <text x="75" y="695" font-size="11" font-weight="500" fill="#475569">config.ts loopback check</text>

  <!-- Sub-modules inside Backend -->
  <!-- Auth & Security Middleware -->
  <rect x="300" y="475" width="1420" height="55" rx="8" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1"/>
  <text x="320" y="508" font-size="14" font-weight="800" fill="#1e293b">HTTP Security &amp; Identity Guard (app.ts + identity.ts):</text>
  <text x="730" y="508" font-size="13" font-weight="500" fill="#334155">CORS Allowlist • Session Token HttpOnly • Argon2id/Pepper • CSRF Validation • Rate Limiter • Replay Shield</text>

  <!-- Service Box 1: Financial & Ledger Engine -->
  <rect x="300" y="545" width="340" height="150" rx="10" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.5"/>
  <text x="315" y="575" font-size="15" font-weight="800" fill="#15803d">Financial &amp; Ledger Engine</text>
  <text x="315" y="598" font-size="12" font-weight="500" fill="#334155">• exact.ts: Tính toán số nguyên (cents/đồng)</text>
  <text x="315" y="618" font-size="12" font-weight="500" fill="#334155">• posting.ts: Bút toán kép Double-Entry</text>
  <text x="315" y="638" font-size="12" font-weight="500" fill="#334155">• 004_ledger_seals: Chuỗi băm SHA-256</text>
  <text x="315" y="658" font-size="12" font-weight="500" fill="#334155">• Ràng buộc cân bằng Tổng Nợ = Tổng Có</text>
  <text x="315" y="678" font-size="11" font-weight="700" fill="#16a34a">ACID Ledger Kernel • Zero Floating-point</text>

  <!-- Service Box 2: Screenshot OCR & Ingestion -->
  <rect x="660" y="545" width="340" height="150" rx="10" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.5"/>
  <text x="675" y="575" font-size="15" font-weight="800" fill="#0369a1">OCR &amp; Ingestion Engine</text>
  <text x="675" y="598" font-size="12" font-weight="500" fill="#334155">• 3-Pass Layout-Aware OCR (Y-bucket, X)</text>
  <text x="675" y="618" font-size="12" font-weight="500" fill="#334155">• Parser: TPBank, Vietcombank, ZaloPay...</text>
  <text x="675" y="638" font-size="12" font-weight="500" fill="#334155">• Tag-Rules: Tự gắn nhãn &amp; đối tác NFD</text>
  <text x="675" y="658" font-size="12" font-weight="500" fill="#334155">• Hàng đợi Review: Tự lưu đủ, treo thiếu</text>
  <text x="675" y="678" font-size="11" font-weight="700" fill="#0284c7">WinRT OCR / Tesseract / Gemini Vision</text>

  <!-- Service Box 3: Market & Realtime Feeds -->
  <rect x="1020" y="545" width="340" height="150" rx="10" fill="#fffbeb" stroke="#d97706" stroke-width="1.5"/>
  <text x="1035" y="575" font-size="15" font-weight="800" fill="#b45309">Market Data Service</text>
  <text x="1035" y="598" font-size="12" font-weight="500" fill="#334155">• live-market.ts: Đệm giá 15s realtime</text>
  <text x="1035" y="618" font-size="12" font-weight="500" fill="#334155">• Vàng SJC, Nhẫn 9999, Spot XAU/USD</text>
  <text x="1035" y="638" font-size="12" font-weight="500" fill="#334155">• Bảng điện VN30 (FPT, VCB, HPG, TCB...)</text>
  <text x="1035" y="658" font-size="12" font-weight="500" fill="#334155">• Command quote: Định giá danh mục tài sản</text>
  <text x="1035" y="678" font-size="11" font-weight="700" fill="#d97706">CoinGecko API + Edge Fallback Snapshot</text>

  <!-- Service Box 4: AI Advisor & Tool Gateway -->
  <rect x="1380" y="545" width="340" height="150" rx="10" fill="#faf5ff" stroke="#7c3aed" stroke-width="1.5"/>
  <text x="1395" y="575" font-size="15" font-weight="800" fill="#6d28d9">AI Advisor &amp; Tool Gateway</text>
  <text x="1395" y="598" font-size="12" font-weight="500" fill="#334155">• ai-advisor.ts: Tầng Định lượng không ảo giác</text>
  <text x="1395" y="618" font-size="12" font-weight="500" fill="#334155">• tool-gateway.ts: Read-only allowlist tools</text>
  <text x="1395" y="638" font-size="12" font-weight="500" fill="#334155">• planning-drafts.ts: Chỉ tạo Draft, không ghi sổ</text>
  <text x="1395" y="658" font-size="12" font-weight="500" fill="#334155">• grounded-renderer.ts: Khóa số thực từ sổ cái</text>
  <text x="1395" y="678" font-size="11" font-weight="700" fill="#7c3aed">Gemini 2.5 Flash Free / Local Ollama</text>

  <!-- Pinned Contracts Ribbon -->
  <rect x="300" y="710" width="1420" height="65" rx="8" fill="#e0f2fe" stroke="#0284c7" stroke-width="1"/>
  <text x="320" y="738" font-size="14" font-weight="800" fill="#0369a1">KHOÁ CHỮ KÝ HỢP ĐỒNG TĨNH (Contract-First Gate — verify-pins.ts):</text>
  <text x="320" y="760" font-size="12" font-weight="600" fill="#334155">• openapi.json (SHA-256) • target-model.json (87 bảng, 1001 cột) • native-bridge-003.json • Test suite tự động kiểm tra mỗi lần build</text>

  <!-- Layer 4: Background Async Workers -->
  <rect x="50" y="820" width="1700" height="150" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow2)"/>
  <rect x="50" y="820" width="220" height="150" rx="14" fill="#f8fafc"/>
  <path d="M256 820 h14 v150 h-14 z" fill="#f8fafc"/>
  <text x="75" y="875" font-size="18" font-weight="800" fill="#1e293b">4. ASYNC WORKERS</text>
  <text x="75" y="905" font-size="13" font-weight="600" fill="#64748b">Tiến trình nền độc lập</text>
  <text x="75" y="925" font-size="12" font-weight="500" fill="#94a3b8">Lease, Heartbeat &amp; Retry</text>
  <text x="75" y="945" font-size="11" font-weight="700" fill="#7c3aed">PostgreSQL Dispatch</text>

  <!-- Worker Items -->
  <g transform="translate(300, 840)">
    <!-- Ingestion Worker -->
    <rect x="0" y="0" width="260" height="110" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
    <text x="15" y="30" font-size="15" font-weight="800" fill="#0f172a">1. Ingestion Worker</text>
    <text x="15" y="55" font-size="12" font-weight="500" fill="#475569">• Quét file CSV import</text>
    <text x="15" y="75" font-size="12" font-weight="500" fill="#475569">• Hàng đợi OCR ảnh hóa đơn</text>
    <text x="15" y="95" font-size="11" font-weight="700" fill="#0284c7">Profile: ingestion</text>

    <!-- Market Worker -->
    <rect x="290" y="0" width="260" height="110" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
    <text x="305" y="30" font-size="15" font-weight="800" fill="#0f172a">2. Market Worker</text>
    <text x="305" y="55" font-size="12" font-weight="500" fill="#475569">• Polling giá Vàng &amp; VN30</text>
    <text x="305" y="75" font-size="12" font-weight="500" fill="#475569">• Đẩy cache sang Cloudflare D1</text>
    <text x="305" y="95" font-size="11" font-weight="700" fill="#d97706">Profile: market</text>

    <!-- Forecast Worker -->
    <rect x="580" y="0" width="260" height="110" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
    <text x="595" y="30" font-size="15" font-weight="800" fill="#0f172a">3. Forecast Worker</text>
    <text x="595" y="55" font-size="12" font-weight="500" fill="#475569">• Tính toán dòng tiền dự báo</text>
    <text x="595" y="75" font-size="12" font-weight="500" fill="#475569">• Tính toán Runway &amp; Quỹ dự phòng</text>
    <text x="595" y="95" font-size="11" font-weight="700" fill="#16a34a">Profile: forecast</text>

    <!-- Agent Worker -->
    <rect x="870" y="0" width="260" height="110" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
    <text x="885" y="30" font-size="15" font-weight="800" fill="#0f172a">4. Agent Worker</text>
    <text x="885" y="55" font-size="12" font-weight="500" fill="#475569">• Chạy Agent ngầm đa lượt</text>
    <text x="885" y="75" font-size="12" font-weight="500" fill="#475569">• Lập kế hoạch tài chính định kỳ</text>
    <text x="885" y="95" font-size="11" font-weight="700" fill="#7c3aed">Profile: agent</text>

    <!-- Retention Reaper -->
    <rect x="1160" y="0" width="260" height="110" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
    <text x="1175" y="30" font-size="15" font-weight="800" fill="#0f172a">5. Retention Reaper</text>
    <text x="1175" y="55" font-size="12" font-weight="500" fill="#475569">• Dọn dẹp token OTP hết hạn</text>
    <text x="1175" y="75" font-size="12" font-weight="500" fill="#475569">• Xóa preview/draft sau 7 ngày</text>
    <text x="1175" y="95" font-size="11" font-weight="700" fill="#dc2626">Profile: retention</text>
  </g>

  <!-- Layer 5: Storage & Database Tier -->
  <rect x="50" y="995" width="1700" height="150" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow2)"/>
  <rect x="50" y="995" width="220" height="150" rx="14" fill="#f8fafc"/>
  <path d="M256 995 h14 v150 h-14 z" fill="#f8fafc"/>
  <text x="75" y="1050" font-size="18" font-weight="800" fill="#1e293b">5. STORAGE TIER</text>
  <text x="75" y="1080" font-size="13" font-weight="600" fill="#64748b">Cơ sở dữ liệu bền vững</text>
  <text x="75" y="1100" font-size="12" font-weight="500" fill="#94a3b8">PostgreSQL 16 + D1</text>
  <text x="75" y="1120" font-size="11" font-weight="700" fill="#0284c7">Row-Level Security</text>

  <!-- Neon / Local Postgres -->
  <rect x="300" y="1015" width="880" height="110" rx="10" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/>
  <text x="320" y="1045" font-size="16" font-weight="800" fill="#047857">Primary ACID Ledger: PostgreSQL 16 (Neon Free Tier 0.5GB / Local Docker PG)</text>
  <text x="320" y="1070" font-size="13" font-weight="500" fill="#334155">• 12 Tệp Migration chuẩn hóa (001_runtime.sql → 012_expired_preview_retention.sql)</text>
  <text x="320" y="1090" font-size="13" font-weight="500" fill="#334155">• Phân tách Schemas: fw_control (jobs/leases), fw_ops (controls/locks), public (ledger/holdings/rules)</text>
  <text x="320" y="1110" font-size="12" font-weight="600" fill="#059669">Row-Level Security (RLS) bảo vệ từng Workspace/User • Không dùng floating-point trong tiền tệ</text>

  <!-- Cloudflare D1 -->
  <rect x="1210" y="1015" width="510" height="110" rx="10" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.5"/>
  <text x="1230" y="1045" font-size="16" font-weight="800" fill="#0369a1">Cloudflare D1 Free (SQLite Edge DB)</text>
  <text x="1230" y="1070" font-size="13" font-weight="500" fill="#334155">• 5 GB Storage, 5 Triệu lượt đọc/ngày ($0)</text>
  <text x="1230" y="1090" font-size="13" font-weight="500" fill="#334155">• Lưu Snapshot Cache Bảng giá Vàng &amp; VN30 (market:live)</text>
  <text x="1230" y="1110" font-size="12" font-weight="600" fill="#0284c7">Đồng bộ bản sao quy tắc #Tag đối tác người dùng</text>

  <!-- Layer 6: DevOps, CI/CD & Observability (Bottom Band) -->
  <rect x="50" y="1170" width="1700" height="150" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow2)"/>
  <rect x="50" y="1170" width="220" height="150" rx="14" fill="#f8fafc"/>
  <path d="M256 1170 h14 v150 h-14 z" fill="#f8fafc"/>
  <text x="75" y="1225" font-size="18" font-weight="800" fill="#1e293b">6. SRE &amp; CI/CD</text>
  <text x="75" y="1255" font-size="13" font-weight="600" fill="#64748b">Vận hành &amp; Giám sát</text>
  <text x="75" y="1275" font-size="12" font-weight="500" fill="#94a3b8">DevSecOps $0 Pipeline</text>

  <!-- GitHub Actions CI/CD -->
  <rect x="300" y="1190" width="680" height="110" rx="10" fill="#f1f5f9" stroke="#475569" stroke-width="1.5"/>
  <text x="320" y="1220" font-size="15" font-weight="800" fill="#1e293b">GitHub Actions CI/CD (ci-cd-production.yml)</text>
  <text x="320" y="1245" font-size="12" font-weight="500" fill="#334155">• Quality Gate: tsc --noEmit + verify-pins.ts + 140 Vitest frontend tests</text>
  <text x="320" y="1265" font-size="12" font-weight="500" fill="#334155">• Backend Tests: 45 screenshot tests + 17 agent-runtime tests PASS</text>
  <text x="320" y="1285" font-size="11" font-weight="700" fill="#dc2626">Security Audit Hygiene: Quét rò rỉ API Keys/Postgres URIs, Cấm Wildcard CORS</text>

  <!-- Observability & Backup -->
  <rect x="1010" y="1190" width="710" height="110" rx="10" fill="#fef2f2" stroke="#dc2626" stroke-width="1.5"/>
  <text x="1030" y="1220" font-size="15" font-weight="800" fill="#b91c1c">Grafana Cloud Free + Backblaze B2 Disaster Recovery</text>
  <text x="1030" y="1245" font-size="12" font-weight="500" fill="#334155">• Prometheus /metrics endpoint + Grafana Alloy OTLP Logs/Metrics shipper</text>
  <text x="1030" y="1265" font-size="12" font-weight="500" fill="#334155">• backup-b2.sh: Mã hóa AES-256-GCM / GPG + Checksum SHA-256 trước khi rời host</text>
  <text x="1030" y="1285" font-size="11" font-weight="700" fill="#b91c1c">Automated Restore Verification Drill: Kiểm tra giải mã &amp; khớp 100% dòng bảng</text>
</svg>
`;
}

// -------------------------------------------------------------
// DIAGRAM 3: Deployment Architecture (Cloud & Docker Lab)
// -------------------------------------------------------------
function buildDiagram3() {
  const width = 1600;
  const height = 1250;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#f8fafc; font-family:'Segoe UI',Roboto,Helvetica,sans-serif;">
  <defs>
    <filter id="shadow3" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#0f172a" flood-opacity="0.06"/>
    </filter>
    <marker id="arr3" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <path d="M0,0 L8,3 L0,6 Z" fill="#0284c7"/>
    </marker>
    <marker id="arr3-green" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <path d="M0,0 L8,3 L0,6 Z" fill="#059669"/>
    </marker>
  </defs>

  <!-- Header -->
  <rect x="0" y="0" width="${width}" height="90" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
  <text x="50" y="44" font-size="26" font-weight="800" fill="#0f172a">3. DEPLOYMENT ARCHITECTURE (ZERO-DOLLAR PRODUCTION &amp; LAB)</text>
  <text x="50" y="72" font-size="15" font-weight="500" fill="#64748b">Cấu trúc hạ tầng triển khai 0 đồng: Cloudflare Pages + Worker Edge + Neon Cloud DB + Docker Compose Lab + Backblaze B2 DR</text>
  <rect x="1380" y="28" width="170" height="34" rx="17" fill="#e0f2fe"/>
  <text x="1465" y="50" font-size="13" font-weight="700" fill="#0284c7" text-anchor="middle">SOP-PROD-01 • G8/G15</text>

  <!-- Internet & Clients -->
  <g transform="translate(50, 115)">
    <rect width="1500" height="90" rx="12" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5" filter="url(#shadow3)"/>
    <text x="30" y="45" font-size="18" font-weight="800" fill="#0f172a">🌐 Public Internet &amp; Client Access</text>
    <text x="30" y="70" font-size="13" font-weight="500" fill="#64748b">Desktop Browser (Chrome/Edge), Mobile Safari/Chrome PWA, Android App (Capacitor WebView)</text>

    <rect x="900" y="22" width="270" height="46" rx="8" fill="#f0f9ff" stroke="#0284c7"/>
    <text x="915" y="50" font-size="13" font-weight="700" fill="#0369a1">HTTPS //finweave.pages.dev</text>

    <rect x="1190" y="22" width="280" height="46" rx="8" fill="#f0fdf4" stroke="#059669"/>
    <text x="1205" y="50" font-size="13" font-weight="700" fill="#047857">HTTPS //api.yourdomain.com</text>
  </g>

  <!-- Big Box: Cloudflare Edge Global Perimeter ($0 Tier) -->
  <g transform="translate(50, 235)">
    <rect width="1500" height="230" rx="14" fill="#ffffff" stroke="#f97316" stroke-width="2" stroke-dasharray="8 4" filter="url(#shadow3)"/>
    <rect x="20" y="15" width="260" height="34" rx="8" fill="#fff7ed"/>
    <text x="30" y="38" font-size="15" font-weight="800" fill="#c2410c">☁️ CLOUDFLARE EDGE (FREE PLAN)</text>

    <!-- Cloudflare Pages -->
    <rect x="40" y="65" width="440" height="140" rx="10" fill="#f8fafc" stroke="#64748b" stroke-width="1.5"/>
    <text x="60" y="95" font-size="16" font-weight="800" fill="#0f172a">Cloudflare Pages Static Host</text>
    <text x="60" y="120" font-size="13" font-weight="500" fill="#334155">• finweave-web/dist (Vite Build)</text>
    <text x="60" y="140" font-size="13" font-weight="500" fill="#334155">• Băng thông không giới hạn (Unlimited Free)</text>
    <text x="60" y="160" font-size="13" font-weight="500" fill="#334155">• Edge SSL tự động, HTTP/3, Brotli</text>
    <text x="60" y="185" font-size="12" font-weight="700" fill="#0284c7">Auto Deploy từ GitHub commit</text>

    <!-- Cloudflare Worker Gateway -->
    <rect x="520" y="65" width="460" height="140" rx="10" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.5"/>
    <text x="540" y="95" font-size="16" font-weight="800" fill="#0369a1">Cloudflare Worker Gateway</text>
    <text x="540" y="120" font-size="13" font-weight="500" fill="#334155">• worker-gateway.ts (100,000 req/ngày miễn phí)</text>
    <text x="540" y="140" font-size="13" font-weight="500" fill="#334155">• CORS Guard &amp; HTTP Security Headers</text>
    <text x="540" y="160" font-size="13" font-weight="500" fill="#334155">• D1 Database Binding: Caching bảng giá 30s</text>
    <text x="540" y="185" font-size="12" font-weight="700" fill="#0284c7">Reverse Proxy /v2/* tới Upstream Backend</text>

    <!-- Cloudflare D1 -->
    <rect x="1020" y="65" width="440" height="140" rx="10" fill="#f0fdf4" stroke="#059669" stroke-width="1.5"/>
    <text x="1040" y="95" font-size="16" font-weight="800" fill="#047857">Cloudflare D1 (finweave-d1)</text>
    <text x="1040" y="120" font-size="13" font-weight="500" fill="#334155">• ID: 3de20e46-83a1-415c-a8df-90d427dc2bcd</text>
    <text x="1040" y="140" font-size="13" font-weight="500" fill="#334155">• 5 GB Storage, 5M reads/ngày ($0)</text>
    <text x="1040" y="160" font-size="13" font-weight="500" fill="#334155">• Bảng edge_kv: Cache giá Vàng &amp; Quy tắc #Tag</text>
    <text x="1040" y="185" font-size="12" font-weight="700" fill="#059669">Off-Host Cache &amp; Metadata Replication</text>
  </g>

  <!-- Two Deployment Targets Side-by-Side -->
  
  <!-- Target A: Cloud Serverless (Neon + Cloudflare) -->
  <g transform="translate(50, 500)">
    <rect width="680" height="480" rx="14" fill="#ffffff" stroke="#059669" stroke-width="2" filter="url(#shadow3)"/>
    <rect x="20" y="15" width="340" height="34" rx="8" fill="#ecfdf5"/>
    <text x="30" y="38" font-size="15" font-weight="800" fill="#047857">MÔI TRƯỜNG A: CLOUD $0 PRODUCTION</text>

    <text x="30" y="80" font-size="14" font-weight="600" fill="#334155">Phục vụ người dùng thật qua Internet với ngân sách $0 hoàn toàn</text>

    <!-- Neon DB Box -->
    <rect x="30" y="105" width="620" height="150" rx="10" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.5"/>
    <text x="50" y="135" font-size="16" font-weight="800" fill="#15803d">Neon Serverless PostgreSQL 16 (Free Tier)</text>
    <text x="50" y="160" font-size="13" font-weight="500" fill="#334155">• 0.5 GB Storage SSD, Auto-suspend tiết kiệm tài nguyên</text>
    <text x="50" y="180" font-size="13" font-weight="500" fill="#334155">• Kết nối SSL bắt buộc: sslmode=require</text>
    <text x="50" y="200" font-size="13" font-weight="500" fill="#334155">• Thực thi 12 migration files &amp; Row-Level Security chuẩn</text>
    <text x="50" y="225" font-size="12" font-weight="700" fill="#15803d">Bắt buộc cho Core Ledger (không thể thay bằng SQLite)</text>

    <!-- Cloud Run / VPS / Tunnel Origin -->
    <rect x="30" y="275" width="620" height="175" rx="10" fill="#f8fafc" stroke="#475569" stroke-width="1.5"/>
    <text x="50" y="305" font-size="16" font-weight="800" fill="#1e293b">Backend Ingress: Cloudflare Tunnel / Container</text>
    <text x="50" y="330" font-size="13" font-weight="500" fill="#334155">• Chạy trên Oracle Always Free VM hoặc Render/Koyeb Free</text>
    <text x="50" y="350" font-size="13" font-weight="500" fill="#334155">• Hoặc chạy local kết nối qua Cloudflare Tunnel (trycloudflare)</text>
    <text x="50" y="370" font-size="13" font-weight="500" fill="#334155">• Không mở cổng IP công khai • Chỉ chấp nhận traffic từ Tunnel</text>
    <text x="50" y="395" font-size="12" font-weight="700" fill="#0284c7">Cơ chế Fail-Closed bảo vệ dữ liệu</text>
    <text x="50" y="420" font-size="12" font-weight="500" fill="#64748b">FW_MODE=production • secret file chmod 600 ngoài git</text>
  </g>

  <!-- Target B: Local Engineering Lab (Docker Compose / Oracle Always Free) -->
  <g transform="translate(770, 500)">
    <rect width="780" height="480" rx="14" fill="#ffffff" stroke="#2563eb" stroke-width="2" filter="url(#shadow3)"/>
    <rect x="20" y="15" width="410" height="34" rx="8" fill="#eff6ff"/>
    <text x="30" y="38" font-size="15" font-weight="800" fill="#1d4ed8">MÔI TRƯỜNG B: DOCKER COMPOSE ENGINEERING LAB</text>

    <text x="30" y="80" font-size="14" font-weight="600" fill="#334155">Thực hành Container Security, Network Isolation &amp; DevOps trên Ubuntu / WSL2</text>

    <!-- Docker Network Container Grid -->
    <rect x="30" y="105" width="720" height="345" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="6 4"/>
    <text x="50" y="132" font-size="14" font-weight="800" fill="#475569">Mạng Docker nội bộ (Isolated Bridge Network)</text>

    <!-- Container 1: finweave-web -->
    <rect x="50" y="145" width="330" height="125" rx="8" fill="#ffffff" stroke="#0284c7" stroke-width="1.5"/>
    <text x="65" y="172" font-size="15" font-weight="800" fill="#0369a1">finweave-web</text>
    <text x="65" y="195" font-size="12" font-weight="500" fill="#334155">• Nginx 1.27 Alpine (Non-root nginx)</text>
    <text x="65" y="215" font-size="12" font-weight="500" fill="#334155">• Cổng host: 127.0.0.1:8080</text>
    <text x="65" y="235" font-size="12" font-weight="500" fill="#334155">• Proxy /v2/* sang backend:4310</text>
    <text x="65" y="255" font-size="11" font-weight="700" fill="#0284c7">cap_drop: ALL, no-new-privileges</text>

    <!-- Container 2: finweave-backend -->
    <rect x="400" y="145" width="330" height="125" rx="8" fill="#ffffff" stroke="#0284c7" stroke-width="1.5"/>
    <text x="415" y="172" font-size="15" font-weight="800" fill="#0369a1">finweave-backend</text>
    <text x="415" y="195" font-size="12" font-weight="500" fill="#334155">• Node 24 Alpine (Non-root node)</text>
    <text x="415" y="215" font-size="12" font-weight="500" fill="#334155">• Cổng loopback: 127.0.0.1:4310</text>
    <text x="415" y="235" font-size="12" font-weight="500" fill="#334155">• Mount secret JSON readonly</text>
    <text x="415" y="255" font-size="11" font-weight="700" fill="#0284c7">Tesseract OCR vie+eng cài sẵn</text>

    <!-- Container 3: finweave-postgres -->
    <rect x="50" y="285" width="330" height="145" rx="8" fill="#ffffff" stroke="#16a34a" stroke-width="1.5"/>
    <text x="65" y="312" font-size="15" font-weight="800" fill="#15803d">finweave-postgres</text>
    <text x="65" y="335" font-size="12" font-weight="500" fill="#334155">• PostgreSQL 16 Alpine</text>
    <text x="65" y="355" font-size="12" font-weight="500" fill="#334155">• Cổng loopback: 127.0.0.1:5432</text>
    <text x="65" y="375" font-size="12" font-weight="500" fill="#334155">• Volume bền vững: finweave_pgdata</text>
    <text x="65" y="395" font-size="12" font-weight="500" fill="#334155">• Healthcheck tự động: pg_isready</text>
    <text x="65" y="415" font-size="11" font-weight="700" fill="#16a34a">no-new-privileges: true</text>

    <!-- Container 4: grafana-alloy -->
    <rect x="400" y="285" width="330" height="145" rx="8" fill="#ffffff" stroke="#dc2626" stroke-width="1.5"/>
    <text x="415" y="312" font-size="15" font-weight="800" fill="#b91c1c">grafana-alloy (Collector)</text>
    <text x="415" y="335" font-size="12" font-weight="500" fill="#334155">• Profile: observability</text>
    <text x="415" y="355" font-size="12" font-weight="500" fill="#334155">• Đọc log qua docker.sock readonly</text>
    <text x="415" y="375" font-size="12" font-weight="500" fill="#334155">• Scrape metrics /metrics từ backend</text>
    <text x="415" y="395" font-size="12" font-weight="500" fill="#334155">• Đẩy về Grafana Cloud Free</text>
    <text x="415" y="415" font-size="11" font-weight="700" fill="#dc2626">Loki + Prometheus OTLP Shipper</text>
  </g>

  <!-- Bottom Strip: Disaster Recovery & Automated Off-Site Backups -->
  <g transform="translate(50, 1010)">
    <rect width="1500" height="190" rx="14" fill="#ffffff" stroke="#7c3aed" stroke-width="1.5" filter="url(#shadow3)"/>
    <rect x="20" y="15" width="350" height="34" rx="8" fill="#faf5ff"/>
    <text x="30" y="38" font-size="15" font-weight="800" fill="#6d28d9">💾 DISASTER RECOVERY &amp; OFF-HOST STORAGE</text>

    <g transform="translate(40, 65)">
      <rect width="440" height="105" rx="10" fill="#f8fafc" stroke="#94a3b8"/>
      <text x="20" y="30" font-size="15" font-weight="800" fill="#1e293b">1. pg_dump &amp; AES-256-GCM</text>
      <text x="20" y="55" font-size="12" font-weight="500" fill="#334155">• tools/setup-step6-backup.mjs / backup-b2.sh</text>
      <text x="20" y="75" font-size="12" font-weight="500" fill="#334155">• Mã hóa bằng GPG symmetric / scrypt key derivation</text>
      <text x="20" y="95" font-size="11" font-weight="700" fill="#6d28d9">Tạo tệp .sha256 checksum đi kèm</text>
    </g>

    <g transform="translate(520, 65)">
      <rect width="440" height="105" rx="10" fill="#f8fafc" stroke="#94a3b8"/>
      <text x="20" y="30" font-size="15" font-weight="800" fill="#1e293b">2. Backblaze B2 Free (10GB)</text>
      <text x="20" y="55" font-size="12" font-weight="500" fill="#334155">• Lưu trữ bản sao lưu độc lập hoàn toàn khỏi primary host</text>
      <text x="20" y="75" font-size="12" font-weight="500" fill="#334155">• Tự động dọn dẹp sau 7 ngày (retention policy)</text>
      <text x="20" y="95" font-size="11" font-weight="700" fill="#6d28d9">Bảo đảm quy tắc RPO &lt; 24h</text>
    </g>

    <g transform="translate(1000, 65)">
      <rect width="460" height="105" rx="10" fill="#ecfdf5" stroke="#10b981"/>
      <text x="20" y="30" font-size="15" font-weight="800" fill="#047857">3. Restore Verification Drill</text>
      <text x="20" y="55" font-size="12" font-weight="500" fill="#334155">• Tự động giải mã &amp; đối soát số lượng bảng/dòng</text>
      <text x="20" y="75" font-size="12" font-weight="500" fill="#334155">• Diễn tập khôi phục vào database tạm (RTO &lt; 15 phút)</text>
      <text x="20" y="95" font-size="11" font-weight="700" fill="#059669">Exit Gate G12 SOP-PROD-01 PASS</text>
    </g>
  </g>
</svg>
`;
}

// -------------------------------------------------------------
// DIAGRAM 4: Data Architecture (6-Layer Pipeline)
// -------------------------------------------------------------
function buildDiagram4() {
  const width = 1600;
  const height = 1350;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#f8fafc; font-family:'Segoe UI',Roboto,Helvetica,sans-serif;">
  <defs>
    <filter id="shadow4" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="5" stdDeviation="8" flood-color="#0f172a" flood-opacity="0.05"/>
    </filter>
  </defs>

  <!-- Header -->
  <rect x="0" y="0" width="${width}" height="90" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
  <text x="50" y="44" font-size="26" font-weight="800" fill="#0f172a">4. DATA ARCHITECTURE (6-TIER ENTERPRISE PIPELINE)</text>
  <text x="50" y="72" font-size="15" font-weight="500" fill="#64748b">Vòng đời dữ liệu toàn diện: Ingestion • Extraction • Normalization &amp; Quality • ACID Ledger Storage • Modeling &amp; Analytics • Serving</text>
  <rect x="1380" y="28" width="170" height="34" rx="17" fill="#e0f2fe"/>
  <text x="1465" y="50" font-size="13" font-weight="700" fill="#0284c7" text-anchor="middle">SOP-PROD-01 • G5</text>

  <!-- Layer 1: Sources -->
  <g transform="translate(50, 110)">
    <rect width="1500" height="175" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow4)"/>
    <rect x="0" y="0" width="80" height="175" rx="12" fill="#0284c7"/>
    <path d="M68 0 h12 v175 h-12 z" fill="#0284c7"/>
    <text x="40" y="95" font-size="32" font-weight="900" fill="#ffffff" text-anchor="middle">1</text>

    <text x="110" y="38" font-size="16" font-weight="800" fill="#0369a1">NGUỒN DỮ LIỆU ĐẦU VÀO (SOURCE DATA / INGESTION STREAM)</text>
    <text x="110" y="60" font-size="13" font-weight="500" fill="#64748b">Đa dạng hình thức tiếp nhận: Tài liệu phi cấu trúc, hình ảnh, bán cấu trúc CSV &amp; Stream thị trường</text>

    <!-- Source Items -->
    <rect x="110" y="75" width="250" height="85" rx="8" fill="#f0f9ff" stroke="#bae6fd"/>
    <text x="125" y="102" font-size="14" font-weight="800" fill="#0369a1">📸 Ảnh chụp màn hình</text>
    <text x="125" y="125" font-size="12" font-weight="500" fill="#334155">TPBank, Vietcombank, ZaloPay,</text>
    <text x="125" y="145" font-size="12" font-weight="500" fill="#334155">MoMo, VNPay, ShopeePay</text>

    <rect x="380" y="75" width="250" height="85" rx="8" fill="#f0fdf4" stroke="#bbf7d0"/>
    <text x="395" y="102" font-size="14" font-weight="800" fill="#15803d">💵 Tiền mặt &amp; Kiểm đếm</text>
    <text x="395" y="125" font-size="12" font-weight="500" fill="#334155">Ghi nhanh thu chi 20k-500k,</text>
    <text x="395" y="145" font-size="12" font-weight="500" fill="#334155">Kiểm đếm mệnh giá két thực tế</text>

    <rect x="650" y="75" width="250" height="85" rx="8" fill="#fffbeb" stroke="#fde68a"/>
    <text x="665" y="102" font-size="14" font-weight="800" fill="#b45309">📈 Bảng giá Thị trường</text>
    <text x="665" y="125" font-size="12" font-weight="500" fill="#334155">Vàng SJC, Nhẫn 9999, XAU/USD,</text>
    <text x="665" y="145" font-size="12" font-weight="500" fill="#334155">8 mã cổ phiếu VN30 (15s poller)</text>

    <rect x="920" y="75" width="250" height="85" rx="8" fill="#faf5ff" stroke="#e9d5ff"/>
    <text x="935" y="102" font-size="14" font-weight="800" fill="#6d28d9">📄 File sao kê ngân hàng</text>
    <text x="935" y="125" font-size="12" font-weight="500" fill="#334155">CSV Statement theo mẫu chuẩn,</text>
    <text x="935" y="145" font-size="12" font-weight="500" fill="#334155">Lịch sử xuất từ e-banking</text>

    <rect x="1190" y="75" width="280" height="85" rx="8" fill="#f8fafc" stroke="#cbd5e1"/>
    <text x="1205" y="102" font-size="14" font-weight="800" fill="#334155">📱 Android Outbox / PUSH</text>
    <text x="1205" y="125" font-size="12" font-weight="500" fill="#334155">Notification Listener Room DB,</text>
    <text x="1205" y="145" font-size="12" font-weight="500" fill="#334155">Encrypted bridge sync queue</text>
  </g>

  <!-- Layer 2: Extraction -->
  <g transform="translate(50, 310)">
    <rect width="1500" height="165" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow4)"/>
    <rect x="0" y="0" width="80" height="165" rx="12" fill="#0284c7"/>
    <path d="M68 0 h12 v165 h-12 z" fill="#0284c7"/>
    <text x="40" y="90" font-size="32" font-weight="900" fill="#ffffff" text-anchor="middle">2</text>

    <text x="110" y="38" font-size="16" font-weight="800" fill="#0369a1">TRÍCH XUẤT DỮ LIỆU ĐỘC LẬP (DATA EXTRACTION &amp; INGESTION PIPELINE)</text>
    <text x="110" y="60" font-size="13" font-weight="500" fill="#64748b">Tách cấu trúc văn bản thô, nhận diện ma trận tọa độ và chuyển đổi định dạng</text>

    <rect x="110" y="75" width="430" height="75" rx="8" fill="#f8fafc" stroke="#94a3b8"/>
    <text x="125" y="100" font-size="14" font-weight="800" fill="#1e293b">Windows WinRT 3-Pass OCR (recognize-screenshot.ps1)</text>
    <text x="125" y="122" font-size="12" font-weight="500" fill="#475569">Gom cụm tọa độ (Y_bucket, X) bảo đảm dòng ngày/tên/tiền thẳng hàng</text>
    <text x="125" y="140" font-size="11" font-weight="700" fill="#0284c7">Linux Container Fallback: Tesseract OCR (vie+eng) hoặc Gemini Vision</text>

    <rect x="560" y="75" width="440" height="75" rx="8" fill="#f8fafc" stroke="#94a3b8"/>
    <text x="575" y="100" font-size="14" font-weight="800" fill="#1e293b">CSV Streaming Parser (src/runtime/imports.ts)</text>
    <text x="575" y="122" font-size="12" font-weight="500" fill="#475569">Xử lý khối lớn dòng sao kê, bắt lỗi lệch cột, hỗ trợ mã hóa UTF-8/CRLF</text>
    <text x="575" y="140" font-size="11" font-weight="700" fill="#0284c7">Batch Ingestion với Transaction Rollback nếu có dòng corrupt</text>

    <rect x="1020" y="75" width="450" height="75" rx="8" fill="#f8fafc" stroke="#94a3b8"/>
    <text x="1035" y="100" font-size="14" font-weight="800" fill="#1e293b">Market Feeds Ingestion (live-market.ts &amp; worker-gateway.ts)</text>
    <text x="1035" y="122" font-size="12" font-weight="500" fill="#475569">Trích xuất JSON từ CoinGecko &amp; fallback snapshot, tính giá Vàng theo chỉ/lượng</text>
    <text x="1035" y="140" font-size="11" font-weight="700" fill="#d97706">Polling 15s có gắn ETag &amp; D1 Cache chống cạn kiệt rate-limit</text>
  </g>

  <!-- Layer 3: Quality & Normalization -->
  <g transform="translate(50, 500)">
    <rect width="1500" height="165" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow4)"/>
    <rect x="0" y="0" width="80" height="165" rx="12" fill="#0284c7"/>
    <path d="M68 0 h12 v165 h-12 z" fill="#0284c7"/>
    <text x="40" y="90" font-size="32" font-weight="900" fill="#ffffff" text-anchor="middle">3</text>

    <text x="110" y="38" font-size="16" font-weight="800" fill="#0369a1">CHUẨN HÓA DỮ LIỆU &amp; CHẤT LƯỢNG (DATA QUALITY, MDM &amp; RULES)</text>
    <text x="110" y="60" font-size="13" font-weight="500" fill="#64748b">Làm sạch nhiễu OCR, chuẩn hóa Unicode NFD, tự động gắn nhãn và chống ghi trùng</text>

    <rect x="110" y="75" width="430" height="75" rx="8" fill="#f0fdf4" stroke="#86efac"/>
    <text x="125" y="100" font-size="14" font-weight="800" fill="#15803d">Quy tắc Đối tác #Tag (src/domain/tag-rules.ts)</text>
    <text x="125" y="122" font-size="12" font-weight="500" fill="#334155">Khớp tên đối tác (vd: "NGUYEN DUY LONG" → #ăn_uống, Tiền mặt)</text>
    <text x="125" y="140" font-size="11" font-weight="700" fill="#15803d">Tự nhớ thói quen chi tiêu của người dùng</text>

    <rect x="560" y="75" width="440" height="75" rx="8" fill="#f0fdf4" stroke="#86efac"/>
    <text x="575" y="100" font-size="14" font-weight="800" fill="#15803d">Chuẩn hóa Unicode NFD &amp; Chuyển đổi Số nguyên</text>
    <text x="575" y="122" font-size="12" font-weight="500" fill="#334155">Hàm fold() giải quyết lỗi dấu tiếng Việt khi OCR thiếu font</text>
    <text x="575" y="140" font-size="11" font-weight="700" fill="#15803d">exact.ts: Chuyển toàn bộ số tiền sang số nguyên VND (Integer cents)</text>

    <rect x="1020" y="75" width="450" height="75" rx="8" fill="#f0fdf4" stroke="#86efac"/>
    <text x="1035" y="100" font-size="14" font-weight="800" fill="#15803d">Lọc Trùng &amp; Ranh giới Review (Review Queue Gate)</text>
    <text x="1035" y="122" font-size="12" font-weight="500" fill="#334155">Idempotency Key: Ngăn bấm lưu 2 lần tạo 2 giao dịch trùng lặp</text>
    <text x="1035" y="140" font-size="11" font-weight="700" fill="#15803d">Đủ thông tin → Ghi sổ ngay; Thiếu thông tin → Treo màn hình Review</text>
  </g>

  <!-- Layer 4: Storage & Ledger Integration -->
  <g transform="translate(50, 690)">
    <rect width="1500" height="175" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow4)"/>
    <rect x="0" y="0" width="80" height="175" rx="12" fill="#059669"/>
    <path d="M68 0 h12 v175 h-12 z" fill="#059669"/>
    <text x="40" y="95" font-size="32" font-weight="900" fill="#ffffff" text-anchor="middle">4</text>

    <text x="110" y="38" font-size="16" font-weight="800" fill="#047857">TÍCH HỢP SỔ CÁI BẤT BIẾN (CORE TRANSACTIONAL LEDGER &amp; RLS)</text>
    <text x="110" y="60" font-size="13" font-weight="500" fill="#64748b">Cơ sở dữ liệu ACID PostgreSQL 16 (87 bảng, 1001 cột) được bảo vệ bằng Row-Level Security</text>

    <rect x="110" y="75" width="430" height="85" rx="8" fill="#f0fdf4" stroke="#86efac"/>
    <text x="125" y="100" font-size="14" font-weight="800" fill="#15803d">Sổ cái Kế toán kép (Double-Entry Ledger)</text>
    <text x="125" y="122" font-size="12" font-weight="500" fill="#334155">Mọi giao dịch gồm ít nhất 2 bút toán: Nợ (Debit) và Có (Credit)</text>
    <text x="125" y="140" font-size="12" font-weight="500" fill="#334155">Ràng buộc Invariant: Tổng Nợ = Tổng Có tại mọi thời điểm</text>
    <text x="125" y="155" font-size="11" font-weight="700" fill="#15803d">posting.ts: Không có tiền tự sinh ra hoặc mất đi</text>

    <rect x="560" y="75" width="440" height="85" rx="8" fill="#f0fdf4" stroke="#86efac"/>
    <text x="575" y="100" font-size="14" font-weight="800" fill="#15803d">Phân tách Schemas &amp; Quyền truy cập Role</text>
    <text x="575" y="122" font-size="12" font-weight="500" fill="#334155">public: Dữ liệu tài chính, tài khoản, giao dịch, danh mục đầu tư</text>
    <text x="575" y="140" font-size="12" font-weight="500" fill="#334155">fw_control: Hàng đợi jobs, lease, timeout, heartbeat cho worker</text>
    <text x="575" y="155" font-size="11" font-weight="700" fill="#15803d">fw_ops: Khóa an toàn, metadata kiểm toán, cấm user đọc</text>

    <rect x="1020" y="75" width="450" height="85" rx="8" fill="#f0fdf4" stroke="#86efac"/>
    <text x="1035" y="100" font-size="14" font-weight="800" fill="#15803d">Bảo chứng Khóa Niêm phong (004_ledger_seals.sql)</text>
    <text x="1035" y="122" font-size="12" font-weight="500" fill="#334155">Chuỗi băm liên kết SHA-256 (Hash Chain) cho từng kỳ kế toán</text>
    <text x="1035" y="140" font-size="12" font-weight="500" fill="#334155">Bất kỳ hành vi sửa lén bản ghi cũ trong database sẽ làm đứt chuỗi</text>
    <text x="1035" y="155" font-size="11" font-weight="700" fill="#15803d">Phát hiện gian lận và can thiệp trái phép ngay lập tức</text>
  </g>

  <!-- Layer 5: Analytics & Discovery -->
  <g transform="translate(50, 890)">
    <rect width="1500" height="165" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow4)"/>
    <rect x="0" y="0" width="80" height="165" rx="12" fill="#7c3aed"/>
    <path d="M68 0 h12 v165 h-12 z" fill="#7c3aed"/>
    <text x="40" y="90" font-size="32" font-weight="900" fill="#ffffff" text-anchor="middle">5</text>

    <text x="110" y="38" font-size="16" font-weight="800" fill="#6d28d9">MÔ HÌNH PHÂN TÍCH &amp; RA QUYẾT ĐỊNH (ANALYTICS, FORECAST &amp; AI RETRIEVAL)</text>
    <text x="110" y="60" font-size="13" font-weight="500" fill="#64748b">Tổng hợp dòng tiền thời gian thực, mô phỏng dự báo an toàn quỹ và trích xuất sự thật cho AI</text>

    <rect x="110" y="75" width="430" height="75" rx="8" fill="#faf5ff" stroke="#e9d5ff"/>
    <text x="125" y="100" font-size="14" font-weight="800" fill="#6d28d9">Mô hình Định lượng Dòng tiền (ai-advisor.ts)</text>
    <text x="125" y="122" font-size="12" font-weight="500" fill="#334155">Tỷ lệ Tiết kiệm (Savings Rate) = (Thu - Chi) / Thu</text>
    <text x="125" y="140" font-size="11" font-weight="700" fill="#6d28d9">Quỹ dự phòng khẩn cấp = Số dư an toàn / Chi tiêu trung bình tháng</text>

    <rect x="560" y="75" width="440" height="75" rx="8" fill="#faf5ff" stroke="#e9d5ff"/>
    <text x="575" y="100" font-size="14" font-weight="800" fill="#6d28d9">Bộ Mô phỏng Quyết định Chi tiêu ("Có nên mua X?")</text>
    <text x="575" y="122" font-size="12" font-weight="500" fill="#334155">Tính toán lại Runway nếu xuất quỹ X triệu đồng</text>
    <text x="575" y="140" font-size="11" font-weight="700" fill="#6d28d9">Cảnh báo nếu quỹ dự phòng tụt xuống dưới 3 tháng chi tiêu</text>

    <rect x="1020" y="75" width="450" height="75" rx="8" fill="#faf5ff" stroke="#e9d5ff"/>
    <text x="1035" y="100" font-size="14" font-weight="800" fill="#6d28d9">Grounding Retriever cho LLM (grounded-renderer.ts)</text>
    <text x="1035" y="122" font-size="12" font-weight="500" fill="#334155">Lấy các con số thực từ sổ cái truyền vào Prompt</text>
    <text x="1035" y="140" font-size="11" font-weight="700" fill="#6d28d9">Ngăn chặn triệt để hiện tượng AI ảo giác (Hallucination)</text>
  </g>

  <!-- Layer 6: Visualization & Cold Archival -->
  <g transform="translate(50, 1080)">
    <rect width="1500" height="230" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" filter="url(#shadow4)"/>
    <rect x="0" y="0" width="80" height="230" rx="12" fill="#d97706"/>
    <path d="M68 0 h12 v230 h-12 z" fill="#d97706"/>
    <text x="40" y="120" font-size="32" font-weight="900" fill="#ffffff" text-anchor="middle">6</text>

    <text x="110" y="38" font-size="16" font-weight="800" fill="#b45309">HIỂN THỊ TRỰC QUAN &amp; SAO LƯU DÀI HẠN (SERVING, UI &amp; ARCHIVAL)</text>
    <text x="110" y="60" font-size="13" font-weight="500" fill="#64748b">Cung cấp báo cáo tương tác cho người dùng và lưu trữ bản sao dự phòng mã hóa off-site</text>

    <!-- Apps & Dashboards -->
    <rect x="110" y="80" width="320" height="130" rx="8" fill="#fffbeb" stroke="#fde68a"/>
    <text x="125" y="108" font-size="15" font-weight="800" fill="#b45309">Bảng điều khiển Trang chủ (/home)</text>
    <text x="125" y="132" font-size="12" font-weight="500" fill="#334155">• Tổng tài sản thực tế (Net Worth)</text>
    <text x="125" y="152" font-size="12" font-weight="500" fill="#334155">• Biểu đồ Cashflow Chart &amp; Top chi tiêu</text>
    <text x="125" y="172" font-size="12" font-weight="500" fill="#334155">• Top 2 Smart Insights khuyên dùng ngay</text>
    <text x="125" y="195" font-size="11" font-weight="700" fill="#b45309">Responsive Mobile &amp; Desktop</text>

    <rect x="460" y="80" width="320" height="130" rx="8" fill="#fffbeb" stroke="#fde68a"/>
    <text x="475" y="108" font-size="15" font-weight="800" fill="#b45309">AI Decision Studio (/ai)</text>
    <text x="475" y="132" font-size="12" font-weight="500" fill="#334155">• Bộ mô phỏng mua sắm tương tác</text>
    <text x="475" y="152" font-size="12" font-weight="500" fill="#334155">• Bộ phân bổ tiền nhàn rỗi (Vàng/Cổ/Tiết kiệm)</text>
    <text x="475" y="172" font-size="12" font-weight="500" fill="#334155">• Trò chuyện cố vấn tài chính Gemini/Ollama</text>
    <text x="475" y="195" font-size="11" font-weight="700" fill="#b45309">Định lượng 100% chính xác</text>

    <rect x="810" y="80" width="320" height="130" rx="8" fill="#fffbeb" stroke="#fde68a"/>
    <text x="825" y="108" font-size="15" font-weight="800" fill="#b45309">Quản lý Giao dịch (/transactions)</text>
    <text x="825" y="132" font-size="12" font-weight="500" fill="#334155">• Lọc theo tài khoản, danh mục, thời gian</text>
    <text x="825" y="152" font-size="12" font-weight="500" fill="#334155">• Hộp thoại Ghi nhanh tiền mặt &amp; Kiểm đếm</text>
    <text x="825" y="172" font-size="12" font-weight="500" fill="#334155">• Quét ảnh bill TPBank / ZaloPay 1-click</text>
    <text x="825" y="195" font-size="11" font-weight="700" fill="#b45309">Chỉnh sửa trực tiếp trên giao diện</text>

    <rect x="1160" y="80" width="310" height="130" rx="8" fill="#f8fafc" stroke="#94a3b8"/>
    <text x="1175" y="108" font-size="15" font-weight="800" fill="#1e293b">Lưu trữ Lạnh Backblaze B2 ($0)</text>
    <text x="1175" y="132" font-size="12" font-weight="500" fill="#334155">• File pg_dump nén gzip level 9</text>
    <text x="1175" y="152" font-size="12" font-weight="500" fill="#334155">• Mã hóa AES-256-GCM không thể xem trộm</text>
    <text x="1175" y="172" font-size="12" font-weight="500" fill="#334155">• Giữ 7 bản sao gần nhất (Zero Egress)</text>
    <text x="1175" y="195" font-size="11" font-weight="700" fill="#dc2626">Diễn tập khôi phục hàng tháng</text>
  </g>
</svg>
`;
}

// -------------------------------------------------------------
// DIAGRAM 5: Security Architecture (AWS VPC / Defense-in-Depth)
// -------------------------------------------------------------
function buildDiagram5() {
  const width = 1600;
  const height = 1350;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#0f172a; font-family:'Segoe UI',Roboto,Helvetica,sans-serif;">
  <defs>
    <filter id="glow-sec" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="0" stdDeviation="10" flood-color="#38bdf8" flood-opacity="0.3"/>
    </filter>
  </defs>

  <!-- Header -->
  <rect x="0" y="0" width="${width}" height="90" fill="#1e293b" stroke="#334155" stroke-width="1"/>
  <text x="50" y="44" font-size="26" font-weight="800" fill="#f8fafc">5. SECURITY ARCHITECTURE (MULTI-TIER DEFENSE-IN-DEPTH)</text>
  <text x="50" y="72" font-size="15" font-weight="500" fill="#94a3b8">Kiến trúc Bảo mật Đa tầng: Biên mạng Edge • Vùng DMZ • Container Sandbox • Mật mã học • Phân lập Cơ sở dữ liệu • DevSecOps CI</text>
  <rect x="1380" y="28" width="170" height="34" rx="17" fill="#0369a1"/>
  <text x="1465" y="50" font-size="13" font-weight="700" fill="#ffffff" text-anchor="middle">SOP-PROD-01 • G3/G10</text>

  <!-- Main Security Boundary Container (VPC Style) -->
  <rect x="50" y="115" width="1500" height="1200" rx="18" fill="#1e293b" stroke="#38bdf8" stroke-width="2" filter="url(#glow-sec)"/>
  <text x="80" y="155" font-size="18" font-weight="800" fill="#38bdf8">FINWEAVE DEFENSE PERIMETER • RANH GIỚI BẢO MẬT &amp; CÔ LẬP ĐA TẦNG</text>

  <!-- Zone 1: Edge & Network Perimeter -->
  <g transform="translate(80, 180)">
    <rect width="1440" height="155" rx="12" fill="#0f172a" stroke="#0ea5e9" stroke-width="1.5"/>
    <rect x="20" y="12" width="280" height="30" rx="6" fill="#0369a1"/>
    <text x="30" y="32" font-size="13" font-weight="800" fill="#ffffff">ZONE 1: EDGE &amp; NETWORK PERIMETER</text>

    <!-- Edge Controls -->
    <rect x="20" y="55" width="330" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="35" y="80" font-size="14" font-weight="800" fill="#38bdf8">Cloudflare WAF &amp; DDoS Shield</text>
    <text x="35" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Chống tấn công từ chối dịch vụ L3/L4/L7</text>
    <text x="35" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Chặn bot độc hại, quét lỗ hổng tự động</text>

    <rect x="375" y="55" width="330" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="390" y="80" font-size="14" font-weight="800" fill="#38bdf8">Mã hóa TLS 1.3 &amp; Edge SSL</text>
    <text x="390" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Bắt buộc HTTPS toàn diện</text>
    <text x="390" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Strict-Transport-Security (HSTS 1 năm)</text>

    <rect x="730" y="55" width="330" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="745" y="80" font-size="14" font-weight="800" fill="#38bdf8">Chính sách CORS Chặt chẽ</text>
    <text x="745" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Cấm hoàn toàn Origin: * khi có cookie</text>
    <text x="745" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Chỉ cho phép domain .pages.dev &amp; localhost</text>

    <rect x="1085" y="55" width="335" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="1100" y="80" font-size="14" font-weight="800" fill="#38bdf8">Strict HTTP Headers</text>
    <text x="1100" y="102" font-size="12" font-weight="500" fill="#94a3b8">• X-Content-Type-Options: nosniff</text>
    <text x="1100" y="122" font-size="12" font-weight="500" fill="#94a3b8">• X-Frame-Options: DENY (Chống Clickjacking)</text>
  </g>

  <!-- Zone 2: Demilitarized Zone & Ingress -->
  <g transform="translate(80, 355)">
    <rect width="1440" height="155" rx="12" fill="#0f172a" stroke="#6366f1" stroke-width="1.5"/>
    <rect x="20" y="12" width="300" height="30" rx="6" fill="#4338ca"/>
    <text x="30" y="32" font-size="13" font-weight="800" fill="#ffffff">ZONE 2: INGRESS CONTROL &amp; TUNNEL (DMZ)</text>

    <rect x="20" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="35" y="80" font-size="14" font-weight="800" fill="#a5b4fc">Cloudflare Tunnel (cloudflared Daemon)</text>
    <text x="35" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Không cần mở bất kỳ cổng Inbound nào (Port 80/443 đóng)</text>
    <text x="35" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Thiết lập kết nối mã hóa outbound tới Edge Cloudflare</text>

    <rect x="490" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="505" y="80" font-size="14" font-weight="800" fill="#a5b4fc">Loopback Address Binding (127.0.0.1)</text>
    <text x="505" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Fastify Backend chỉ lắng nghe trên cổng 127.0.0.1:4310</text>
    <text x="505" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Chặn hoàn toàn kẻ tấn công từ bên ngoài dò quét IP máy chủ</text>

    <rect x="960" y="55" width="460" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="975" y="80" font-size="14" font-weight="800" fill="#a5b4fc">Giới hạn Tải &amp; Dung lượng (Rate/Size Limit)</text>
    <text x="975" y="102" font-size="12" font-weight="500" fill="#94a3b8">• client_max_body_size: 12MB cho upload ảnh hóa đơn</text>
    <text x="975" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Rate limit IP ngăn chặn tấn công DoS và brute-force</text>
  </g>

  <!-- Zone 3: Container Sandbox & Runtime Failsafe -->
  <g transform="translate(80, 530)">
    <rect width="1440" height="155" rx="12" fill="#0f172a" stroke="#10b981" stroke-width="1.5"/>
    <rect x="20" y="12" width="340" height="30" rx="6" fill="#065f46"/>
    <text x="30" y="32" font-size="13" font-weight="800" fill="#ffffff">ZONE 3: CONTAINER SANDBOX &amp; RUNTIME GATE</text>

    <rect x="20" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="35" y="80" font-size="14" font-weight="800" fill="#6ee7b7">Container Hardening (docker-compose.yml)</text>
    <text x="35" y="102" font-size="12" font-weight="500" fill="#94a3b8">• cap_drop: [ALL] (Tước bỏ toàn bộ đặc quyền Linux Root)</text>
    <text x="35" y="122" font-size="12" font-weight="500" fill="#94a3b8">• no-new-privileges: true • Chạy dưới user 'node' và 'nginx'</text>

    <rect x="490" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="505" y="80" font-size="14" font-weight="800" fill="#6ee7b7">Hàng rào Fail-Closed (config.ts)</text>
    <text x="505" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Bắt buộc kiểm tra biến môi trường nằm trong allowlist FW_*</text>
    <text x="505" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Kiểm tra quyền file secret chmod 600, kích thước &lt; 16KB</text>

    <rect x="960" y="55" width="460" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="975" y="80" font-size="14" font-weight="800" fill="#6ee7b7">Cô lập Quyền Tiến trình (Profile Isolation)</text>
    <text x="975" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Tách FW_PROFILE=user vs FW_PROFILE=ops</text>
    <text x="975" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Tiến trình Ops không bao giờ được cấp kết nối vào Finance DB</text>
  </g>

  <!-- Zone 4: Identity & Cryptographic Security -->
  <g transform="translate(80, 705)">
    <rect width="1440" height="155" rx="12" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5"/>
    <rect x="20" y="12" width="360" height="30" rx="6" fill="#92400e"/>
    <text x="30" y="32" font-size="13" font-weight="800" fill="#ffffff">ZONE 4: IDENTITY &amp; CRYPTOGRAPHIC CONTROLS</text>

    <rect x="20" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="35" y="80" font-size="14" font-weight="800" fill="#fcd34d">Email One-Time Password (OTP)</text>
    <text x="35" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Không lưu mật khẩu text tĩnh, loại bỏ nguy cơ lộ credential</text>
    <text x="35" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Mã 6 số có thời hạn sống 5 phút, giới hạn 3 lần gõ sai</text>

    <rect x="490" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="505" y="80" font-size="14" font-weight="800" fill="#fcd34d">HMAC &amp; Chống Tấn công Phát lại (Replay Shield)</text>
    <text x="505" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Khóa 256-bit pepper và replayKey riêng biệt trong secret.json</text>
    <text x="505" y="122" font-size="12" font-weight="500" fill="#94a3b8">• HMAC chữ ký request chặn kẻ xấu copy request để gửi lại</text>

    <rect x="960" y="55" width="460" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="975" y="80" font-size="14" font-weight="800" fill="#fcd34d">Phiên Đăng nhập An toàn (Session Tokens)</text>
    <text x="975" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Cookie HttpOnly, Secure, SameSite=Strict</text>
    <text x="975" y="122" font-size="12" font-weight="500" fill="#94a3b8">• JavaScript trong trình duyệt không thể đọc được session cookie</text>
  </g>

  <!-- Zone 5: Database Isolation & Ledger Seals -->
  <g transform="translate(80, 880)">
    <rect width="1440" height="155" rx="12" fill="#0f172a" stroke="#ec4899" stroke-width="1.5"/>
    <rect x="20" y="12" width="370" height="30" rx="6" fill="#9d174d"/>
    <text x="30" y="32" font-size="13" font-weight="800" fill="#ffffff">ZONE 5: DATA ISOLATION &amp; ROW-LEVEL SECURITY</text>

    <rect x="20" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="35" y="80" font-size="14" font-weight="800" fill="#f472b6">Row-Level Security (PostgreSQL RLS)</text>
    <text x="35" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Ràng buộc dữ liệu ở cấp độ nhân PostgreSQL</text>
    <text x="35" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Người dùng A tuyệt đối không thể truy vấn được dữ liệu của B</text>

    <rect x="490" y="55" width="445" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="505" y="80" font-size="14" font-weight="800" fill="#f472b6">Quyền Database Tối thiểu (Principle of Least Privilege)</text>
    <text x="505" y="102" font-size="12" font-weight="500" fill="#94a3b8">• finweave_app không có quyền SUPERUSER hay BYPASSRLS</text>
    <text x="505" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Không cấp quyền DROP DATABASE hay ALTER USER trong runtime</text>

    <rect x="960" y="55" width="460" height="85" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="975" y="80" font-size="14" font-weight="800" fill="#f472b6">Khóa Niêm phong Sổ cái (Ledger Seals Hash Chain)</text>
    <text x="975" y="102" font-size="12" font-weight="500" fill="#94a3b8">• Bút toán sổ cái được băm nối tiếp nhau bằng SHA-256</text>
    <text x="975" y="122" font-size="12" font-weight="500" fill="#94a3b8">• Chống sửa trộm lịch sử giao dịch ngay cả khi chiếm được DB</text>
  </g>

  <!-- Zone 6: DevSecOps CI Gate & Cold Encryption -->
  <g transform="translate(80, 1055)">
    <rect width="1440" height="230" rx="12" fill="#0f172a" stroke="#e11d48" stroke-width="1.5"/>
    <rect x="20" y="12" width="370" height="30" rx="6" fill="#881337"/>
    <text x="30" y="32" font-size="13" font-weight="800" fill="#ffffff">ZONE 6: DEVSECOPS &amp; ENCRYPTED DISASTER RECOVERY</text>

    <!-- CI/CD Security Hygiene Gate -->
    <rect x="20" y="55" width="680" height="155" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="35" y="85" font-size="15" font-weight="800" fill="#fb7185">CI/CD Security Hygiene Gate (.github/workflows/ci-cd-production.yml)</text>
    <text x="35" y="112" font-size="13" font-weight="500" fill="#cbd5e1">• Quét Regex tự động phát hiện rò rỉ API Keys (Gemini, Neon DB URI, Backblaze B2 Keys)</text>
    <text x="35" y="135" font-size="13" font-weight="500" fill="#cbd5e1">• Kiểm tra cấm CORS wildcard origin: '*' trong mã nguồn Backend</text>
    <text x="35" y="158" font-size="13" font-weight="500" fill="#cbd5e1">• Kiểm tra tính toàn vẹn chữ ký SHA-256 mã nguồn hợp đồng (verify-pins.ts)</text>
    <text x="35" y="180" font-size="12" font-weight="700" fill="#f43f5e">Tự động HỦY BỎ build nếu phát hiện bất kỳ dấu hiệu rò rỉ bảo mật nào</text>

    <!-- Backup Encryption -->
    <rect x="730" y="55" width="690" height="155" rx="8" fill="#1e293b" stroke="#334155"/>
    <text x="745" y="85" font-size="15" font-weight="800" fill="#fb7185">Mã hóa Đầu-Cuối Sao lưu (AES-256-GCM / GPG Symmetric)</text>
    <text x="745" y="112" font-size="13" font-weight="500" fill="#cbd5e1">• Tệp sao lưu pg_dump được nén và mã hóa bằng AES-256-GCM trước khi rời máy</text>
    <text x="745" y="135" font-size="13" font-weight="500" fill="#cbd5e1">• Đẩy lên Backblaze B2 Private Bucket qua giao thức S3 an toàn</text>
    <text x="745" y="158" font-size="13" font-weight="500" fill="#cbd5e1">• Restore Drill tự động giải mã, kiểm tra AuthTag và đối soát 100% số dòng bảng</text>
    <text x="745" y="180" font-size="12" font-weight="700" fill="#10b981">Đạt tiêu chuẩn Phục hồi Thảm họa SOP-PROD-01 Exit Gate G12</text>
  </g>
</svg>
`;
}

// -------------------------------------------------------------
// DIAGRAM 6: AI Architecture (The $0 AI Architecture Stack 2026)
// -------------------------------------------------------------
function buildDiagram6() {
  const width = 1600;
  const height = 1350;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#f8fafc; font-family:'Segoe UI',Roboto,Helvetica,sans-serif;">
  <defs>
    <filter id="shadow6" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="6" stdDeviation="12" flood-color="#0f172a" flood-opacity="0.07"/>
    </filter>
    <marker id="arr6" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <path d="M0,0 L8,3 L0,6 Z" fill="#0284c7"/>
    </marker>
    <marker id="arr6-green" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <path d="M0,0 L8,3 L0,6 Z" fill="#059669"/>
    </marker>
    <marker id="arr6-purple" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <path d="M0,0 L8,3 L0,6 Z" fill="#7c3aed"/>
    </marker>
  </defs>

  <!-- Header -->
  <rect x="0" y="0" width="${width}" height="100" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
  <text x="50" y="44" font-size="28" font-weight="900" fill="#0f172a">THE $0 AI ARCHITECTURE STACK — FINWEAVE 2026 EDITION</text>
  <text x="50" y="74" font-size="15" font-weight="500" fill="#64748b">Kiến trúc AI Hybrid 2 tầng: Tầng Định lượng Nội bộ (Zero-Hallucination) • Tầng LLM Tư vấn Tổng hợp (BYO Key / Local Ollama) • Bounded ToolGateway</text>
  <rect x="1440" y="32" width="110" height="36" rx="18" fill="#e0f2fe"/>
  <text x="1495" y="55" font-size="16" font-weight="800" fill="#0284c7" text-anchor="middle">$0 STACK</text>

  <!-- Left Sidebar: Observability & Guardrails -->
  <g transform="translate(50, 125)">
    <rect width="180" height="1180" rx="14" fill="#0f172a" filter="url(#shadow6)"/>
    <text x="90" y="50" font-size="16" font-weight="800" fill="#38bdf8" text-anchor="middle">OBSERVABILITY &amp;</text>
    <text x="90" y="72" font-size="16" font-weight="800" fill="#38bdf8" text-anchor="middle">GUARDRAILS</text>

    <g transform="translate(15, 110)">
      <rect width="150" height="130" rx="8" fill="#1e293b"/>
      <text x="15" y="28" font-size="13" font-weight="700" fill="#f8fafc">PII Redaction</text>
      <text x="15" y="50" font-size="11" font-weight="400" fill="#94a3b8">• Ẩn danh hóa số thẻ, họ tên trước khi gửi LLM</text>
      <text x="15" y="85" font-size="11" font-weight="400" fill="#94a3b8">• Không gửi số dư nhạy cảm sang bên thứ 3</text>
    </g>

    <g transform="translate(15, 260)">
      <rect width="150" height="130" rx="8" fill="#1e293b"/>
      <text x="15" y="28" font-size="13" font-weight="700" fill="#f8fafc">Rate Limiter</text>
      <text x="15" y="50" font-size="11" font-weight="400" fill="#94a3b8">• Tối đa 15 query/phút cho chat tư vấn</text>
      <text x="15" y="85" font-size="11" font-weight="400" fill="#94a3b8">• Bảo đảm không vượt quota miễn phí</text>
    </g>

    <g transform="translate(15, 410)">
      <rect width="150" height="140" rx="8" fill="#1e293b"/>
      <text x="15" y="28" font-size="13" font-weight="700" fill="#f8fafc">Eval Test Suite</text>
      <text x="15" y="50" font-size="11" font-weight="400" fill="#94a3b8">• cases.ts: Bộ 17 ca thử nghiệm AI</text>
      <text x="15" y="85" font-size="11" font-weight="400" fill="#94a3b8">• fixtures.ts: Held-out benchmark dataset</text>
    </g>

    <g transform="translate(15, 570)">
      <rect width="150" height="130" rx="8" fill="#1e293b"/>
      <text x="15" y="28" font-size="13" font-weight="700" fill="#f8fafc">Audit Trail</text>
      <text x="15" y="50" font-size="11" font-weight="400" fill="#94a3b8">• Ghi lại mọi đề xuất của Agent vào bảng audit</text>
      <text x="15" y="85" font-size="11" font-weight="400" fill="#94a3b8">• Truy vết trách nhiệm khi có sai sót</text>
    </g>

    <g transform="translate(15, 720)">
      <rect width="150" height="130" rx="8" fill="#1e293b"/>
      <text x="15" y="28" font-size="13" font-weight="700" fill="#f8fafc">Grafana Loki</text>
      <text x="15" y="50" font-size="11" font-weight="400" fill="#94a3b8">• Stream log OTLP về Grafana Cloud Free</text>
      <text x="15" y="85" font-size="11" font-weight="400" fill="#94a3b8">• Cảnh báo lỗi 500 hoặc thời gian chờ AI cao</text>
    </g>

    <rect x="25" y="1120" width="130" height="32" rx="6" fill="#0284c7"/>
    <text x="90" y="1141" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">SOP-PROD-01 PASS</text>
  </g>

  <!-- Top: User Input & Frontend Layer -->
  <g transform="translate(260, 125)">
    <!-- User Input -->
    <rect width="320" height="110" rx="12" fill="#ffffff" stroke="#0284c7" stroke-width="2" filter="url(#shadow6)"/>
    <text x="25" y="38" font-size="16" font-weight="800" fill="#0369a1">👤 Yêu cầu Người dùng (User Input)</text>
    <text x="25" y="62" font-size="13" font-weight="500" fill="#334155">• Câu hỏi: "Tháng này tôi còn bao nhiêu tiền?"</text>
    <text x="25" y="82" font-size="13" font-weight="500" fill="#334155">• "Có nên chi 15 triệu mua laptop không?"</text>
    <text x="25" y="100" font-size="12" font-weight="600" fill="#0284c7">• Tải ảnh hóa đơn bank / ví điện tử</text>

    <!-- Arrow -->
    <path d="M320, 55 L380, 55" fill="none" stroke="#0284c7" stroke-width="3" marker-end="url(#arr6)"/>

    <!-- Frontend Layer -->
    <rect x="390" y="0" width="460" height="110" rx="12" fill="#ffffff" stroke="#0284c7" stroke-width="2" filter="url(#shadow6)"/>
    <text x="415" y="38" font-size="16" font-weight="800" fill="#0369a1">🖥️ Frontend Layer (Vite 8 + React 18)</text>
    <text x="415" y="62" font-size="13" font-weight="500" fill="#334155">• AiDecisionStudio.tsx: Bộ điều khiển mô phỏng tài chính</text>
    <text x="415" y="82" font-size="13" font-weight="500" fill="#334155">• Assistant.tsx: Khung chat cố vấn thông minh</text>
    <text x="415" y="100" font-size="12" font-weight="600" fill="#059669">• Lưu API Key trong localStorage trình duyệt (BYO Key $0)</text>

    <!-- Arrow -->
    <path d="M850, 55 L910, 55" fill="none" stroke="#0284c7" stroke-width="3" marker-end="url(#arr6)"/>

    <!-- Orchestrator Box -->
    <rect x="920" y="0" width="370" height="110" rx="12" fill="#f0f9ff" stroke="#0284c7" stroke-width="2" filter="url(#shadow6)"/>
    <text x="945" y="38" font-size="16" font-weight="800" fill="#0369a1">⚙️ AI Router &amp; Orchestrator</text>
    <text x="945" y="62" font-size="13" font-weight="500" fill="#334155">• src/services/ai-advisor.ts</text>
    <text x="945" y="82" font-size="13" font-weight="500" fill="#334155">• Phân luồng: Bài toán số học vs Bài toán ngôn ngữ</text>
    <text x="945" y="100" font-size="12" font-weight="700" fill="#0284c7">Không bao giờ để LLM tự tính toán số dư</text>
  </g>

  <!-- Big Decision Diamond -->
  <g transform="translate(850, 280)">
    <polygon points="150,0 300,70 150,140 0,70" fill="#fef3c7" stroke="#d97706" stroke-width="2.5" filter="url(#shadow6)"/>
    <text x="150" y="55" font-size="14" font-weight="800" fill="#92400e" text-anchor="middle">Cần tính toán số học</text>
    <text x="150" y="75" font-size="14" font-weight="800" fill="#92400e" text-anchor="middle">hay quy tắc tài chính?</text>
    <text x="150" y="95" font-size="12" font-weight="600" fill="#b45309" text-anchor="middle">(Deterministic Rule?)</text>
  </g>

  <!-- Branch YES (Left): Layer 1 Deterministic Quantitative Engine -->
  <g transform="translate(260, 460)">
    <!-- Arrow from Diamond Left -->
    <path d="M590, -110 L250, -110 L250, 0" fill="none" stroke="#059669" stroke-width="3" marker-end="url(#arr6-green)"/>
    <rect x="360" y="-125" width="60" height="24" rx="4" fill="#059669"/>
    <text x="390" y="-109" font-size="12" font-weight="800" fill="#ffffff" text-anchor="middle">YES</text>

    <!-- Box Layer 1 -->
    <rect width="500" height="380" rx="14" fill="#ffffff" stroke="#059669" stroke-width="2.5" filter="url(#shadow6)"/>
    <rect x="0" y="0" width="500" height="50" rx="14" fill="#ecfdf5"/>
    <path d="M0 35 h500 v15 h-500 z" fill="#ecfdf5"/>
    <text x="25" y="32" font-size="15" font-weight="800" fill="#047857">TẦNG 1: ĐỊNH LƯỢNG NỘI BỘ</text>
    <text x="430" y="32" font-size="14" font-weight="800" fill="#059669">$0 NET</text>

    <!-- Sub components inside Layer 1 -->
    <g transform="translate(20, 65)">
      <rect width="460" height="85" rx="8" fill="#f0fdf4" stroke="#86efac"/>
      <text x="15" y="26" font-size="14" font-weight="800" fill="#15803d">1. Lõi Số học Tuyệt đối (exact.ts &amp; posting.ts)</text>
      <text x="15" y="48" font-size="12" font-weight="500" fill="#334155">• Tính toán 100% bằng số nguyên VND (Integer Cents)</text>
      <text x="15" y="68" font-size="12" font-weight="500" fill="#334155">• Triệt tiêu sai số làm tròn số thực (Floating-Point drift)</text>
    </g>

    <g transform="translate(20, 160)">
      <rect width="460" height="95" rx="8" fill="#f0fdf4" stroke="#86efac"/>
      <text x="15" y="26" font-size="14" font-weight="800" fill="#15803d">2. Bộ Mô phỏng An toàn Quỹ ("Should I Spend X?")</text>
      <text x="15" y="48" font-size="12" font-weight="500" fill="#334155">• Tính số tháng an toàn chi tiêu còn lại nếu xuất quỹ X triệu</text>
      <text x="15" y="68" font-size="12" font-weight="500" fill="#334155">• Cảnh báo khẩn nếu Quỹ dự phòng &lt; 3 tháng chi phí tối thiểu</text>
      <text x="15" y="86" font-size="11" font-weight="700" fill="#059669">Thuật toán Monte Carlo dự báo dòng tiền</text>
    </g>

    <g transform="translate(20, 265)">
      <rect width="460" height="95" rx="8" fill="#f0fdf4" stroke="#86efac"/>
      <text x="15" y="26" font-size="14" font-weight="800" fill="#15803d">3. Bộ Phân bổ Tiền Nhàn rỗi (Capital Allocator)</text>
      <text x="15" y="48" font-size="12" font-weight="500" fill="#334155">• Công thức Tỷ lệ Vàng: 50% Tiết kiệm / 30% Vàng / 20% Cổ phiếu</text>
      <text x="15" y="68" font-size="12" font-weight="500" fill="#334155">• Tính toán số chỉ Vàng SJC / cổ phiếu VN30 mua được theo giá thực</text>
      <text x="15" y="86" font-size="11" font-weight="700" fill="#059669">Chạy 100% trên máy người dùng, không tốn Token/Mạng</text>
    </g>
  </g>

  <!-- Branch NO (Right): Bounded Agent & Tool Gateway -->
  <g transform="translate(800, 460)">
    <!-- Arrow from Diamond Right -->
    <path d="M1150, -110 L1450, -110 L1450, 0" fill="none" stroke="#7c3aed" stroke-width="3" marker-end="url(#arr6-purple)"/>
    <rect x="1270" y="-125" width="100" height="24" rx="4" fill="#7c3aed"/>
    <text x="1320" y="-109" font-size="12" font-weight="800" fill="#ffffff" text-anchor="middle">NO / TƯ VẤN</text>

    <!-- Box Layer 2: Tool Gateway -->
    <rect width="740" height="380" rx="14" fill="#ffffff" stroke="#7c3aed" stroke-width="2.5" filter="url(#shadow6)"/>
    <rect x="0" y="0" width="740" height="50" rx="14" fill="#faf5ff"/>
    <path d="M0 35 h740 v15 h-740 z" fill="#faf5ff"/>
    <text x="25" y="32" font-size="17" font-weight="800" fill="#6d28d9">TẦNG 2: BOUNDED AGENT RUNTIME &amp; TOOL GATEWAY</text>
    <text x="660" y="32" font-size="14" font-weight="800" fill="#7c3aed">$0 GATE</text>

    <!-- Sub components inside Layer 2 -->
    <g transform="translate(20, 65)">
      <rect width="695" height="95" rx="8" fill="#faf5ff" stroke="#d8b4fe"/>
      <text x="15" y="26" font-size="14" font-weight="800" fill="#6d28d9">1. Tool Gateway Có kiểm soát (finweave-backend/src/runtime/tool-gateway.ts)</text>
      <text x="15" y="48" font-size="12" font-weight="500" fill="#334155">• Allowlist công cụ được phép: get_balance, get_cashflow, get_spending_breakdown, get_market_quotes</text>
      <text x="15" y="68" font-size="12" font-weight="500" fill="#334155">• Tuyệt đối CẤM Agent gọi API xóa dữ liệu hoặc chuyển tiền thực tế</text>
      <text x="15" y="86" font-size="11" font-weight="700" fill="#7c3aed">Read-Only Tools &amp; Strict Parameter Schema Validation</text>
    </g>

    <g transform="translate(20, 170)">
      <rect width="695" height="95" rx="8" fill="#faf5ff" stroke="#d8b4fe"/>
      <text x="15" y="26" font-size="14" font-weight="800" fill="#6d28d9">2. Cơ chế Grounding Khóa số liệu Thực tế (grounded-renderer.ts)</text>
      <text x="15" y="48" font-size="12" font-weight="500" fill="#334155">• Trích xuất số dư sổ cái và chỉ số an toàn từ Tầng 1 làm bằng chứng chân lý</text>
      <text x="15" y="68" font-size="12" font-weight="500" fill="#334155">• Bắt buộc LLM phải lập luận dựa trên số thực, thay thế các con số giả định bằng số đã đối soát</text>
      <text x="15" y="86" font-size="11" font-weight="700" fill="#6d28d9">Phát hiện và loại bỏ câu trả lời mơ hồ, tự chế số liệu</text>
    </g>

    <g transform="translate(20, 275)">
      <rect width="695" height="85" rx="8" fill="#faf5ff" stroke="#d8b4fe"/>
      <text x="15" y="26" font-size="14" font-weight="800" fill="#6d28d9">3. Chỉ sinh Bản thảo Đề xuất (Draft-Only Writes - planning-drafts.ts)</text>
      <text x="15" y="48" font-size="12" font-weight="500" fill="#334155">• Khi gợi ý điều chỉnh ngân sách, Agent CHỈ được tạo record trong bảng draft_plans</text>
      <text x="15" y="68" font-size="12" font-weight="500" fill="#334155">• BẮT BUỘC người dùng bấm "Xác nhận &amp; Lưu" thì hệ thống mới phát lệnh vào sổ cái</text>
    </g>
  </g>

  <!-- Middle Bridge: Vision OCR Ingestion Pipeline -->
  <g transform="translate(260, 865)">
    <rect width="1280" height="120" rx="14" fill="#ffffff" stroke="#0284c7" stroke-width="2" filter="url(#shadow6)"/>
    <rect x="0" y="0" width="1280" height="40" rx="14" fill="#f0f9ff"/>
    <path d="M0 25 h1280 v15 h-1280 z" fill="#f0f9ff"/>
    <text x="25" y="26" font-size="15" font-weight="800" fill="#0369a1">📷 MULTIMODAL VISION OCR PIPELINE (TỰ ĐỘNG BÓC TÁCH GIAO DỊCH $0)</text>

    <g transform="translate(20, 50)">
      <rect width="390" height="55" rx="6" fill="#f8fafc" stroke="#cbd5e1"/>
      <text x="15" y="22" font-size="13" font-weight="700" fill="#0f172a">1. Phân tầng Bố cục 3-Pass</text>
      <text x="15" y="42" font-size="11" font-weight="500" fill="#475569">Gom nhóm tọa độ theo Y_bucket (30px), sắp xếp X trái-phải</text>
    </g>

    <g transform="translate(430, 50)">
      <rect width="400" height="55" rx="6" fill="#f8fafc" stroke="#cbd5e1"/>
      <text x="15" y="22" font-size="13" font-weight="700" fill="#0f172a">2. Thư viện Mẫu Bank &amp; Ví Điện tử</text>
      <text x="15" y="42" font-size="11" font-weight="500" fill="#475569">Nhận diện mẫu TPBank, Vietcombank, ZaloPay, MoMo, ShopeePay</text>
    </g>

    <g transform="translate(850, 50)">
      <rect width="410" height="55" rx="6" fill="#f8fafc" stroke="#cbd5e1"/>
      <text x="15" y="22" font-size="13" font-weight="700" fill="#0f172a">3. Gắn nhãn Đối tác Tự động</text>
      <text x="15" y="42" font-size="11" font-weight="500" fill="#475569">Tự đối chiếu tên thụ hưởng với tag_rules, đề xuất tài khoản nguồn</text>
    </g>
  </g>

  <!-- Bottom: LLM Engines ($0 Tier & Local) -->
  <g transform="translate(260, 1010)">
    <rect width="1280" height="155" rx="14" fill="#ffffff" stroke="#475569" stroke-width="2" filter="url(#shadow6)"/>
    <rect x="0" y="0" width="1280" height="42" rx="14" fill="#f1f5f9"/>
    <path d="M0 26 h1280 v16 h-1280 z" fill="#f1f5f9"/>
    <text x="25" y="28" font-size="16" font-weight="800" fill="#1e293b">🤖 LLM INFERENCE LAYER — HYBRID $0 OPTIONS</text>

    <!-- Option 1: Google Gemini 2.5 Flash -->
    <rect x="25" y="55" width="400" height="85" rx="8" fill="#f0f9ff" stroke="#0284c7"/>
    <text x="40" y="80" font-size="15" font-weight="800" fill="#0369a1">Google Gemini 2.5 Flash Free Tier</text>
    <text x="40" y="102" font-size="12" font-weight="500" fill="#334155">• Miễn phí 15 RPM, 1 Triệu token/ngày qua Google AI Studio</text>
    <text x="40" y="122" font-size="12" font-weight="500" fill="#334155">• Tốc độ phản hồi cực nhanh (&lt; 1 giây), văn phong tiếng Việt chuẩn</text>

    <!-- Option 2: Local Ollama -->
    <rect x="445" y="55" width="400" height="85" rx="8" fill="#f0fdf4" stroke="#16a34a"/>
    <text x="460" y="80" font-size="15" font-weight="800" fill="#15803d">Local Ollama (Qwen 2.5 / Llama 3)</text>
    <text x="460" y="102" font-size="12" font-weight="500" fill="#334155">• Chạy hoàn toàn trên máy tính cá nhân qua Start-Local-AI.cmd</text>
    <text x="460" y="122" font-size="12" font-weight="500" fill="#334155">• 100% Offline, bảo mật dữ liệu riêng tư tuyệt đối, $0 vĩnh viễn</text>

    <!-- Option 3: Rule-based fallback -->
    <rect x="865" y="55" width="390" height="85" rx="8" fill="#fffbeb" stroke="#d97706"/>
    <text x="880" y="80" font-size="15" font-weight="800" fill="#b45309">Rule-Based Advisor Fallback</text>
    <text x="880" y="102" font-size="12" font-weight="500" fill="#334155">• Tự động kích hoạt khi người dùng không có API Key hay Ollama</text>
    <text x="880" y="122" font-size="12" font-weight="500" fill="#334155">• Trả về khuyến nghị định lượng chính xác 100% không cần AI</text>
  </g>

  <!-- Bottom Line: Deployment Substrates -->
  <g transform="translate(260, 1185)">
    <rect width="1280" height="110" rx="12" fill="#0f172a" filter="url(#shadow6)"/>
    <text x="30" y="38" font-size="15" font-weight="800" fill="#38bdf8">NỀN TẢNG TRIỂN KHAI &amp; LƯU TRỮ TRẠNG THÁI ($0 INFRASTRUCTURE SUBSTRATES)</text>

    <text x="30" y="70" font-size="13" font-weight="500" fill="#e2e8f0">• Frontend: Cloudflare Pages (Static Free)  • Edge Gateway: Cloudflare Worker  • Database: Neon Serverless PostgreSQL 16 (RLS Free)</text>
    <text x="30" y="92" font-size="13" font-weight="500" fill="#e2e8f0">• Edge Cache: Cloudflare D1 (5GB SQLite Free)  • Backup: Backblaze B2 (10GB S3 Free)  • Observability: Grafana Cloud Free</text>
  </g>
</svg>
`;
}

// Generate files and render via Playwright
const diagrams = [
  { id: '01-system-context-diagram', title: 'System Context Diagram', fn: buildDiagram1, w: 1600, h: 1200 },
  { id: '02-web-application-architecture', title: 'Web Application Architecture', fn: buildDiagram2, w: 1800, h: 1350 },
  { id: '03-deployment-architecture', title: 'Deployment Architecture', fn: buildDiagram3, w: 1600, h: 1250 },
  { id: '04-data-architecture', title: 'Data Architecture', fn: buildDiagram4, w: 1600, h: 1350 },
  { id: '05-security-architecture', title: 'Security Architecture', fn: buildDiagram5, w: 1600, h: 1350 },
  { id: '06-ai-architecture', title: 'AI Architecture', fn: buildDiagram6, w: 1600, h: 1350 },
];

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  for (const d of diagrams) {
    console.log(`Rendering ${d.id}...`);
    const svg = d.fn();
    const svgPath1 = path.join(outDir1, `${d.id}.svg`);
    const pngPath1 = path.join(outDir1, `${d.id}.png`);
    const svgPath2 = path.join(outDir2, `${d.id}.svg`);
    const pngPath2 = path.join(outDir2, `${d.id}.png`);

    fs.writeFileSync(svgPath1, svg.trim());
    fs.writeFileSync(svgPath2, svg.trim());

    await page.setViewportSize({ width: d.w, height: d.h });
    await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f8fafc;">${svg}</body></html>`);
    await page.waitForTimeout(100);

    const buf = await page.screenshot({ fullPage: true, type: 'png' });
    fs.writeFileSync(pngPath1, buf);
    fs.writeFileSync(pngPath2, buf);
    console.log(`Saved: ${pngPath1} (${buf.length} bytes)`);
  }

  await browser.close();
  console.log('All 6 diagrams generated successfully!');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
