import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildMvcStyleWebAppArch() {
  const width = 1200;
  const height = 870;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arrow-black" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
      <path d="M0,0.5 L6,3 L0,5.5 Z" fill="#1e293b"/>
    </marker>
    <marker id="arrow-blue" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
      <path d="M0,0.5 L6,3 L0,5.5 Z" fill="#0284c7"/>
    </marker>
    <!-- Soft Drop Shadow -->
    <filter id="soft-shadow" x="-5%" y="-5%" width="112%" height="112%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.08"/>
    </filter>
  </defs>

  <!-- ======================================================== -->
  <!-- COLUMN HEADERS                                           -->
  <!-- ======================================================== -->
  <text x="65" y="38" font-size="20" font-weight="800" fill="#0f172a" text-anchor="middle">Users</text>
  <text x="225" y="38" font-size="20" font-weight="800" fill="#0f172a" text-anchor="middle">Client</text>
  <text x="560" y="38" font-size="20" font-weight="800" fill="#0f172a" text-anchor="middle">Application</text>
  <text x="985" y="38" font-size="20" font-weight="800" fill="#0f172a" text-anchor="middle">Data &amp; Subsystems</text>

  <!-- ======================================================== -->
  <!-- 1. USERS COLUMN (LEFT)                                   -->
  <!-- ======================================================== -->
  <g transform="translate(30, 85)">
    <!-- User 1: End User -->
    <g transform="translate(0, 0)">
      <circle cx="35" cy="22" r="18" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <path d="M12, 60 C12, 42 22, 38 35, 38 C48, 38 58, 42 58, 60 Z" fill="#cbd5e1" stroke="#94a3b8" stroke-width="2"/>
      <text x="35" y="78" font-size="11" font-weight="700" fill="#334155" text-anchor="middle">End User</text>
    </g>

    <!-- User 2: Ops / Admin -->
    <g transform="translate(0, 160)">
      <circle cx="35" cy="22" r="18" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <path d="M12, 60 C12, 42 22, 38 35, 38 C48, 38 58, 42 58, 60 Z" fill="#cbd5e1" stroke="#94a3b8" stroke-width="2"/>
      <text x="35" y="78" font-size="11" font-weight="700" fill="#334155" text-anchor="middle">Ops / Admin</text>
    </g>

    <!-- User 3: Developer / QA -->
    <g transform="translate(0, 320)">
      <circle cx="35" cy="22" r="18" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <path d="M12, 60 C12, 42 22, 38 35, 38 C48, 38 58, 42 58, 60 Z" fill="#cbd5e1" stroke="#94a3b8" stroke-width="2"/>
      <text x="35" y="78" font-size="11" font-weight="700" fill="#334155" text-anchor="middle">Dev / QA</text>
    </g>
  </g>

  <!-- Horizontal Bidirectional Arrows: Users <-> Client Monitors -->
  <g stroke="#334155" stroke-width="1.6">
    <line x1="102" y1="122" x2="132" y2="122"/>
    <polygon points="102,122 107,119 107,125" fill="#334155"/>
    <polygon points="132,122 127,119 127,125" fill="#334155"/>

    <line x1="102" y1="282" x2="132" y2="282"/>
    <polygon points="102,282 107,279 107,285" fill="#334155"/>
    <polygon points="132,282 127,279 127,285" fill="#334155"/>

    <line x1="102" y1="442" x2="132" y2="442"/>
    <polygon points="102,442 107,439 107,445" fill="#334155"/>
    <polygon points="132,442 127,439 127,445" fill="#334155"/>
  </g>


  <!-- ======================================================== -->
  <!-- 2. CLIENT COLUMN (SCREENS + UI LIBRARIES)                -->
  <!-- ======================================================== -->
  <g transform="translate(140, 60)">
    <!-- Main Client Box -->
    <rect width="170" height="520" rx="14" fill="#eaf2fb" stroke="#cbd5e1" stroke-width="1.5" filter="url(#soft-shadow)"/>

    <!-- Monitor 1: User Web SPA (Dashboard & Net Worth) -->
    <g transform="translate(25, 25)">
      <!-- Monitor Frame -->
      <rect x="0" y="0" width="120" height="82" rx="5" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
      <rect x="5" y="5" width="110" height="72" fill="#0f172a"/>
      <!-- Screen Graphic: Pie / Donut Chart & Lines -->
      <circle cx="45" cy="41" r="22" fill="none" stroke="#10b981" stroke-width="8"/>
      <circle cx="45" cy="41" r="22" fill="none" stroke="#0ea5e9" stroke-width="8" stroke-dasharray="45 100"/>
      <circle cx="45" cy="41" r="22" fill="none" stroke="#f59e0b" stroke-width="8" stroke-dasharray="25 100" stroke-dashoffset="-45"/>
      <rect x="80" y="24" width="28" height="6" rx="2" fill="#38bdf8"/>
      <rect x="80" y="34" width="22" height="6" rx="2" fill="#34d399"/>
      <rect x="80" y="44" width="25" height="6" rx="2" fill="#fbbf24"/>
      <!-- Stand -->
      <rect x="52" y="82" width="16" height="14" fill="#94a3b8"/>
      <rect x="36" y="96" width="48" height="6" rx="2" fill="#64748b"/>
      <text x="60" y="118" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">User Web SPA</text>
      <text x="60" y="132" font-size="9" fill="#475569" text-anchor="middle">(Vite 8 + React 18)</text>
    </g>

    <!-- Monitor 2: AI Financial Studio (Bar Charts & Runway) -->
    <g transform="translate(25, 185)">
      <rect x="0" y="0" width="120" height="82" rx="5" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
      <rect x="5" y="5" width="110" height="72" fill="#f8fafc"/>
      <!-- Bar Chart Graphic -->
      <rect x="18" y="42" width="14" height="28" fill="#3b82f6"/>
      <rect x="38" y="26" width="14" height="44" fill="#10b981"/>
      <rect x="58" y="34" width="14" height="36" fill="#f59e0b"/>
      <rect x="78" y="18" width="14" height="52" fill="#8b5cf6"/>
      <!-- Stand -->
      <rect x="52" y="82" width="16" height="14" fill="#94a3b8"/>
      <rect x="36" y="96" width="48" height="6" rx="2" fill="#64748b"/>
      <text x="60" y="118" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">AI Advisor Studio</text>
      <text x="60" y="132" font-size="9" fill="#475569" text-anchor="middle">(Runway &amp; Simulators)</text>
    </g>

    <!-- Monitor 3: Transaction Ledger & OCR Review -->
    <g transform="translate(25, 345)">
      <rect x="0" y="0" width="120" height="82" rx="5" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
      <rect x="5" y="5" width="110" height="72" fill="#f8fafc"/>
      <!-- Table Grid Graphic -->
      <rect x="12" y="14" width="96" height="54" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <line x1="12" y1="26" x2="108" y2="26" stroke="#cbd5e1" stroke-width="1"/>
      <line x1="12" y1="38" x2="108" y2="38" stroke="#cbd5e1" stroke-width="1"/>
      <line x1="12" y1="50" x2="108" y2="50" stroke="#cbd5e1" stroke-width="1"/>
      <line x1="42" y1="14" x2="42" y2="68" stroke="#cbd5e1" stroke-width="1"/>
      <line x1="75" y1="14" x2="75" y2="68" stroke="#cbd5e1" stroke-width="1"/>
      <!-- Stand -->
      <rect x="52" y="82" width="16" height="14" fill="#94a3b8"/>
      <rect x="36" y="96" width="48" height="6" rx="2" fill="#64748b"/>
      <text x="60" y="118" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">Ledger &amp; OCR Modal</text>
      <text x="60" y="132" font-size="9" fill="#475569" text-anchor="middle">(Double-Entry Grid)</text>
    </g>

    <!-- Sub-box: UI Libraries beneath Client -->
    <g transform="translate(0, 545)">
      <rect width="170" height="235" rx="14" fill="#eaf2fb" stroke="#cbd5e1" stroke-width="1.5" filter="url(#soft-shadow)"/>
      <text x="85" y="26" font-size="14" font-weight="800" fill="#0f172a" text-anchor="middle">UI Libraries &amp; Shell</text>
      
      <!-- Badges / Tech items -->
      <rect x="15" y="40" width="140" height="30" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="85" y="60" font-size="12" font-weight="700" fill="#0284c7" text-anchor="middle">⚛️ React 18 &amp; Vite 8</text>

      <rect x="15" y="78" width="140" height="30" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="85" y="98" font-size="12" font-weight="700" fill="#059669" text-anchor="middle">🎨 Botanical GSAP UI</text>

      <rect x="15" y="116" width="140" height="30" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="85" y="136" font-size="12" font-weight="700" fill="#475569" text-anchor="middle">📱 Android Shell (Cap)</text>

      <rect x="15" y="154" width="140" height="30" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="85" y="174" font-size="12" font-weight="700" fill="#7c3aed" text-anchor="middle">🛡️ Admin Ops Portal</text>

      <rect x="15" y="192" width="140" height="30" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="85" y="212" font-size="11" font-weight="600" fill="#334155" text-anchor="middle">IndexedDB / Local Cache</text>
    </g>
  </g>

  <!-- Bidirectional Arrow: Client <-> UI Libraries -->
  <g stroke="#334155" stroke-width="1.6">
    <line x1="225" y1="585" x2="225" y2="600"/>
    <polygon points="225,585 222,590 228,590" fill="#334155"/>
    <polygon points="225,600 222,595 228,595" fill="#334155"/>
  </g>


  <!-- ======================================================== -->
  <!-- 3. APPLICATION TIER (CENTRAL BOX: MVC CORE)              -->
  <!-- ======================================================== -->
  <g transform="translate(350, 60)">
    <!-- Main Application Container -->
    <rect width="415" height="780" rx="16" fill="#eaf2fb" stroke="#93c5fd" stroke-width="1.8" filter="url(#soft-shadow)"/>

    <!-- BOX A (Top-Left): Dispatcher & Ingress Gateway -->
    <g transform="translate(25, 25)">
      <rect width="170" height="155" rx="8" fill="#fffdfa" stroke="#d5c8b5" stroke-width="1.5" filter="url(#soft-shadow)"/>
      <text x="85" y="28" font-size="15" font-weight="800" fill="#0f172a" text-anchor="middle">Dispatcher</text>
      <text x="85" y="44" font-size="10" font-style="italic" fill="#64748b" text-anchor="middle">(Fastify Router &amp; Gateway)</text>
      <line x1="15" y1="52" x2="155" y2="52" stroke="#e2d5c0" stroke-width="1"/>
      
      <text x="18" y="72" font-size="11" font-weight="600" fill="#334155">• worker-gateway.ts</text>
      <text x="18" y="90" font-size="11" font-weight="600" fill="#334155">• Cloudflare Pages CDN</text>
      <text x="18" y="108" font-size="11" font-weight="600" fill="#334155">• Profile: user vs ops</text>
      <text x="18" y="126" font-size="11" font-weight="600" fill="#059669">• Fail-Closed Guard</text>
      <text x="18" y="144" font-size="11" font-weight="600" fill="#0284c7">• OpenAPI Route Pin</text>
    </g>

    <!-- BOX B (Top-Right): Domain Models (Stacked Effect) -->
    <g transform="translate(225, 25)">
      <!-- Back card -->
      <rect x="6" y="-6" width="160" height="155" rx="8" fill="#fdfbf7" stroke="#cbd5e1" stroke-width="1.2"/>
      <!-- Front card -->
      <rect x="0" y="0" width="160" height="155" rx="8" fill="#fffdfa" stroke="#d5c8b5" stroke-width="1.5" filter="url(#soft-shadow)"/>
      <text x="80" y="28" font-size="15" font-weight="800" fill="#0f172a" text-anchor="middle">Models</text>
      <text x="80" y="44" font-size="10" font-style="italic" fill="#64748b" text-anchor="middle">(Data &amp; Financial Invariants)</text>
      <line x1="15" y1="52" x2="145" y2="52" stroke="#e2d5c0" stroke-width="1"/>

      <text x="16" y="72" font-size="11" font-weight="600" fill="#334155">• Double-Entry Ledger</text>
      <text x="16" y="90" font-size="11" font-weight="600" fill="#334155">• exact.ts (Zero-Float)</text>
      <text x="16" y="108" font-size="11" font-weight="600" fill="#334155">• target-model (87T)</text>
      <text x="16" y="126" font-size="11" font-weight="600" fill="#059669">• SHA-256 Hash Seals</text>
      <text x="16" y="144" font-size="11" font-weight="600" fill="#b91c1c">• verify-pins.ts Gate</text>
    </g>

    <!-- BOX C (Middle): Controllers / Application Modules (Stacked Effect) -->
    <g transform="translate(85, 275)">
      <!-- Back card 2 -->
      <rect x="10" y="-10" width="245" height="205" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
      <!-- Back card 1 -->
      <rect x="5" y="-5" width="245" height="205" rx="8" fill="#fdfbf7" stroke="#cbd5e1" stroke-width="1.2"/>
      <!-- Front card -->
      <rect x="0" y="0" width="245" height="205" rx="8" fill="#fffdfa" stroke="#d5c8b5" stroke-width="1.5" filter="url(#soft-shadow)"/>
      <text x="122" y="30" font-size="16" font-weight="800" fill="#0f172a" text-anchor="middle">Controllers</text>
      <text x="122" y="46" font-size="11" font-style="italic" fill="#64748b" text-anchor="middle">(Fastify 4 Modular Monolith)</text>
      <line x1="20" y1="56" x2="225" y2="56" stroke="#e2d5c0" stroke-width="1"/>

      <text x="22" y="78" font-size="12" font-weight="700" fill="#047857">1. Ledger &amp; Posting Controller</text>
      <text x="32" y="95" font-size="11" fill="#475569">posting.ts • Minor units • Balance invariants</text>

      <text x="22" y="118" font-size="12" font-weight="700" fill="#0369a1">2. OCR &amp; Ingestion Controller</text>
      <text x="32" y="135" font-size="11" fill="#475569">WinRT 3-Pass layout OCR • Bank parsers</text>

      <text x="22" y="158" font-size="12" font-weight="700" fill="#6d28d9">3. AI Advisor &amp; Tool Gateway</text>
      <text x="32" y="175" font-size="11" fill="#475569">Quantitative simulator • Read-only Gemini API</text>

      <text x="22" y="196" font-size="11" font-weight="600" fill="#b45309">4. Auth: Passwordless OTP + Argon2id/Pepper</text>
    </g>

    <!-- BOX D (Bottom): Views / Response Formatter (Stacked Paper Effect) -->
    <g transform="translate(60, 565)">
      <!-- Back page -->
      <rect x="6" y="-6" width="140" height="150" rx="4" fill="#fdfbf7" stroke="#cbd5e1" stroke-width="1"/>
      <!-- Front page -->
      <rect x="0" y="0" width="140" height="150" rx="4" fill="#fffdfa" stroke="#d5c8b5" stroke-width="1.5" filter="url(#soft-shadow)"/>
      <text x="70" y="28" font-size="15" font-weight="800" fill="#0f172a" text-anchor="middle">Views</text>
      <text x="70" y="44" font-size="10" font-style="italic" fill="#64748b" text-anchor="middle">(DTO &amp; Renderers)</text>
      <line x1="15" y1="52" x2="125" y2="52" stroke="#e2d5c0" stroke-width="1"/>

      <text x="14" y="74" font-size="11" font-weight="600" fill="#334155">• REST JSON DTOs</text>
      <text x="14" y="94" font-size="11" font-weight="600" fill="#334155">• NDJSON Streams</text>
      <text x="14" y="114" font-size="11" font-weight="600" fill="#334155">• Draft Plans Output</text>
      <text x="14" y="134" font-size="11" font-weight="600" fill="#b91c1c">• Fail-Closed Errors</text>
    </g>

    <!-- INTERNAL MVC ARROWS -->
    <!-- Dispatcher -> Controllers -->
    <path d="M110, 185 L110, 275" fill="none" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-black)"/>
    <text x="118" y="235" font-size="12" font-style="italic" fill="#1e293b">Route</text>

    <!-- Controllers -> Models (Bidirectional) -->
    <g stroke="#1e293b" stroke-width="1.8">
      <line x1="285" y1="270" x2="285" y2="185"/>
      <polygon points="285,185 281,192 289,192" fill="#1e293b"/>

      <line x1="315" y1="185" x2="315" y2="270"/>
      <polygon points="315,270 311,263 319,263" fill="#1e293b"/>
    </g>

    <!-- Controllers -> Views -->
    <path d="M175, 485 L175, 560" fill="none" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-black)"/>
    <text x="185" y="525" font-size="12" font-style="italic" fill="#1e293b">Render</text>
  </g>

  <!-- ======================================================== -->
  <!-- CROSS-TIER CONNECTING FLOWS (CLIENT <-> APPLICATION)     -->
  <!-- ======================================================== -->
  <!-- Request: Client -> Dispatcher -->
  <path d="M312, 140 L370, 140" fill="none" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-black)"/>
  <text x="340" y="130" font-size="12" font-weight="600" fill="#1e293b" text-anchor="middle">Request</text>

  <!-- Send: Controllers -> Client (JSON / REST) -->
  <path d="M430, 410 L315, 410" fill="none" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-black)"/>
  <text x="365" y="400" font-size="12" font-weight="600" fill="#1e293b" text-anchor="middle">Send</text>
  <text x="365" y="426" font-size="10" font-style="italic" fill="#64748b" text-anchor="middle">- JSON REST</text>

  <!-- Display: Views -> Client -->
  <path d="M405, 680 L315, 550" fill="none" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-black)"/>
  <text x="330" y="635" font-size="12" font-weight="600" fill="#1e293b">Display</text>


  <!-- ======================================================== -->
  <!-- 4. RIGHT COLUMN (DATA, WORKERS/SOLVERS, CLOUD & CI/CD)   -->
  <!-- ======================================================== -->

  <!-- BOX 1: DATA TIER (TOP-RIGHT) -->
  <g transform="translate(800, 60)">
    <rect width="370" height="210" rx="14" fill="#eaf2fb" stroke="#cbd5e1" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <text x="185" y="30" font-size="16" font-weight="800" fill="#0f172a" text-anchor="middle">Data Tier</text>

    <!-- 3D SQL Database Cylinder Icon -->
    <g transform="translate(240, 50)">
      <path d="M10,12 C10,4 90,4 90,12 L90,62 C90,70 10,70 10,62 Z" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
      <ellipse cx="50" cy="12" rx="40" ry="9" fill="#f1f5f9" stroke="#64748b" stroke-width="2"/>
      <ellipse cx="50" cy="37" rx="40" ry="9" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>
      <text x="50" y="52" font-size="13" font-weight="800" fill="#336791" text-anchor="middle">PostgreSQL</text>
    </g>

    <!-- Details on Data Tier -->
    <g transform="translate(20, 50)">
      <text x="0" y="18" font-size="13" font-weight="800" fill="#047857">PostgreSQL 16 (Neon / Local)</text>
      <text x="0" y="38" font-size="11" fill="#334155">• public: Sổ cái kép &amp; SHA-256 Seals</text>
      <text x="0" y="56" font-size="11" fill="#334155">• fw_control: Worker Leases &amp; Jobs</text>
      <text x="0" y="74" font-size="11" fill="#334155">• fw_ops: Audit Log &amp; Emergency</text>
      <text x="0" y="94" font-size="11" font-weight="700" fill="#059669">Row-Level Security (RLS) Active</text>

      <line x1="0" y1="108" x2="190" y2="108" stroke="#cbd5e1" stroke-width="1"/>
      <text x="0" y="126" font-size="12" font-weight="700" fill="#0284c7">Cloudflare D1 (Edge SQLite)</text>
      <text x="0" y="144" font-size="11" fill="#475569">Cache giá Vàng/VN30 30s &amp; Tag rules</text>
    </g>
  </g>

  <!-- Flow: Models <-> Data Tier (Read/Write) -->
  <g stroke="#1e293b" stroke-width="1.8">
    <line x1="740" y1="130" x2="795" y2="130"/>
    <polygon points="795,130 788,126 788,134" fill="#1e293b"/>

    <line x1="795" y1="150" x2="740" y2="150"/>
    <polygon points="740,150 747,146 747,154" fill="#1e293b"/>
  </g>
  <text x="768" y="118" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">Read /</text>
  <text x="768" y="172" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">Write</text>


  <!-- BOX 2: SOLVERS & ASYNC WORKERS (MIDDLE-RIGHT) -->
  <g transform="translate(800, 290)">
    <rect width="370" height="235" rx="14" fill="#eaf2fb" stroke="#cbd5e1" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <text x="185" y="28" font-size="16" font-weight="800" fill="#0f172a" text-anchor="middle">Solvers &amp; Background Workers</text>

    <!-- Worker badges inside -->
    <g transform="translate(20, 42)">
      <!-- Worker 1 -->
      <rect x="0" y="0" width="330" height="32" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="21" font-size="12" font-weight="700" fill="#0f172a">1. Ingestion Worker:</text>
      <text x="145" y="21" font-size="11" fill="#475569">CSV parse &amp; WinRT 3-Pass OCR</text>

      <!-- Worker 2 -->
      <rect x="0" y="38" width="330" height="32" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="59" font-size="12" font-weight="700" fill="#0f172a">2. Market Worker:</text>
      <text x="135" y="59" font-size="11" fill="#475569">Polling SJC Gold &amp; VN30 Quotes</text>

      <!-- Worker 3 -->
      <rect x="0" y="76" width="330" height="32" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="97" font-size="12" font-weight="700" fill="#0f172a">3. Forecast Worker:</text>
      <text x="145" y="97" font-size="11" fill="#475569">Monte Carlo Runway &amp; Simulators</text>

      <!-- Worker 4 -->
      <rect x="0" y="114" width="330" height="32" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="135" font-size="12" font-weight="700" fill="#0f172a">4. Agent Worker:</text>
      <text x="125" y="135" font-size="11" fill="#475569">Multi-turn Financial Planning</text>

      <!-- Worker 5 -->
      <rect x="0" y="152" width="330" height="32" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="173" font-size="12" font-weight="700" fill="#0f172a">5. Retention Reaper:</text>
      <text x="150" y="173" font-size="11" fill="#475569">Purge expired tokens &amp; 7d drafts</text>
    </g>
  </g>

  <!-- Flow: Controllers <-> Solvers/Workers (Execute) -->
  <g stroke="#1e293b" stroke-width="1.8">
    <line x1="685" y1="390" x2="795" y2="390"/>
    <polygon points="795,390 788,386 788,394" fill="#1e293b"/>

    <line x1="795" y1="410" x2="685" y2="410"/>
    <polygon points="685,410 692,406 692,414" fill="#1e293b"/>
  </g>
  <text x="740" y="380" font-size="12" font-weight="600" fill="#1e293b" text-anchor="middle">Execute</text>


  <!-- BOX 3: CLOUD SERVICES & DEVSECOPS CI/CD (BOTTOM-RIGHT) -->
  <g transform="translate(800, 545)">
    <rect width="370" height="295" rx="14" fill="#eaf2fb" stroke="#cbd5e1" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <text x="185" y="28" font-size="16" font-weight="800" fill="#0f172a" text-anchor="middle">Cloud Services &amp; DevSecOps ($0)</text>

    <!-- Cloud service cards -->
    <g transform="translate(20, 42)">
      <!-- Item 1: Gemini AI -->
      <rect x="0" y="0" width="330" height="42" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="20" font-size="12" font-weight="800" fill="#7c3aed">🤖 Google Gemini 2.5 Flash Free</text>
      <text x="12" y="35" font-size="10" fill="#64748b">LLM Advisory • ToolGateway Read-Only • $0 BYO-Key</text>

      <!-- Item 2: Email OTP -->
      <rect x="0" y="48" width="330" height="42" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="68" font-size="12" font-weight="800" fill="#047857">✉️ Resend API / Mail Sink</text>
      <text x="12" y="83" font-size="10" fill="#64748b">Passwordless OTP Delivery • Zero Credential Phishing</text>

      <!-- Item 3: Backblaze B2 -->
      <rect x="0" y="96" width="330" height="42" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="116" font-size="12" font-weight="800" fill="#d97706">☁️ Backblaze B2 (Bandwidth Alliance)</text>
      <text x="12" y="131" font-size="10" fill="#64748b">AES-256 Encrypted pg_dump Backups • $0 Free Egress</text>

      <!-- Item 4: GitHub Actions CI/CD -->
      <rect x="0" y="144" width="330" height="42" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="164" font-size="12" font-weight="800" fill="#0f172a">🐙 GitHub Actions CI/CD (ci-cd-production.yml)</text>
      <text x="12" y="179" font-size="10" fill="#b91c1c">Gate verify-pins.ts • 140+ Vitest tests • Secret Leak Audit</text>

      <!-- Item 5: Grafana Cloud -->
      <rect x="0" y="192" width="330" height="42" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="12" y="212" font-size="12" font-weight="800" fill="#0284c7">📊 Grafana Cloud Free + Prometheus</text>
      <text x="12" y="227" font-size="10" fill="#64748b">50GB Logs/mo • OTLP Metrics • 10k Series Monitoring</text>
    </g>
  </g>

  <!-- Flow: Controllers -> Cloud Services (Query / Sync) -->
  <path d="M685, 450 Q750, 480 795, 600" fill="none" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-black)"/>
  <text x="750" y="525" font-size="12" font-weight="600" fill="#1e293b">Query /</text>
  <text x="750" y="540" font-size="12" font-weight="600" fill="#1e293b">Sync API</text>

</svg>
`;
}

async function renderMvcStyle() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildMvcStyleWebAppArch();
  const svgPath1 = path.join(outDir1, '02-web-application-architecture.svg');
  const pngPath1 = path.join(outDir1, '02-web-application-architecture.png');
  const svgPath2 = path.join(outDir2, '02-web-application-architecture.svg');
  const pngPath2 = path.join(outDir2, '02-web-application-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1200, height: 870 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`MVC-style Web Application Architecture generated successfully: ${pngPath1}`);
}

renderMvcStyle().catch(err => {
  console.error(err);
  process.exit(1);
});
