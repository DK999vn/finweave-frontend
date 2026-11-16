import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildDataFlowDiagram() {
  const width = 1680;
  const height = 1000;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arr-blue" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.5, 6 3.5, 0 6.5" fill="#0284c7"/>
    </marker>
    <marker id="arr-emerald" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.5, 6 3.5, 0 6.5" fill="#059669"/>
    </marker>
    <marker id="arr-purple" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.5, 6 3.5, 0 6.5" fill="#7c3aed"/>
    </marker>
    <marker id="arr-red" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.5, 6 3.5, 0 6.5" fill="#dc2626"/>
    </marker>
    <marker id="arr-amber" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.5, 6 3.5, 0 6.5" fill="#d97706"/>
    </marker>
    <marker id="arr-slate" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.5, 6 3.5, 0 6.5" fill="#475569"/>
    </marker>

    <!-- Filters -->
    <filter id="soft-shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.06"/>
    </filter>
    <filter id="card-shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.08"/>
    </filter>

    <!-- Background Pattern -->
    <pattern id="grid-dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="12" cy="12" r="0.75" fill="#cbd5e1" opacity="0.4"/>
    </pattern>
  </defs>

  <!-- Background Grid -->
  <rect width="${width}" height="${height}" fill="#f8fafc"/>
  <rect width="${width}" height="${height}" fill="url(#grid-dots)"/>

  <!-- ======================================================== -->
  <!-- 1. TOP HEADER BANNER (3 LIFECYCLE STAGES)                -->
  <!-- ======================================================== -->
  <g transform="translate(30, 20)">
    <!-- Stage 1 Header -->
    <rect x="0" y="0" width="530" height="46" rx="3" fill="#1e3a8a"/>
    <text x="265" y="28" font-size="14.5" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="1.2">DATA COLLECTION / INGESTION</text>

    <!-- Stage 2 Header -->
    <rect x="545" y="0" width="530" height="46" rx="3" fill="#0284c7"/>
    <text x="810" y="28" font-size="14.5" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="1.2">DATA STORAGE &amp; PROCESSING</text>

    <!-- Stage 3 Header -->
    <rect x="1090" y="0" width="530" height="46" rx="3" fill="#0369a1"/>
    <text x="1355" y="28" font-size="14.5" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="1.2">DATA USE / ANALYTICS &amp; TRANSFER</text>
  </g>

  <!-- Vertical Subtle Column Dividers -->
  <line x1="567" y1="75" x2="567" y2="925" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="6 4"/>
  <line x1="1112" y1="75" x2="1112" y2="925" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="6 4"/>


  <!-- ======================================================== -->
  <!-- STAGE 1: DATA COLLECTION / INGESTION                     -->
  <!-- ======================================================== -->

  <!-- Left Source Icons & Actors (x: 45) -->
  <!-- Source 1: Bill & Statement Files -->
  <g transform="translate(45, 95)">
    <rect x="0" y="0" width="48" height="60" rx="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.8" filter="url(#card-shadow)"/>
    <rect x="8" y="8" width="16" height="3" fill="#0284c7" rx="1"/>
    <line x1="8" y1="18" x2="40" y2="18" stroke="#94a3b8" stroke-width="2"/>
    <line x1="8" y1="26" x2="40" y2="26" stroke="#94a3b8" stroke-width="2"/>
    <line x1="8" y1="34" x2="28" y2="34" stroke="#94a3b8" stroke-width="2"/>
    <rect x="8" y="42" width="14" height="10" rx="2" fill="#e0f2fe" stroke="#0284c7" stroke-width="1"/>
    <text x="24" y="80" font-size="11.5" font-weight="800" fill="#0f172a" text-anchor="middle">Bank Statements</text>
    <text x="24" y="96" font-size="10" fill="#64748b" text-anchor="middle">&amp; Bill Images</text>
  </g>

  <!-- Source 2: End-User (Manual Entry) -->
  <g transform="translate(45, 255)">
    <circle cx="24" cy="22" r="16" fill="#e0f2fe" stroke="#0284c7" stroke-width="2" filter="url(#card-shadow)"/>
    <path d="M6, 56 C6, 40 14, 36 24, 36 C34, 36 42, 40 42, 56 Z" fill="#38bdf8" stroke="#0284c7" stroke-width="1.8"/>
    <text x="24" y="78" font-size="11.5" font-weight="800" fill="#0f172a" text-anchor="middle">Personal User</text>
    <text x="24" y="94" font-size="10" fill="#64748b" text-anchor="middle">Cash Transactions</text>
  </g>

  <!-- Source 3: Financial Market Feeds -->
  <g transform="translate(45, 415)">
    <rect x="0" y="0" width="48" height="48" rx="6" fill="#ffffff" stroke="#f59e0b" stroke-width="1.8" filter="url(#card-shadow)"/>
    <path d="M8, 36 L18, 24 L28, 28 L40, 12" fill="none" stroke="#d97706" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="40" cy="12" r="3" fill="#d97706"/>
    <text x="24" y="68" font-size="11.5" font-weight="800" fill="#0f172a" text-anchor="middle">Market Data</text>
    <text x="24" y="84" font-size="10" fill="#64748b" text-anchor="middle">SJC Gold &amp; VN30</text>
  </g>

  <!-- Source 4: Resend Email OTP Service -->
  <g transform="translate(45, 575)">
    <rect x="0" y="0" width="48" height="38" rx="4" fill="#ffffff" stroke="#059669" stroke-width="1.8" filter="url(#card-shadow)"/>
    <path d="M4, 4 L24, 22 L44, 4" fill="none" stroke="#059669" stroke-width="2"/>
    <text x="24" y="58" font-size="11.5" font-weight="800" fill="#0f172a" text-anchor="middle">Email OTP</text>
    <text x="24" y="74" font-size="10" fill="#64748b" text-anchor="middle">Passwordless Auth</text>
  </g>

  <!-- Source 5: SRE Security Gate -->
  <g transform="translate(45, 735)">
    <polygon points="24,2 48,14 48,36 24,48 0,36 0,14" fill="#ffffff" stroke="#475569" stroke-width="1.8" filter="url(#card-shadow)"/>
    <text x="24" y="29" font-size="11" font-weight="900" fill="#475569" text-anchor="middle">CLI</text>
    <text x="24" y="68" font-size="11.5" font-weight="800" fill="#0f172a" text-anchor="middle">verify-pins Gate</text>
    <text x="24" y="84" font-size="10" fill="#64748b" text-anchor="middle">CI/CD Hardening</text>
  </g>

  <!-- Stage 1 Intermediate Processing Nodes (x: 265) -->
  <!-- Node 1A: Ingestion Gateway -->
  <g transform="translate(265, 85)">
    <rect width="275" height="90" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 18)">
      <rect x="0" y="0" width="36" height="22" rx="3" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.2"/>
      <circle cx="8" cy="11" r="2.5" fill="#0284c7"/>
      <line x1="18" y1="11" x2="30" y2="11" stroke="#0284c7" stroke-width="1.5"/>
      <rect x="0" y="28" width="36" height="22" rx="3" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.2"/>
      <circle cx="8" cy="39" r="2.5" fill="#0284c7"/>
      <line x1="18" y1="39" x2="30" y2="39" stroke="#0284c7" stroke-width="1.5"/>
    </g>
    <text x="64" y="27" font-size="12.5" font-weight="800" fill="#0f172a">Ingestion Gateway</text>
    <text x="64" y="44" font-size="10.5" fill="#334155">• worker-gateway.ts (HTTPS Fastify)</text>
    <text x="64" y="59" font-size="10.5" fill="#334155">• Multipart Parser (Giới hạn 12MB)</text>
    <text x="64" y="74" font-size="10.5" fill="#334155">• MIME whitelist: image/png, pdf, csv</text>
  </g>

  <!-- Node 1B: WinRT 3-Pass OCR Engine -->
  <g transform="translate(265, 205)">
    <rect width="275" height="115" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 20)">
      <rect x="0" y="0" width="36" height="36" rx="4" fill="#f0fdf4" stroke="#059669" stroke-width="1.5"/>
      <path d="M8,12 L20,12 M8,18 L28,18 M8,24 L22,24" stroke="#059669" stroke-width="2"/>
    </g>
    <text x="64" y="26" font-size="12.5" font-weight="800" fill="#047857">WinRT 3-Pass Layout OCR</text>
    <text x="64" y="43" font-size="10.5" fill="#334155">• Pass 1: Bóc tách text thô từ ảnh hóa đơn</text>
    <text x="64" y="58" font-size="10.5" fill="#334155">• Pass 2: Gom nhóm dòng Y-bucket (30px)</text>
    <text x="64" y="73" font-size="10.5" fill="#334155">• Pass 3: Sắp xếp trục X từ trái sang phải</text>
    <text x="64" y="88" font-size="10.5" fill="#334155">• Regex: Vietcombank, TPBank, ZaloPay</text>
    <text x="64" y="103" font-size="9.5" font-weight="700" fill="#059669">Tự động gán #Tag chuẩn hóa NFD</text>
  </g>

  <!-- Node 1C: Cash Modal & Denomination Entry -->
  <g transform="translate(265, 345)">
    <rect width="275" height="95" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 18)">
      <rect x="0" y="0" width="36" height="28" rx="3" fill="#ecfdf5" stroke="#10b981" stroke-width="1.5"/>
      <text x="18" y="20" font-size="14" font-weight="bold" fill="#059669" text-anchor="middle">₫</text>
    </g>
    <text x="64" y="26" font-size="12.5" font-weight="800" fill="#0f172a">Cash Denomination Engine</text>
    <text x="64" y="43" font-size="10.5" fill="#334155">• Giao diện Cash Modal kiểm kê tức thời</text>
    <text x="64" y="58" font-size="10.5" fill="#334155">• Bảng mệnh giá VNĐ (500k, 200k .. 1k)</text>
    <text x="64" y="73" font-size="10.5" fill="#334155">• exact.ts: Quy đổi sang số nguyên cents</text>
    <text x="64" y="89" font-size="9.5" font-weight="700" fill="#059669">Khóa tự cân bằng Nợ = Có ngay tại nguồn</text>
  </g>

  <!-- Node 1D: Market Quote Aggregator -->
  <g transform="translate(265, 465)">
    <rect width="275" height="85" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 16)">
      <rect x="0" y="0" width="36" height="36" rx="4" fill="#fffbeb" stroke="#f59e0b" stroke-width="1.5"/>
      <circle cx="18" cy="18" r="9" fill="none" stroke="#d97706" stroke-width="2"/>
    </g>
    <text x="64" y="25" font-size="12.5" font-weight="800" fill="#b45309">Market Quote Aggregator</text>
    <text x="64" y="42" font-size="10.5" fill="#334155">• Polling chu kỳ 15s - 30s định kỳ</text>
    <text x="64" y="57" font-size="10.5" fill="#334155">• Tỷ giá Vàng SJC, Vàng 9999, Ticker VN30</text>
    <text x="64" y="73" font-size="9.5" font-weight="700" fill="#b45309">Đồng bộ sang Cloudflare D1 Edge Cache</text>
  </g>

  <!-- Node 1E: Passwordless Identity Guard -->
  <g transform="translate(265, 575)">
    <rect width="275" height="100" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 18)">
      <circle cx="18" cy="18" r="16" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.5"/>
      <rect x="13" y="15" width="10" height="9" fill="#7c3aed" rx="1.5"/>
    </g>
    <text x="64" y="26" font-size="12.5" font-weight="800" fill="#6d28d9">Identity &amp; Auth Guard</text>
    <text x="64" y="43" font-size="10.5" fill="#334155">• Mã OTP 6 chữ số sinh ngẫu nhiên an toàn</text>
    <text x="64" y="58" font-size="10.5" fill="#334155">• Cookie phiên HttpOnly; SameSite=Lax</text>
    <text x="64" y="73" font-size="10.5" fill="#334155">• Mã hóa Argon2id với 256-bit Secret Pepper</text>
    <text x="64" y="89" font-size="9.5" font-weight="700" fill="#6d28d9">Chống Replay Attack &amp; Phishing 100%</text>
  </g>

  <!-- Node 1F: DevSecOps CI Quality Gate -->
  <g transform="translate(265, 700)">
    <rect width="275" height="85" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 16)">
      <polygon points="18,2 36,11 36,27 18,36 0,27 0,11" fill="#f1f5f9" stroke="#475569" stroke-width="1.5"/>
      <text x="18" y="22" font-size="10" font-weight="bold" fill="#334155" text-anchor="middle">PIN</text>
    </g>
    <text x="64" y="25" font-size="12.5" font-weight="800" fill="#334155">DevSecOps Pin Verifier</text>
    <text x="64" y="42" font-size="10.5" fill="#334155">• verify-pins.ts: Khóa toàn bộ SHA-512</text>
    <text x="64" y="57" font-size="10.5" fill="#334155">• Ngăn ngừa triệt để Supply-Chain Attack</text>
    <text x="64" y="73" font-size="9.5" font-weight="700" fill="#475569">Chốt chặn tự động trước khi triển khai</text>
  </g>

  <!-- Stage 1 Routing Arrows (Orthogonal / Clean) -->
  <!-- Source 1 -> Ingestion Gateway -->
  <path d="M 95, 125 L 265, 125" stroke="#0284c7" stroke-width="1.6" fill="none" marker-end="url(#arr-blue)"/>
  <!-- Ingestion Gateway -> WinRT OCR -->
  <path d="M 402, 175 L 402, 205" stroke="#0284c7" stroke-width="1.6" fill="none" marker-end="url(#arr-blue)"/>
  <!-- Source 2 -> Cash Modal -->
  <path d="M 95, 285 L 180, 285 L 180, 390 L 265, 390" stroke="#0284c7" stroke-width="1.6" fill="none" marker-end="url(#arr-blue)"/>
  <!-- Source 3 -> Market Aggregator -->
  <path d="M 95, 440 L 180, 440 L 180, 505 L 265, 505" stroke="#f59e0b" stroke-width="1.6" fill="none" marker-end="url(#arr-amber)"/>
  <!-- Source 4 -> Auth Guard -->
  <path d="M 95, 595 L 180, 595 L 180, 625 L 265, 625" stroke="#059669" stroke-width="1.6" fill="none" marker-end="url(#arr-emerald)"/>
  <!-- Source 5 -> Pin Verifier -->
  <path d="M 95, 755 L 180, 755 L 180, 742 L 265, 742" stroke="#475569" stroke-width="1.6" fill="none" marker-end="url(#arr-slate)"/>

  <!-- Pill Badges on Connectors -->
  <g transform="translate(115, 114)">
    <rect width="125" height="20" rx="3" fill="#ffffff" stroke="#bae6fd" stroke-width="1"/>
    <text x="62" y="14" font-size="9" font-weight="700" fill="#0369a1" text-anchor="middle">HTTPS POST (Multipart)</text>
  </g>
  <g transform="translate(100, 274)">
    <rect width="145" height="20" rx="3" fill="#ffffff" stroke="#bae6fd" stroke-width="1"/>
    <text x="72" y="14" font-size="9" font-weight="700" fill="#0369a1" text-anchor="middle">Manual Cash Breakdown</text>
  </g>
  <g transform="translate(115, 428)">
    <rect width="115" height="20" rx="3" fill="#ffffff" stroke="#fde68a" stroke-width="1"/>
    <text x="57" y="14" font-size="9" font-weight="700" fill="#b45309" text-anchor="middle">Polling HTTPS JSON</text>
  </g>
  <g transform="translate(120, 584)">
    <rect width="105" height="20" rx="3" fill="#ffffff" stroke="#a7f3d0" stroke-width="1"/>
    <text x="52" y="14" font-size="9" font-weight="700" fill="#047857" text-anchor="middle">6-Digit OTP Verify</text>
  </g>
  <g transform="translate(118, 744)">
    <rect width="110" height="20" rx="3" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
    <text x="55" y="14" font-size="9" font-weight="700" fill="#334155" text-anchor="middle">Integrity Checksum</text>
  </g>


  <!-- ======================================================== -->
  <!-- STAGE 2: DATA STORAGE & PROCESSING (CENTER)              -->
  <!-- ======================================================== -->

  <!-- Top Storage: Cloudflare D1 Cache & Backblaze B2 Object Storage -->
  <!-- Cloudflare D1 Edge Cache (x: 585, y: 85) -->
  <g transform="translate(585, 85)">
    <rect width="235" height="95" rx="6" fill="#f0f9ff" stroke="#bae6fd" stroke-width="1.4" filter="url(#card-shadow)"/>
    <g transform="translate(12, 14)">
      <ellipse cx="14" cy="10" rx="12" ry="5" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.2"/>
      <path d="M2,10 L2,24 C2,28 26,28 26,24 L26,10" fill="none" stroke="#0284c7" stroke-width="1.2"/>
    </g>
    <text x="50" y="24" font-size="12.5" font-weight="800" fill="#0369a1">Cloudflare D1 (5GB SQLite)</text>
    <text x="50" y="42" font-size="10.5" fill="#334155">• Bảng edge_kv: Cache giá vàng/VN30</text>
    <text x="50" y="57" font-size="10.5" fill="#334155">• Bản sao quy tắc gán nhãn (#Tag)</text>
    <text x="50" y="72" font-size="10.5" fill="#334155">• Phục vụ 5 triệu lượt đọc/ngày ($0)</text>
    <text x="50" y="87" font-size="9.5" font-weight="700" fill="#0284c7">Độ trễ Sub-10ms tại 330+ PoP Edge</text>
  </g>

  <!-- Backblaze B2 Cold Object Storage (x: 835, y: 85) -->
  <g transform="translate(835, 85)">
    <rect width="250" height="95" rx="6" fill="#fffbeb" stroke="#fde68a" stroke-width="1.4" filter="url(#card-shadow)"/>
    <g transform="translate(12, 14)">
      <path d="M6,22 C3,22 1,19 2,16 C3,12 8,11 10,13 C12,8 18,7 22,10 C25,12 26,15 25,18 C28,18 29,21 28,23 Z" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
      <path d="M15,18 L15,28 M11,24 L15,28 L19,24" stroke="#d97706" stroke-width="1.5" fill="none"/>
    </g>
    <text x="48" y="24" font-size="12.5" font-weight="800" fill="#92400e">Backblaze B2 ($0 Egress)</text>
    <text x="48" y="42" font-size="10.5" fill="#78350f">• backup-b2.sh: Mã hóa AES-256-GCM</text>
    <text x="48" y="57" font-size="10.5" fill="#78350f">• Checksum SHA-256 đối soát toàn vẹn</text>
    <text x="48" y="72" font-size="10.5" fill="#78350f">• Cloudflare Bandwidth Alliance ($0)</text>
    <text x="48" y="87" font-size="9.5" font-weight="700" fill="#b45309">Diễn tập restore-verify.sh tự động</text>
  </g>

  <!-- CORE DATABASE CYLINDER (x: 585, y: 215) -->
  <g transform="translate(585, 215)">
    <rect width="500" height="235" rx="8" fill="#ffffff" stroke="#0284c7" stroke-width="1.8" filter="url(#card-shadow)"/>
    <rect width="500" height="38" rx="8" fill="#f0f9ff"/>
    <rect y="30" width="500" height="8" fill="#f0f9ff"/>
    <line x1="0" y1="38" x2="500" y2="38" stroke="#bae6fd" stroke-width="1.2"/>

    <!-- Cylinder Badge -->
    <g transform="translate(18, 8)">
      <ellipse cx="14" cy="7" rx="12" ry="5" fill="#bae6fd" stroke="#0284c7" stroke-width="1.2"/>
      <path d="M2,7 L2,20 C2,23 26,23 26,20 L26,7" fill="none" stroke="#0284c7" stroke-width="1.2"/>
    </g>
    <text x="56" y="25" font-size="14" font-weight="900" fill="#1e3a8a">PostgreSQL 16 Multi-Schema Core</text>
    <text x="320" y="25" font-size="11" font-weight="700" fill="#0284c7">(Neon Serverless / Local Docker)</text>

    <!-- Schema 1: public (Double-entry Ledger) -->
    <g transform="translate(18, 52)">
      <rect width="220" height="110" rx="4" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>
      <text x="12" y="20" font-size="11.5" font-weight="800" fill="#047857">1. Schema "public" (Ledger):</text>
      <text x="12" y="38" font-size="10" fill="#334155">• accounts, postings, balances</text>
      <text x="12" y="53" font-size="10" fill="#334155">• holdings, market_quotes, rules</text>
      <text x="12" y="68" font-size="10" fill="#334155">• draft_plans, receipt_images</text>
      <text x="12" y="86" font-size="9.5" font-weight="800" fill="#059669">004_ledger_seals: SHA-256 Chain</text>
      <text x="12" y="100" font-size="9" fill="#047857">Chống sửa đổi sổ cái tài chính</text>
    </g>

    <!-- Schema 2: fw_control & fw_ops -->
    <g transform="translate(255, 52)">
      <rect width="225" height="110" rx="4" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>
      <text x="12" y="20" font-size="11.5" font-weight="800" fill="#7c3aed">2. Schema "fw_control" &amp; "fw_ops":</text>
      <text x="12" y="38" font-size="10" fill="#334155">• worker leases &amp; pg_advisory_lock</text>
      <text x="12" y="53" font-size="10" fill="#334155">• idempotency_keys (Khóa chống trùng 24h)</text>
      <text x="12" y="68" font-size="10" fill="#334155">• audit_logs &amp; security trace events</text>
      <text x="12" y="86" font-size="9.5" font-weight="800" fill="#7c3aed">Row-Level Security (RLS) Active</text>
      <text x="12" y="100" font-size="9" fill="#6d28d9">Cô lập 100% dữ liệu theo session_user</text>
    </g>

    <!-- Invariant Status Bar -->
    <g transform="translate(18, 175)">
      <rect width="462" height="46" rx="4" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1"/>
      <text x="14" y="18" font-size="11" font-weight="800" fill="#065f46">QUY TẮC BẢO TOÀN TÀI CHÍNH BẤT BIẾN (exact.ts):</text>
      <text x="14" y="34" font-size="10" fill="#047857">Toán học số nguyên cents tuyệt đối • Invariant ΣDebit = ΣCredit • Loại bỏ hoàn toàn lỗi dấu phẩy động</text>
    </g>
  </g>

  <!-- Worker Fleet Execution & Leases (x: 585, y: 475) -->
  <g transform="translate(585, 475)">
    <rect width="500" height="150" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <rect width="500" height="30" rx="6" fill="#f8fafc"/>
    <line x1="0" y1="30" x2="500" y2="30" stroke="#e2e8f0" stroke-width="1"/>
    <text x="250" y="20" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">5 Async Workers (Node 24 ESM, PG Advisory Leases)</text>

    <!-- 5 Workers in 2 columns -->
    <g transform="translate(18, 42)">
      <text x="0" y="16" font-size="10.5" font-weight="700" fill="#0369a1">1. Ingestion Worker:</text>
      <text x="120" y="16" font-size="10" fill="#475569">Xử lý queue ảnh OCR &amp; phân tích CSV</text>

      <text x="0" y="38" font-size="10.5" font-weight="700" fill="#0369a1">2. Market Worker:</text>
      <text x="120" y="38" font-size="10" fill="#475569">Cập nhật giá SJC &amp; đẩy cache D1</text>

      <text x="0" y="60" font-size="10.5" font-weight="700" fill="#0369a1">3. Forecast Worker:</text>
      <text x="120" y="60" font-size="10" fill="#475569">Chạy Monte Carlo Runway 10k vòng</text>

      <text x="0" y="82" font-size="10.5" font-weight="700" fill="#0369a1">4. Agent Worker:</text>
      <text x="120" y="82" font-size="10" fill="#475569">Định kỳ đề xuất bản nháp draft_plans</text>

      <text x="0" y="104" font-size="10.5" font-weight="700" fill="#b91c1c">5. Retention Reaper:</text>
      <text x="120" y="104" font-size="10" fill="#7f1d1d">Dọn dẹp mã OTP &amp; bản preview quá hạn</text>
    </g>
  </g>

  <!-- Hard Deletion & Retention Box (Matching red X in reference image) -->
  <g transform="translate(585, 650)">
    <rect width="500" height="75" rx="6" fill="#fef2f2" stroke="#fecaca" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(20, 16)">
      <circle cx="20" cy="20" r="18" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5"/>
      <line x1="12" y1="12" x2="28" y2="28" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>
      <line x1="28" y1="12" x2="12" y2="28" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>
    </g>
    <text x="70" y="26" font-size="12" font-weight="800" fill="#991b1b">Hard Deletion &amp; Data Hygiene (012_expired_preview_retention.sql)</text>
    <text x="70" y="44" font-size="10.5" fill="#7f1d1d">• Xóa sạch mã OTP hết hạn sau 15 phút (Bảo mật tài khoản chống brute-force)</text>
    <text x="70" y="60" font-size="10.5" fill="#7f1d1d">• Tự động thanh trừng bản nháp draft_plans và giao dịch preview chưa xác nhận sau 7 ngày</text>
  </g>

  <!-- Stage 1 -> Stage 2 Routing Connectors (Staggered Dedicated Lanes) -->
  <!-- OCR -> Database public -->
  <path d="M 540, 260 L 585, 260" stroke="#0284c7" stroke-width="1.6" fill="none" marker-end="url(#arr-blue)"/>
  <!-- Cash Modal -> Database public (Lane x=552) -->
  <path d="M 540, 390 L 552, 390 L 552, 320 L 585, 320" stroke="#0284c7" stroke-width="1.6" fill="none" marker-end="url(#arr-blue)"/>
  <!-- Market Aggregator -> D1 Cache (Lane x=548) -->
  <path d="M 540, 505 L 548, 505 L 548, 130 L 585, 130" stroke="#f59e0b" stroke-width="1.6" fill="none" marker-end="url(#arr-amber)"/>
  <!-- Auth Guard -> Database fw_control (Lane x=558) -->
  <path d="M 540, 625 L 558, 625 L 558, 380 L 585, 380" stroke="#7c3aed" stroke-width="1.6" fill="none" marker-end="url(#arr-purple)"/>
  <!-- Pin Verifier -> Database fw_ops (Lane x=564) -->
  <path d="M 540, 742 L 564, 742 L 564, 430 L 585, 430" stroke="#475569" stroke-width="1.6" fill="none" marker-end="url(#arr-slate)"/>

  <!-- Database -> D1 Cache Invalidation -->
  <path d="M 700, 215 L 700, 180" stroke="#0284c7" stroke-width="1.4" stroke-dasharray="4 3" fill="none" marker-end="url(#arr-blue)"/>
  <g transform="translate(645, 190)">
    <rect width="110" height="16" rx="2" fill="#ffffff" stroke="#bae6fd" stroke-width="1"/>
    <text x="55" y="12" font-size="8" font-weight="700" fill="#0369a1" text-anchor="middle">Cache Sync / Purge</text>
  </g>

  <!-- Database -> Backblaze B2 Dump -->
  <path d="M 960, 215 L 960, 180" stroke="#d97706" stroke-width="1.4" fill="none" marker-end="url(#arr-amber)"/>
  <g transform="translate(905, 190)">
    <rect width="110" height="16" rx="2" fill="#ffffff" stroke="#fde68a" stroke-width="1"/>
    <text x="55" y="12" font-size="8" font-weight="700" fill="#b45309" text-anchor="middle">AES-256 Daily Dump</text>
  </g>

  <!-- Database -> Async Workers Lease -->
  <path d="M 780, 450 L 780, 475" stroke="#0284c7" stroke-width="1.4" stroke-dasharray="4 3" fill="none" marker-end="url(#arr-blue)"/>
  <g transform="translate(730, 456)">
    <rect width="100" height="16" rx="2" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
    <text x="50" y="12" font-size="8" font-weight="700" fill="#475569" text-anchor="middle">PG Advisory Lock</text>
  </g>

  <!-- Retention Worker -> Hard Deletion (Clean vertical line from worker 5 row) -->
  <path d="M 690, 625 L 690, 650" stroke="#dc2626" stroke-width="1.6" fill="none" marker-end="url(#arr-red)"/>
  <g transform="translate(640, 630)">
    <rect width="100" height="16" rx="2" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
    <text x="50" y="12" font-size="8" font-weight="700" fill="#b91c1c" text-anchor="middle">Purge Execution</text>
  </g>


  <!-- ======================================================== -->
  <!-- STAGE 3: DATA USE / ANALYTICS & TRANSFER                 -->
  <!-- ======================================================== -->

  <!-- Intermediate Portals / Services (x: 1135) -->
  <!-- Portal 1: User Web App SPA -->
  <g transform="translate(1135, 85)">
    <rect width="280" height="115" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 18)">
      <rect x="0" y="0" width="38" height="26" rx="3" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
      <line x1="8" y1="13" x2="30" y2="13" stroke="#0284c7" stroke-width="2"/>
    </g>
    <text x="62" y="26" font-size="12.5" font-weight="800" fill="#0f172a">FinWeave Web Client</text>
    <text x="62" y="44" font-size="10.5" fill="#334155">• React 18 SPA, Vite 8, Botanical Palette</text>
    <text x="62" y="60" font-size="10.5" fill="#334155">• Biểu đồ phân bổ tài sản GSAP mượt mà</text>
    <text x="62" y="76" font-size="10.5" fill="#334155">• Sổ cái giao dịch kép &amp; danh mục đầu tư</text>
    <text x="62" y="92" font-size="10.5" fill="#334155">• Hàng đợi duyệt hóa đơn OCR thiếu thông tin</text>
    <text x="62" y="108" font-size="9.5" font-weight="700" fill="#0284c7">Truy vấn qua HTTPS API, RLS bảo vệ</text>
  </g>

  <!-- Portal 2: Quantitative AI Financial Advisor -->
  <g transform="translate(1135, 230)">
    <rect width="280" height="120" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 18)">
      <circle cx="18" cy="18" r="16" fill="#ecfdf5" stroke="#10b981" stroke-width="1.5"/>
      <text x="18" y="23" font-size="12" font-weight="bold" fill="#059669" text-anchor="middle">AI</text>
    </g>
    <text x="62" y="26" font-size="12.5" font-weight="800" fill="#047857">Quantitative Advisor (Tầng 1)</text>
    <text x="62" y="44" font-size="10.5" fill="#334155">• ai-advisor.ts: Toán học 100% chính xác</text>
    <text x="62" y="60" font-size="10.5" fill="#334155">• Mô phỏng Monte Carlo Runway số tháng</text>
    <text x="62" y="76" font-size="10.5" fill="#334155">• Đánh giá quyết định "Có nên chi X triệu?"</text>
    <text x="62" y="92" font-size="10.5" fill="#334155">• Phân bổ tỷ lệ vàng quỹ dự phòng</text>
    <text x="62" y="110" font-size="9.5" font-weight="800" fill="#059669">Chi phí $0 &amp; Hoàn toàn không ảo giác</text>
  </g>

  <!-- Portal 3: Generative LLM & ToolGateway -->
  <g transform="translate(1135, 380)">
    <rect width="280" height="120" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 18)">
      <polygon points="18,2 34,18 18,34 2,18" fill="#faf5ff" stroke="#7c3aed" stroke-width="1.5"/>
    </g>
    <text x="62" y="26" font-size="12.5" font-weight="800" fill="#6d28d9">LLM Consultation (Tầng 2)</text>
    <text x="62" y="44" font-size="10.5" fill="#334155">• Google Gemini 2.5 Flash Free (BYO-Key)</text>
    <text x="62" y="60" font-size="10.5" fill="#334155">• tool-gateway.ts kiểm soát quyền nghiêm ngặt</text>
    <text x="62" y="76" font-size="10.5" fill="#334155">• Chỉ cấp quyền đọc các hàm allowlist</text>
    <text x="62" y="92" font-size="10.5" fill="#334155">• Chỉ ghi bảng nháp (draft_plans)</text>
    <text x="62" y="110" font-size="9.5" font-weight="800" fill="#6d28d9">Người dùng xác nhận mới ghi sổ cái chính thức</text>
  </g>

  <!-- Portal 4: SRE Observability & Telemetry -->
  <g transform="translate(1135, 530)">
    <rect width="280" height="115" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#card-shadow)"/>
    <g transform="translate(14, 18)">
      <rect x="0" y="0" width="36" height="36" rx="4" fill="#fef2f2" stroke="#dc2626" stroke-width="1.5"/>
      <line x1="8" y1="26" x2="28" y2="10" stroke="#dc2626" stroke-width="2.5"/>
    </g>
    <text x="62" y="26" font-size="12.5" font-weight="800" fill="#b91c1c">SRE &amp; Observability</text>
    <text x="62" y="44" font-size="10.5" fill="#334155">• Grafana Cloud Free Tier OTLP Shipper</text>
    <text x="62" y="60" font-size="10.5" fill="#334155">• Prometheus /metrics thu thập dữ liệu</text>
    <text x="62" y="76" font-size="10.5" fill="#334155">• 50GB logs &amp; 10,000 metrics series ($0)</text>
    <text x="62" y="92" font-size="10.5" fill="#334155">• Giám sát nhịp tim worker &amp; độ trễ DB lock</text>
    <text x="62" y="108" font-size="9.5" font-weight="800" fill="#b91c1c">Cảnh báo tức thời qua Alerting Rules</text>
  </g>

  <!-- Actors / Consumers on the Far Right (x: 1485) -->
  <!-- Consumer 1: End-User (Personal Account) -->
  <g transform="translate(1490, 100)">
    <circle cx="28" cy="24" r="18" fill="#e0f2fe" stroke="#0284c7" stroke-width="2" filter="url(#card-shadow)"/>
    <path d="M8, 62 C8, 44 18, 40 28, 40 C38, 40 48, 44 48, 62 Z" fill="#38bdf8" stroke="#0284c7" stroke-width="1.8"/>
    <text x="28" y="86" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">Personal User</text>
    <text x="28" y="102" font-size="10" fill="#64748b" text-anchor="middle">Read/Write Own Ledger</text>
    <text x="28" y="118" font-size="9.5" font-weight="700" fill="#0284c7" text-anchor="middle">RLS Guarded</text>
  </g>

  <!-- Consumer 2: Financial Decision Maker -->
  <g transform="translate(1490, 310)">
    <circle cx="28" cy="24" r="18" fill="#ecfdf5" stroke="#10b981" stroke-width="2" filter="url(#card-shadow)"/>
    <path d="M8, 62 C8, 44 18, 40 28, 40 C38, 40 48, 44 48, 62 Z" fill="#34d399" stroke="#10b981" stroke-width="1.8"/>
    <text x="28" y="86" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">Decision Maker</text>
    <text x="28" y="102" font-size="10" fill="#64748b" text-anchor="middle">Runway Simulator</text>
    <text x="28" y="118" font-size="9.5" font-weight="700" fill="#059669" text-anchor="middle">Draft Approval</text>
  </g>

  <!-- Consumer 3: SRE / Security Engineer -->
  <g transform="translate(1490, 520)">
    <circle cx="28" cy="24" r="18" fill="#fee2e2" stroke="#dc2626" stroke-width="2" filter="url(#card-shadow)"/>
    <path d="M8, 62 C8, 44 18, 40 28, 40 C38, 40 48, 44 48, 62 Z" fill="#f87171" stroke="#dc2626" stroke-width="1.8"/>
    <text x="28" y="86" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">SRE &amp; Security</text>
    <text x="28" y="102" font-size="10" fill="#64748b" text-anchor="middle">Observability &amp; Drill</text>
    <text x="28" y="118" font-size="9.5" font-weight="700" fill="#b91c1c" text-anchor="middle">Audit Logs</text>
  </g>

  <!-- Connectors from Stage 2 Database to Stage 3 Portals (Staggered Lanes) -->
  <!-- Database -> User Web App (Lane x=1102) -->
  <path d="M 1085, 245 L 1102, 245 L 1102, 142 L 1135, 142" stroke="#0284c7" stroke-width="1.6" fill="none" marker-end="url(#arr-blue)"/>
  <!-- Database -> AI Advisor (Straight Horizontal) -->
  <path d="M 1085, 290 L 1135, 290" stroke="#059669" stroke-width="1.6" fill="none" marker-end="url(#arr-emerald)"/>
  <!-- Database -> LLM Gateway (Lane x=1108) -->
  <path d="M 1085, 340 L 1108, 340 L 1108, 440 L 1135, 440" stroke="#7c3aed" stroke-width="1.6" fill="none" marker-end="url(#arr-purple)"/>
  <!-- Database -> SRE (Lane x=1116) -->
  <path d="M 1085, 400 L 1116, 400 L 1116, 585 L 1135, 585" stroke="#dc2626" stroke-width="1.6" fill="none" marker-end="url(#arr-red)"/>

  <!-- Connectors from Portals to Final Consumers (Staggered Lanes) -->
  <path d="M 1415, 142 L 1490, 142" stroke="#0284c7" stroke-width="1.6" fill="none" marker-end="url(#arr-blue)"/>
  <!-- AI Advisor to Decision Maker (Lane x=1445, y=330) -->
  <path d="M 1415, 290 L 1445, 290 L 1445, 330 L 1490, 330" stroke="#059669" stroke-width="1.6" fill="none" marker-end="url(#arr-emerald)"/>
  <!-- LLM to Decision Maker (Lane x=1460, y=365) -->
  <path d="M 1415, 440 L 1460, 440 L 1460, 365 L 1490, 365" stroke="#7c3aed" stroke-width="1.6" fill="none" marker-end="url(#arr-purple)"/>
  <!-- SRE to SRE Engineer -->
  <path d="M 1415, 585 L 1490, 585" stroke="#dc2626" stroke-width="1.6" fill="none" marker-end="url(#arr-red)"/>

  <!-- Pill Badges on Stage 3 Connectors -->
  <g transform="translate(1420, 130)">
    <rect width="60" height="18" rx="3" fill="#ffffff" stroke="#bae6fd" stroke-width="1"/>
    <text x="30" y="13" font-size="8.5" font-weight="700" fill="#0369a1" text-anchor="middle">Net Worth</text>
  </g>
  <g transform="translate(1415, 278)">
    <rect width="68" height="18" rx="3" fill="#ffffff" stroke="#a7f3d0" stroke-width="1"/>
    <text x="34" y="13" font-size="8.5" font-weight="700" fill="#047857" text-anchor="middle">Simulation</text>
  </g>
  <g transform="translate(1415, 428)">
    <rect width="68" height="18" rx="3" fill="#ffffff" stroke="#ddd6fe" stroke-width="1"/>
    <text x="34" y="13" font-size="8.5" font-weight="700" fill="#6d28d9" text-anchor="middle">Draft Plans</text>
  </g>
  <g transform="translate(1420, 573)">
    <rect width="60" height="18" rx="3" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
    <text x="30" y="13" font-size="8.5" font-weight="700" fill="#b91c1c" text-anchor="middle">OTLP Live</text>
  </g>


  <!-- ======================================================== -->
  <!-- BOTTOM SYSTEM FOOTNOTE BANNER                            -->
  <!-- ======================================================== -->
  <g transform="translate(30, 930)">
    <rect width="1620" height="48" rx="6" fill="#1e293b" filter="url(#card-shadow)"/>
    <text x="25" y="22" font-size="11.5" font-weight="900" fill="#38bdf8" letter-spacing="0.5">VÒNG ĐỜI DỮ LIỆU TÀI CHÍNH AN TOÀN TUYỆT ĐỐI (ZERO TRUST DATA PIPELINE):</text>
    <text x="25" y="38" font-size="10" fill="#cbd5e1">1. Thu thập WinRT 3-Pass OCR → 2. Chuẩn hóa exact.ts số nguyên cents → 3. Khóa Invariant ΣDebit=ΣCredit → 4. Niêm phong chuỗi SHA-256 Seals → 5. Cô lập Row-Level Security → 6. Tầng AI định lượng không ảo giác → 7. Sao lưu AES-256 Backblaze B2 ($0 egress)</text>
  </g>

</svg>
`;
}

async function renderDataFlowDiagram() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildDataFlowDiagram();
  const svgPath1 = path.join(outDir1, '04-data-architecture.svg');
  const pngPath1 = path.join(outDir1, '04-data-architecture.png');
  const svgPath2 = path.join(outDir2, '04-data-architecture.svg');
  const pngPath2 = path.join(outDir2, '04-data-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1680, height: 1000 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Data Flow Diagram generated successfully: ${pngPath1}`);
}

renderDataFlowDiagram().catch(err => {
  console.error(err);
  process.exit(1);
});
