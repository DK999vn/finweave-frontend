import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildAIArchitectureSVG() {
  const width = 1600;
  const height = 980;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#f8faff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arr-blue" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#0284c7"/>
    </marker>
    <marker id="arr-green" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#10b981"/>
    </marker>
    <marker id="arr-amber" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#f59e0b"/>
    </marker>
    <marker id="arr-red" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#ef4444"/>
    </marker>
    <marker id="arr-purple" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#7c3aed"/>
    </marker>

    <!-- Filters: Neumorphic soft glow and card shadows -->
    <filter id="card-shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#1e3a8a" flood-opacity="0.08"/>
      <feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#0f172a" flood-opacity="0.04"/>
    </filter>
    <filter id="pill-shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.05"/>
    </filter>
    <filter id="brain-glow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="0" stdDeviation="14" flood-color="#38bdf8" flood-opacity="0.4"/>
      <feDropShadow dx="0" dy="4" stdDeviation="8" flood-color="#8b5cf6" flood-opacity="0.3"/>
    </filter>

    <!-- Gradients -->
    <linearGradient id="bg-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f8faff"/>
      <stop offset="50%" stop-color="#f1f5fd"/>
      <stop offset="100%" stop-color="#eef2fb"/>
    </linearGradient>

    <!-- Brain Gradient (Cyan -> Blue -> Purple) -->
    <linearGradient id="brain-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#06b6d4"/>
      <stop offset="35%" stop-color="#3b82f6"/>
      <stop offset="75%" stop-color="#8b5cf6"/>
      <stop offset="100%" stop-color="#c084fc"/>
    </linearGradient>

    <!-- Database Cylinder Gradients -->
    <linearGradient id="db-grad-teal" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0d9488"/>
      <stop offset="50%" stop-color="#14b8a6"/>
      <stop offset="100%" stop-color="#0f766e"/>
    </linearGradient>
    <linearGradient id="db-top-teal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#99f6e4"/>
      <stop offset="100%" stop-color="#2dd4bf"/>
    </linearGradient>
  </defs>

  <!-- Background with very subtle radial glow -->
  <rect width="${width}" height="${height}" fill="url(#bg-grad)"/>

  <!-- ======================================================== -->
  <!-- TOP TITLE BANNER (ELEGANT HEADER)                        -->
  <!-- ======================================================== -->
  <g transform="translate(60, 28)">
    <text x="740" y="32" font-size="22" font-weight="900" fill="#1e293b" text-anchor="middle" letter-spacing="0.5">FinWeave 2-Tier AI Financial Engine</text>
    <text x="740" y="54" font-size="13" font-weight="600" fill="#64748b" text-anchor="middle">Deterministic Mathematical Grounding (Tier 1) &amp; Sandboxed Gemini 2.5 Flash LLM (Tier 2)</text>
  </g>


  <!-- ======================================================== -->
  <!-- STAGE 1: TRIGGER EVENT (Left Card)                       -->
  <!-- ======================================================== -->
  <g transform="translate(60, 115)" id="col1-trigger">
    <!-- Card Container -->
    <rect width="250" height="520" rx="16" fill="#ffffff" stroke="#e0e7ff" stroke-width="1.8" filter="url(#card-shadow)"/>
    
    <!-- Top Icon Badge (Yellow Lightning Bolt) -->
    <g transform="translate(110, 16)">
      <circle cx="15" cy="15" r="16" fill="#fef3c7"/>
      <path d="M 16,6 L 8,17 L 15,17 L 14,24 L 22,13 L 15,13 Z" fill="#d97706"/>
    </g>
    <text x="125" y="66" font-size="16" font-weight="800" fill="#1e293b" text-anchor="middle">Trigger Event</text>

    <!-- Pill 1: Bank Statements & Bill OCR -->
    <g transform="translate(18, 90)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#f5f3ff"/>
        <path d="M 12,12 L 26,12 M 12,18 L 26,18 M 12,24 L 20,24" stroke="#7c3aed" stroke-width="2" stroke-linecap="round"/>
        <circle cx="23" cy="27" r="4" fill="#a855f7"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#1e293b">Receipt / Bill OCR</text>
      <text x="64" y="46" font-size="10" fill="#64748b">WinRT 3-Pass Layout OCR</text>
    </g>

    <!-- Pill 2: Cash Entry & Denomination Count -->
    <g transform="translate(18, 175)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#e0f2fe"/>
        <circle cx="19" cy="16" r="6" fill="#0284c7"/>
        <path d="M 10,32 C 10,24 14,22 19,22 C 24,22 28,24 28,32 Z" fill="#0284c7"/>
        <text x="29" y="18" font-size="11" font-weight="bold" fill="#0284c7">₫</text>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#1e293b">Manual Cash Entry</text>
      <text x="64" y="46" font-size="10" fill="#64748b">Cash Modal &amp; VNĐ Denom</text>
    </g>

    <!-- Pill 3: Spending Simulation Query -->
    <g transform="translate(18, 260)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#fef3c7"/>
        <path d="M 10,13 L 14,13 L 17,25 L 27,25 L 29,17 L 15,17" fill="none" stroke="#d97706" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="18" cy="28" r="2" fill="#d97706"/>
        <circle cx="26" cy="28" r="2" fill="#d97706"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#1e293b">Spending Query</text>
      <text x="64" y="46" font-size="10" fill="#64748b">"Có nên chi tiêu X triệu?"</text>
    </g>

    <!-- Pill 4: Scheduled Cron & Market Check -->
    <g transform="translate(18, 345)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#ecfdf5"/>
        <circle cx="19" cy="20" r="10" fill="none" stroke="#059669" stroke-width="2"/>
        <path d="M 19,14 L 19,20 L 23,20" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#1e293b">Market &amp; Runway Poll</text>
      <text x="64" y="46" font-size="10" fill="#64748b">SJC Gold, VN30, Forecast</text>
    </g>

    <!-- Pill 5: Auth & Security Token Guard -->
    <g transform="translate(18, 430)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#f0f9ff"/>
        <path d="M 19,10 L 28,14 L 28,23 C 28,29 19,33 19,33 C 19,33 10,29 10,23 L 10,14 Z" fill="none" stroke="#0284c7" stroke-width="2"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#1e293b">Session Authentication</text>
      <text x="64" y="46" font-size="10" fill="#64748b">Passwordless OTP (15m)</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- STAGE 2: DATA GROUNDING (Middle-Left Card)                -->
  <!-- ======================================================== -->
  <g transform="translate(345, 175)" id="col2-grounding">
    <rect width="210" height="390" rx="16" fill="#ffffff" stroke="#a7f3d0" stroke-width="1.8" filter="url(#card-shadow)"/>
    <text x="105" y="38" font-size="16" font-weight="800" fill="#1e293b" text-anchor="middle">Data Grounding</text>

    <!-- 3D Teal Database Cylinder -->
    <g transform="translate(65, 60)">
      <path d="M 0,20 L 0,65 C 0,78 80,78 80,65 L 80,20 Z" fill="url(#db-grad-teal)" stroke="#0f766e" stroke-width="1.8" filter="url(#pill-shadow)"/>
      <path d="M 0,35 C 0,48 80,48 80,35" fill="none" stroke="#99f6e4" stroke-width="2"/>
      <path d="M 0,50 C 0,63 80,63 80,50" fill="none" stroke="#99f6e4" stroke-width="2"/>
      <ellipse cx="40" cy="20" rx="40" ry="14" fill="url(#db-top-teal)" stroke="#0f766e" stroke-width="1.8"/>

      <g transform="translate(55, 38)">
        <path d="M 0,10 L 0,32 C 0,38 30,38 30,32 L 30,10 Z" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.2"/>
        <path d="M 0,18 C 0,24 30,24 30,18" fill="none" stroke="#bae6fd" stroke-width="1.2"/>
        <ellipse cx="15" cy="10" rx="15" ry="6" fill="#bae6fd" stroke="#0284c7" stroke-width="1.2"/>
      </g>
    </g>

    <!-- Database Info Pill -->
    <g transform="translate(18, 175)">
      <rect width="174" height="48" rx="8" fill="#f0fdf4" stroke="#bbf7d0" stroke-width="1"/>
      <text x="87" y="22" font-size="12" font-weight="800" fill="#047857" text-anchor="middle">PostgreSQL 16</text>
      <text x="87" y="38" font-size="10" fill="#334155" text-anchor="middle">Schema public (Ledger &amp; RLS)</text>
    </g>

    <!-- Cloudflare D1 Cache Pill -->
    <g transform="translate(18, 235)">
      <rect width="174" height="48" rx="8" fill="#f0f9ff" stroke="#bae6fd" stroke-width="1"/>
      <text x="87" y="22" font-size="12" font-weight="800" fill="#0369a1" text-anchor="middle">Cloudflare D1 Cache</text>
      <text x="87" y="38" font-size="10" fill="#334155" text-anchor="middle">5GB SQLite (Sub-10ms)</text>
    </g>

    <!-- Invariant Invalidation Pill -->
    <g transform="translate(18, 295)">
      <rect width="174" height="60" rx="8" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1"/>
      <text x="87" y="20" font-size="11.5" font-weight="800" fill="#065f46" text-anchor="middle">exact.ts Cents Math</text>
      <text x="87" y="36" font-size="10" font-weight="700" fill="#059669" text-anchor="middle">Invariant ΣDebit = ΣCredit</text>
      <text x="87" y="50" font-size="9" fill="#047857" text-anchor="middle">0 Floating-Point Error</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- STAGE 3: AI PROCESSING (HERO CENTER CARD)                -->
  <!-- ======================================================== -->
  <g transform="translate(590, 95)" id="col3-ai-hero">
    <rect width="320" height="560" rx="20" fill="#ffffff" stroke="#c4b5fd" stroke-width="2" filter="url(#card-shadow)"/>

    <!-- Top Neuron Tree Icon -->
    <g transform="translate(144, 12)">
      <circle cx="16" cy="6" r="3" fill="#8b5cf6"/>
      <circle cx="6" cy="14" r="3" fill="#8b5cf6"/>
      <circle cx="26" cy="14" r="3" fill="#8b5cf6"/>
      <circle cx="16" cy="20" r="4" fill="#7c3aed"/>
      <line x1="16" y1="6" x2="16" y2="20" stroke="#8b5cf6" stroke-width="1.8"/>
      <line x1="6" y1="14" x2="16" y2="20" stroke="#8b5cf6" stroke-width="1.8"/>
      <line x1="26" y1="14" x2="16" y2="20" stroke="#8b5cf6" stroke-width="1.8"/>
    </g>

    <text x="160" y="58" font-size="18" font-weight="900" fill="#1e293b" text-anchor="middle" letter-spacing="0.5">AI Processing</text>
    <text x="160" y="76" font-size="11.5" font-weight="600" fill="#6d28d9" text-anchor="middle">2-Tier Hybrid Financial Engine</text>

    <!-- ====================================================== -->
    <!-- CENTRAL HERO CIRCUIT BRAIN (Luminous Neumorphic Glow)  -->
    <!-- ====================================================== -->
    <g transform="translate(85, 90)" filter="url(#brain-glow)">
      <!-- Outer Glow Orbit & Radiating Node Lines -->
      <circle cx="75" cy="65" r="62" fill="none" stroke="#bae6fd" stroke-width="1.5" stroke-dasharray="3 3"/>
      
      <!-- Radiating Pins with dots -->
      <line x1="18" y1="65" x2="4" y2="65" stroke="#38bdf8" stroke-width="2"/>
      <circle cx="4" cy="65" r="3" fill="#38bdf8"/>
      <line x1="132" y1="65" x2="146" y2="65" stroke="#818cf8" stroke-width="2"/>
      <circle cx="146" cy="65" r="3" fill="#818cf8"/>
      <line x1="75" y1="8" x2="75" y2="-4" stroke="#06b6d4" stroke-width="2"/>
      <circle cx="75" cy="-4" r="3" fill="#06b6d4"/>
      <line x1="35" y1="25" x2="24" y2="16" stroke="#38bdf8" stroke-width="2"/>
      <circle cx="24" cy="16" r="3" fill="#38bdf8"/>
      <line x1="115" y1="25" x2="126" y2="16" stroke="#a855f7" stroke-width="2"/>
      <circle cx="126" cy="16" r="3" fill="#a855f7"/>

      <!-- Brain Contour (Left & Right Lobes with circuits) -->
      <!-- Left Lobe -->
      <path d="M 75,22 C 52,18 28,32 28,55 C 28,66 34,78 40,84 C 34,96 46,108 60,108 C 67,108 72,104 75,99 Z" 
            fill="url(#brain-grad)" opacity="0.95"/>
      <!-- Right Lobe -->
      <path d="M 75,22 C 98,18 122,32 122,55 C 122,66 116,78 110,84 C 116,96 104,108 90,108 C 83,108 78,104 75,99 Z" 
            fill="url(#brain-grad)" opacity="0.95"/>

      <!-- White Inner Circuit Lines -->
      <path d="M 46,45 L 58,45 L 64,52 M 46,63 L 55,63 L 62,56 M 52,82 L 60,82 L 65,73" 
            fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
      <circle cx="46" cy="45" r="2.5" fill="#ffffff"/>
      <circle cx="46" cy="63" r="2.5" fill="#ffffff"/>
      <circle cx="52" cy="82" r="2.5" fill="#ffffff"/>

      <path d="M 104,45 L 92,45 L 86,52 M 104,63 L 95,63 L 88,56 M 98,82 L 90,82 L 85,73" 
            fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
      <circle cx="104" cy="45" r="2.5" fill="#ffffff"/>
      <circle cx="104" cy="63" r="2.5" fill="#ffffff"/>
      <circle cx="98" cy="82" r="2.5" fill="#ffffff"/>

      <!-- Center AI Badge -->
      <rect x="51" y="48" width="48" height="34" rx="17" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
      <text x="75" y="72" font-size="17" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="1">AI</text>
    </g>

    <!-- 4 Rounded White Pill Items (Below Brain) -->
    <!-- Pill 1: Deterministic Engine (ai-advisor.ts) -->
    <g transform="translate(18, 240)">
      <rect width="284" height="64" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(12, 12)">
        <rect width="40" height="40" rx="8" fill="#f5f3ff"/>
        <circle cx="18" cy="18" r="7" fill="none" stroke="#7c3aed" stroke-width="2"/>
        <line x1="23" y1="23" x2="30" y2="30" stroke="#7c3aed" stroke-width="2.5" stroke-linecap="round"/>
      </g>
      <text x="64" y="28" font-size="12.5" font-weight="800" fill="#047857">1. Deterministic Engine</text>
      <text x="64" y="44" font-size="10" fill="#334155">ai-advisor.ts (100% Math, $0 Cost)</text>
      <text x="64" y="56" font-size="9" font-weight="700" fill="#059669">Hoàn toàn không ảo giác</text>
    </g>

    <!-- Pill 2: Monte Carlo Runway Simulator -->
    <g transform="translate(18, 315)">
      <rect width="284" height="64" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(12, 12)">
        <rect width="40" height="40" rx="8" fill="#fffbeb"/>
        <path d="M 8,28 L 16,18 L 24,22 L 32,10" fill="none" stroke="#d97706" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="32" cy="10" r="3" fill="#d97706"/>
      </g>
      <text x="64" y="28" font-size="12.5" font-weight="800" fill="#b45309">2. Monte Carlo Runway</text>
      <text x="64" y="44" font-size="10" fill="#334155">10,000 Vòng mô phỏng dòng tiền</text>
      <text x="64" y="56" font-size="9" font-weight="700" fill="#d97706">Dự báo số tháng an toàn tài chính</text>
    </g>

    <!-- Pill 3: Golden Ratio Allocation -->
    <g transform="translate(18, 390)">
      <rect width="284" height="64" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(12, 12)">
        <rect width="40" height="40" rx="8" fill="#f0f9ff"/>
        <circle cx="20" cy="20" r="11" fill="none" stroke="#0284c7" stroke-width="2"/>
        <path d="M 20,9 A 11,11 0 0,1 31,20 L 20,20 Z" fill="#0284c7"/>
      </g>
      <text x="64" y="28" font-size="12.5" font-weight="800" fill="#0369a1">3. Golden Ratio Allocator</text>
      <text x="64" y="44" font-size="10" fill="#334155">Phân bổ Quỹ khẩn cấp 6 tháng</text>
      <text x="64" y="56" font-size="9" font-weight="700" fill="#0284c7">Tiền mặt • Vàng SJC • Cổ phiếu VN30</text>
    </g>

    <!-- Pill 4: Gemini 2.5 Flash LLM (BYO-Key) -->
    <g transform="translate(18, 465)">
      <rect width="284" height="64" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(12, 12)">
        <rect width="40" height="40" rx="8" fill="#faf5ff"/>
        <polygon points="20,8 23,16 31,20 23,24 20,32 17,24 9,20 17,16" fill="#7c3aed"/>
      </g>
      <text x="64" y="28" font-size="12.5" font-weight="800" fill="#6d28d9">4. Gemini 2.5 Flash Free</text>
      <text x="64" y="44" font-size="10" fill="#334155">BYO-Key • tool-gateway.ts Sandbox</text>
      <text x="64" y="56" font-size="9" font-weight="700" fill="#7c3aed">Chỉ đọc Allowlist &amp; Ghi bản nháp</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- STAGE 4: DECISION LOGIC & SAFETY GATE                    -->
  <!-- ======================================================== -->
  <g transform="translate(945, 175)" id="col4-decision">
    <rect width="210" height="390" rx="16" fill="#ffffff" stroke="#fde047" stroke-width="1.8" filter="url(#card-shadow)"/>
    <text x="105" y="38" font-size="16" font-weight="800" fill="#1e293b" text-anchor="middle">Safety Gate</text>

    <!-- Branching Decision Tree Graphic -->
    <g transform="translate(65, 55)">
      <rect x="26" y="0" width="28" height="28" rx="4" transform="rotate(45 40 14)" fill="#f59e0b"/>
      <text x="40" y="18" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle">✓</text>
      
      <path d="M 40,32 L 40,48 M 40,48 L 15,62 M 40,48 L 65,62" fill="none" stroke="#f59e0b" stroke-width="2"/>
      <circle cx="15" cy="62" r="5" fill="#10b981"/>
      <circle cx="65" cy="62" r="5" fill="#ef4444"/>
    </g>

    <text x="105" y="150" font-size="11" font-weight="700" fill="#b45309" text-anchor="middle">tool-gateway.ts</text>
    <text x="105" y="165" font-size="9.5" fill="#64748b" text-anchor="middle">Rào chắn an toàn 2 chiều</text>

    <!-- Condition 1: If Human Confirmed (Green Pill) -->
    <g transform="translate(18, 185)">
      <rect width="174" height="68" rx="10" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 20)">
        <circle cx="14" cy="14" r="12" fill="#10b981"/>
        <path d="M 9,14 L 13,18 L 19,10" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
      </g>
      <text x="50" y="28" font-size="12" font-weight="800" fill="#047857">Human Confirmed</text>
      <text x="50" y="44" font-size="9.5" fill="#065f46">Người dùng duyệt bản nháp</text>
      <text x="50" y="58" font-size="9" font-weight="700" fill="#059669">Cho phép ghi vào sổ cái</text>
    </g>

    <!-- Condition 2: If Unconfirmed / Discarded (Red Pill) -->
    <g transform="translate(18, 275)">
      <rect width="174" height="68" rx="10" fill="#fef2f2" stroke="#fecaca" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 20)">
        <circle cx="14" cy="14" r="12" fill="#ef4444"/>
        <line x1="9" y1="9" x2="19" y2="19" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
        <line x1="19" y1="9" x2="9" y2="19" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
      </g>
      <text x="50" y="28" font-size="12" font-weight="800" fill="#991b1b">Draft Only / Discard</text>
      <text x="50" y="44" font-size="9.5" fill="#7f1d1d">Lưu tạm tại draft_plans</text>
      <text x="50" y="58" font-size="9" font-weight="700" fill="#dc2626">Tự hủy sau 7 ngày</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- STAGE 5: AUTOMATED ACTIONS (Right Card)                  -->
  <!-- ======================================================== -->
  <g transform="translate(1190, 115)" id="col5-actions">
    <!-- Card Container -->
    <rect width="250" height="520" rx="16" fill="#ffffff" stroke="#bae6fd" stroke-width="1.8" filter="url(#card-shadow)"/>
    
    <!-- Top Blue Gear Icon -->
    <g transform="translate(110, 16)">
      <circle cx="15" cy="15" r="16" fill="#e0f2fe"/>
      <circle cx="15" cy="15" r="8" fill="none" stroke="#0284c7" stroke-width="2"/>
      <circle cx="15" cy="15" r="3" fill="#0284c7"/>
      <path d="M 15,3 L 15,7 M 15,23 L 15,27 M 3,15 L 7,15 M 23,15 L 27,15" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round"/>
    </g>
    <text x="125" y="66" font-size="16" font-weight="800" fill="#1e293b" text-anchor="middle">Automated Actions</text>

    <!-- Pill 1: Commit Double-Entry Ledger -->
    <g transform="translate(18, 90)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#ecfdf5"/>
        <text x="19" y="26" font-size="16" font-weight="bold" fill="#059669" text-anchor="middle">₫</text>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#047857">Commit to Ledger</text>
      <text x="64" y="46" font-size="10" fill="#334155">Bút toán kép posting.ts</text>
    </g>

    <!-- Pill 2: Seal Cryptographic SHA-256 Chain -->
    <g transform="translate(18, 175)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#f5f3ff"/>
        <rect x="13" y="17" width="12" height="10" rx="1.5" fill="#7c3aed"/>
        <path d="M 15,17 L 15,13 C 15,11 23,11 23,13 L 23,17" fill="none" stroke="#7c3aed" stroke-width="1.8"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#6d28d9">004_ledger_seals</text>
      <text x="64" y="46" font-size="10" fill="#334155">Niêm phong chuỗi băm SHA-256</text>
    </g>

    <!-- Pill 3: GSAP Real-Time Net Worth Refresh -->
    <g transform="translate(18, 260)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#e0f2fe"/>
        <path d="M 8,26 L 16,16 L 24,20 L 30,12" fill="none" stroke="#0284c7" stroke-width="2"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#0369a1">Update Net Worth</text>
      <text x="64" y="46" font-size="10" fill="#334155">Biểu đồ trực quan hóa GSAP</text>
    </g>

    <!-- Pill 4: Telemetry to Grafana Cloud -->
    <g transform="translate(18, 345)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#fef2f2"/>
        <line x1="12" y1="28" x2="26" y2="12" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="26" cy="12" r="3" fill="#dc2626"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#b91c1c">OTLP Telemetry</text>
      <text x="64" y="46" font-size="10" fill="#334155">Grafana Cloud (50GB Free)</text>
    </g>

    <!-- Pill 5: Encrypted Backup Drill -->
    <g transform="translate(18, 430)">
      <rect width="214" height="66" rx="10" fill="#ffffff" stroke="#f1f5f9" stroke-width="1.2" filter="url(#pill-shadow)"/>
      <g transform="translate(14, 13)">
        <rect width="38" height="40" rx="6" fill="#fffbeb"/>
        <ellipse cx="19" cy="14" rx="10" ry="4" fill="none" stroke="#d97706" stroke-width="1.5"/>
        <path d="M 9,14 L 9,26 C 9,30 29,30 29,26 L 29,14" fill="none" stroke="#d97706" stroke-width="1.5"/>
      </g>
      <text x="64" y="30" font-size="12.5" font-weight="800" fill="#b45309">Backblaze B2 Dump</text>
      <text x="64" y="46" font-size="10" fill="#334155">AES-256 &amp; restore-verify.sh</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- MAIN FLOW CONNECTORS (Dotted Arrow Lines)                -->
  <!-- ======================================================== -->
  <g fill="none">
    <!-- Col 1 (Trigger) -> Col 2 (Grounding) -->
    <line x1="310" y1="370" x2="345" y2="370" stroke="#0284c7" stroke-width="2.2" stroke-dasharray="4 3" marker-end="url(#arr-blue)"/>

    <!-- Col 2 (Grounding) -> Col 3 (AI Hero) -->
    <line x1="555" y1="370" x2="590" y2="370" stroke="#0284c7" stroke-width="2.2" stroke-dasharray="4 3" marker-end="url(#arr-blue)"/>

    <!-- Col 3 (AI Hero) -> Col 4 (Decision Gate) -->
    <line x1="910" y1="370" x2="945" y2="370" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="4 3" marker-end="url(#arr-amber)"/>

    <!-- Col 4 (Human Confirmed) -> Col 5 (Actions) -->
    <path d="M 1155, 395 C 1170, 395 1175, 300 1190, 300" stroke="#10b981" stroke-width="2.2" stroke-dasharray="4 3" marker-end="url(#arr-green)"/>
  </g>


  <!-- ======================================================== -->
  <!-- BOTTOM FEEDBACK & OPTIMIZATION LOOP BANNER               -->
  <!-- ======================================================== -->
  <g transform="translate(380, 770)" id="bottom-feedback-banner">
    <rect width="840" height="68" rx="34" fill="#ffffff" stroke="#c7d2fe" stroke-width="1.8" filter="url(#card-shadow)"/>
    
    <!-- Left Green Gauge Icon -->
    <g transform="translate(24, 15)">
      <circle cx="19" cy="19" r="18" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/>
      <path d="M 19,19 L 26,12" stroke="#059669" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="19" cy="19" r="3" fill="#059669"/>
    </g>

    <text x="80" y="32" font-size="15" font-weight="900" fill="#1e293b">Feedback &amp; Continuous Optimization Loop</text>
    <text x="80" y="50" font-size="11" fill="#475569">Đối soát sổ cái thực tế → Hiệu chỉnh phân bổ danh mục tài sản &amp; Tự học quy tắc gán nhãn #Tag (NFD)</text>
  </g>

  <!-- Feedback Dotted Routing Lines -->
  <g fill="none">
    <!-- From Col 1 down to Feedback Banner -->
    <path d="M 185, 635 L 185, 804 L 380, 804" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#arr-blue)"/>

    <!-- From Col 4 (If Discarded) down to Feedback Banner -->
    <path d="M 1050, 565 L 1050, 770" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#arr-red)"/>

    <!-- From Col 5 (Actions) down to Feedback Banner -->
    <path d="M 1315, 635 L 1315, 804 L 1220, 804" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#arr-blue)"/>

    <!-- Arrow Pointing UP from Feedback Banner into AI Hero Card! -->
    <line x1="750" y1="770" x2="750" y2="655" stroke="#7c3aed" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#arr-purple)"/>
    <rect x="690" y="705" width="120" height="20" rx="4" fill="#f5f3ff" stroke="#ddd6fe" stroke-width="1"/>
    <text x="750" y="719" font-size="9.5" font-weight="800" fill="#7c3aed" text-anchor="middle">Active Learning Loop</text>
  </g>

</svg>
`;
}

async function renderAIDiagram() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildAIArchitectureSVG();
  const svgPath1 = path.join(outDir1, '06-ai-architecture.svg');
  const pngPath1 = path.join(outDir1, '06-ai-architecture.png');
  const svgPath2 = path.join(outDir2, '06-ai-architecture.svg');
  const pngPath2 = path.join(outDir2, '06-ai-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1600, height: 980 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f8faff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`AI Architecture Diagram generated successfully: ${pngPath1}`);
}

renderAIDiagram().catch(err => {
  console.error(err);
  process.exit(1);
});
