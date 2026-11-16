import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildCalibraintStyleDiagram() {
  const width = 1200;
  const height = 750;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arr-dark" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
      <path d="M0,0.5 L5,3 L0,5.5 Z" fill="#1e293b"/>
    </marker>
    <marker id="arr-purple" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
      <path d="M0,0.5 L5,3 L0,5.5 Z" fill="#581c87"/>
    </marker>
    <marker id="arr-orange" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
      <path d="M0,0.5 L5,3 L0,5.5 Z" fill="#c2410c"/>
    </marker>
    <marker id="arr-teal" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
      <path d="M0,0.5 L5,3 L0,5.5 Z" fill="#0c4a60"/>
    </marker>

    <!-- Drop Shadow -->
    <filter id="soft-shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.06"/>
    </filter>
  </defs>

  <!-- ======================================================== -->
  <!-- 1. TOP BRAND / TITLE                                     -->
  <!-- ======================================================== -->
  <g transform="translate(50, 40)">
    <!-- FinWeave Leaf / Shield Vector Icon -->
    <path d="M0, 14 L14, 2 Z" stroke="#059669" stroke-width="4" stroke-linecap="round"/>
    <path d="M7, 24 L22, 9 L15, 2 Z" fill="#059669"/>
    <path d="M12, 28 L27, 13" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
    <text x="35" y="24" font-size="22" font-weight="900" fill="#0f172a" letter-spacing="-0.5">FinWeave</text>
    <text x="35" y="38" font-size="10" font-weight="700" fill="#059669" letter-spacing="1">ZERO-DOLLAR PRODUCTION ARCHITECTURE</text>
  </g>

  <!-- ======================================================== -->
  <!-- 2. TOP BOX: OBSERVABILITY & SRE TOOLS                    -->
  <!-- ======================================================== -->
  <g transform="translate(380, 20)">
    <!-- Outer Container -->
    <rect width="440" height="140" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" filter="url(#soft-shadow)"/>
    
    <!-- Top Teal Header Banner -->
    <rect width="440" height="34" rx="4" fill="#0c4a60"/>
    <rect y="26" width="440" height="8" fill="#0c4a60"/>
    <text x="220" y="23" font-size="14" font-weight="800" fill="#ffffff" text-anchor="middle">Observability &amp; SRE Tooling</text>

    <!-- Subtitle Banner -->
    <text x="220" y="47" font-size="10" font-weight="600" fill="#64748b" text-anchor="middle">Administration &amp; Health Layers</text>

    <!-- 3 Action Blocks inside -->
    <g transform="translate(15, 58)">
      <!-- Block 1: Grafana Cloud -->
      <rect x="0" y="0" width="125" height="66" rx="3" fill="#e6f6f8" stroke="#a5e5eb" stroke-width="1.2"/>
      <text x="62" y="26" font-size="11" font-weight="800" fill="#0c4a60" text-anchor="middle">Grafana Cloud</text>
      <text x="62" y="42" font-size="10" fill="#334155" text-anchor="middle">OTLP Metrics</text>
      <text x="62" y="56" font-size="9" font-style="italic" fill="#64748b" text-anchor="middle">&amp; 50GB Logs ($0)</text>

      <!-- Block 2: API Documentation -->
      <rect x="142" y="0" width="125" height="66" rx="3" fill="#e6f6f8" stroke="#a5e5eb" stroke-width="1.2"/>
      <text x="204" y="26" font-size="11" font-weight="800" fill="#0c4a60" text-anchor="middle">API Contracts</text>
      <text x="204" y="42" font-size="10" fill="#334155" text-anchor="middle">OpenAPI 3.0</text>
      <text x="204" y="56" font-size="9" font-style="italic" fill="#64748b" text-anchor="middle">SHA-256 Pinned</text>

      <!-- Block 3: SRE Health -->
      <rect x="285" y="0" width="125" height="66" rx="3" fill="#0c4a60" stroke="#0c4a60" stroke-width="1.2"/>
      <text x="347" y="26" font-size="11" font-weight="800" fill="#ffffff" text-anchor="middle">Health &amp; Security</text>
      <text x="347" y="42" font-size="10" fill="#e2e8f0" text-anchor="middle">verify-pins.ts</text>
      <text x="347" y="56" font-size="9" font-style="italic" fill="#94a3b8" text-anchor="middle">Fail-Closed Check</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 3. LEFT BOX: CLIENTS (CRIMSON HEADER)                    -->
  <!-- ======================================================== -->
  <g transform="translate(50, 185)">
    <rect width="230" height="520" rx="4" fill="#ffffff" stroke="#9b1c31" stroke-width="1.4" filter="url(#soft-shadow)"/>
    
    <!-- Header Banner -->
    <rect width="230" height="36" rx="4" fill="#9b1c31"/>
    <rect y="28" width="230" height="8" fill="#9b1c31"/>
    <text x="115" y="24" font-size="15" font-weight="800" fill="#ffffff" text-anchor="middle">Clients</text>

    <!-- Subtitle -->
    <text x="115" y="52" font-size="10" font-weight="600" fill="#94a3b8" text-anchor="middle">Client Presentation Layers</text>

    <!-- 3 Client Cards -->
    <g transform="translate(15, 65)">
      <!-- Client 1: User Web SPA -->
      <g transform="translate(0, 0)">
        <rect width="200" height="125" rx="3" fill="#fee2e2" stroke="#fca5a5" stroke-width="1.2"/>
        <text x="100" y="26" font-size="13" font-weight="800" fill="#991b1b" text-anchor="middle">User Web Application</text>
        <line x1="15" y1="36" x2="185" y2="36" stroke="#fca5a5" stroke-width="0.8"/>
        <text x="15" y="56" font-size="11" font-weight="600" fill="#450a0a">• React 18 &amp; Vite 8 SPA</text>
        <text x="15" y="74" font-size="11" fill="#7f1d1d">• Botanical Forest UI Theme</text>
        <text x="15" y="92" font-size="11" fill="#7f1d1d">• Ledger, Cash &amp; Assets Modal</text>
        <text x="15" y="110" font-size="10" font-weight="700" fill="#b91c1c">Cloudflare Pages ($0 Host)</text>
      </g>

      <!-- Client 2: Android Shell PWA -->
      <g transform="translate(0, 145)">
        <rect width="200" height="125" rx="3" fill="#fee2e2" stroke="#fca5a5" stroke-width="1.2"/>
        <text x="100" y="26" font-size="13" font-weight="800" fill="#991b1b" text-anchor="middle">Mobile &amp; Android Client</text>
        <line x1="15" y1="36" x2="185" y2="36" stroke="#fca5a5" stroke-width="0.8"/>
        <text x="15" y="56" font-size="11" font-weight="600" fill="#450a0a">• Capacitor WebView Shell</text>
        <text x="15" y="74" font-size="11" fill="#7f1d1d">• Signed APK v0.1.9 Release</text>
        <text x="15" y="92" font-size="11" fill="#7f1d1d">• Native Bridge Interface</text>
        <text x="15" y="110" font-size="10" font-weight="700" fill="#b91c1c">Touch UX &amp; Local Outbox</text>
      </g>

      <!-- Client 3: Desktop Browser -->
      <g transform="translate(0, 290)">
        <rect width="200" height="135" rx="3" fill="#fee2e2" stroke="#fca5a5" stroke-width="1.2"/>
        <text x="100" y="26" font-size="13" font-weight="800" fill="#991b1b" text-anchor="middle">Desktop Browser Client</text>
        <line x1="15" y1="36" x2="185" y2="36" stroke="#fca5a5" stroke-width="0.8"/>
        <text x="15" y="56" font-size="11" font-weight="600" fill="#450a0a">• Chrome, Edge, Safari</text>
        <text x="15" y="74" font-size="11" fill="#7f1d1d">• WinRT 3-Pass Layout OCR</text>
        <text x="15" y="92" font-size="11" fill="#7f1d1d">• Keyboard-First Shortcuts</text>
        <text x="15" y="112" font-size="10" font-weight="700" fill="#b91c1c">Auto Hotkey / Drag &amp; Drop</text>
      </g>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 4. MIDDLE BOX: FINWEAVE APPLICATION SERVER (PLUM)        -->
  <!-- ======================================================== -->
  <g transform="translate(325, 185)">
    <rect width="530" height="520" rx="4" fill="#ffffff" stroke="#581c87" stroke-width="1.4" filter="url(#soft-shadow)"/>
    
    <!-- Plum Header Banner -->
    <rect width="530" height="36" rx="4" fill="#581c87"/>
    <rect y="28" width="530" height="8" fill="#581c87"/>
    <text x="265" y="24" font-size="15" font-weight="800" fill="#ffffff" text-anchor="middle">FinWeave Application Server</text>

    <!-- Sub-headers for 3 Sub-columns -->
    <text x="60" y="52" font-size="11" font-weight="700" fill="#64748b" text-anchor="middle">API Layer</text>
    <text x="225" y="52" font-size="11" font-weight="700" fill="#64748b" text-anchor="middle">Application Layer</text>
    <text x="430" y="52" font-size="11" font-weight="700" fill="#64748b" text-anchor="middle">Database Layer</text>

    <!-- Vertical Dashed Dividers -->
    <line x1="125" y1="40" x2="125" y2="505" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="4 3"/>
    <line x1="335" y1="40" x2="335" y2="505" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="4 3"/>

    <!-- SUB-COLUMN 1: API LAYER (TALL PINK BAR) -->
    <g transform="translate(15, 65)">
      <rect width="95" height="425" rx="3" fill="#f3e8ff" stroke="#d8b4fe" stroke-width="1.2"/>
      
      <!-- Vertical text block -->
      <text x="47" y="32" font-size="13" font-weight="800" fill="#581c87" text-anchor="middle">Web</text>
      <text x="47" y="50" font-size="13" font-weight="800" fill="#581c87" text-anchor="middle">Service</text>
      <text x="47" y="68" font-size="13" font-weight="800" fill="#581c87" text-anchor="middle">API</text>
      <line x1="15" y1="80" x2="80" y2="80" stroke="#d8b4fe" stroke-width="1"/>

      <text x="47" y="105" font-size="10" font-weight="700" fill="#4c1d95" text-anchor="middle">Fastify 4</text>
      <text x="47" y="122" font-size="9" fill="#581c87" text-anchor="middle">Node 24 ESM</text>

      <line x1="15" y1="135" x2="80" y2="135" stroke="#d8b4fe" stroke-width="1"/>
      <text x="47" y="158" font-size="10" font-weight="700" fill="#4c1d95" text-anchor="middle">worker-</text>
      <text x="47" y="172" font-size="10" font-weight="700" fill="#4c1d95" text-anchor="middle">gateway.ts</text>
      <text x="47" y="188" font-size="9" fill="#581c87" text-anchor="middle">Cloudflare</text>

      <line x1="15" y1="202" x2="80" y2="202" stroke="#d8b4fe" stroke-width="1"/>
      <text x="47" y="224" font-size="10" font-weight="700" fill="#4c1d95" text-anchor="middle">Auth Guard</text>
      <text x="47" y="239" font-size="9" fill="#581c87" text-anchor="middle">Argon2id</text>
      <text x="47" y="253" font-size="9" fill="#581c87" text-anchor="middle">+ Pepper</text>
      <text x="47" y="267" font-size="9" fill="#581c87" text-anchor="middle">HttpOnly</text>

      <line x1="15" y1="282" x2="80" y2="282" stroke="#d8b4fe" stroke-width="1"/>
      <text x="47" y="304" font-size="10" font-weight="700" fill="#4c1d95" text-anchor="middle">CORS Guard</text>
      <text x="47" y="319" font-size="9" fill="#581c87" text-anchor="middle">Strict Allow</text>
      <text x="47" y="333" font-size="9" fill="#b91c1c" text-anchor="middle">No Wildcard</text>

      <line x1="15" y1="348" x2="80" y2="348" stroke="#d8b4fe" stroke-width="1"/>
      <text x="47" y="370" font-size="10" font-weight="700" fill="#4c1d95" text-anchor="middle">Fail-Closed</text>
      <text x="47" y="386" font-size="9" fill="#581c87" text-anchor="middle">OpenAPI Pin</text>
      <text x="47" y="402" font-size="9" fill="#581c87" text-anchor="middle">Validation</text>
    </g>

    <!-- SUB-COLUMN 2: APPLICATION LAYER (3 LAVENDER CARDS) -->
    <g transform="translate(140, 65)">
      <!-- App Card 1: Double-Entry Ledger Service -->
      <g transform="translate(0, 0)">
        <rect width="180" height="125" rx="3" fill="#fae8ff" stroke="#f0abfc" stroke-width="1.2"/>
        <text x="90" y="24" font-size="12" font-weight="800" fill="#701a75" text-anchor="middle">Double-Entry Ledger</text>
        <line x1="12" y1="34" x2="168" y2="34" stroke="#f0abfc" stroke-width="0.8"/>
        <text x="12" y="54" font-size="11" font-weight="600" fill="#4a044e">• posting.ts Core Engine</text>
        <text x="12" y="72" font-size="11" fill="#701a75">• exact.ts: Cents / Minor Units</text>
        <text x="12" y="90" font-size="11" fill="#701a75">• Invariant: ΣDebit = ΣCredit</text>
        <text x="12" y="110" font-size="10" font-weight="700" fill="#047857">Zero Floating-Point Error</text>
      </g>

      <!-- App Card 2: OCR & Bank Ingestion Service -->
      <g transform="translate(0, 145)">
        <rect width="180" height="125" rx="3" fill="#fae8ff" stroke="#f0abfc" stroke-width="1.2"/>
        <text x="90" y="24" font-size="12" font-weight="800" fill="#701a75" text-anchor="middle">OCR &amp; Ingestion Service</text>
        <line x1="12" y1="34" x2="168" y2="34" stroke="#f0abfc" stroke-width="0.8"/>
        <text x="12" y="54" font-size="11" font-weight="600" fill="#4a044e">• 3-Pass Layout-Aware OCR</text>
        <text x="12" y="72" font-size="11" fill="#701a75">• Y-bucket 30px + X sorting</text>
        <text x="12" y="90" font-size="11" fill="#701a75">• VCB / TPBank / ZaloPay Match</text>
        <text x="12" y="110" font-size="10" font-weight="700" fill="#0369a1">NFD Vietnamese #Tag Rules</text>
      </g>

      <!-- App Card 3: AI Advisor Service -->
      <g transform="translate(0, 290)">
        <rect width="180" height="135" rx="3" fill="#fae8ff" stroke="#f0abfc" stroke-width="1.2"/>
        <text x="90" y="24" font-size="12" font-weight="800" fill="#701a75" text-anchor="middle">AI Financial Advisor</text>
        <line x1="12" y1="34" x2="168" y2="34" stroke="#f0abfc" stroke-width="0.8"/>
        <text x="12" y="54" font-size="11" font-weight="600" fill="#4a044e">• ai-advisor.ts Simulator</text>
        <text x="12" y="72" font-size="11" fill="#701a75">• Monte Carlo Runway Calc</text>
        <text x="12" y="90" font-size="11" fill="#701a75">• tool-gateway.ts Read-Only</text>
        <text x="12" y="108" font-size="11" fill="#701a75">• Draft-Only (draft_plans)</text>
        <text x="12" y="125" font-size="10" font-weight="700" fill="#6d28d9">100% Zero-Hallucination</text>
      </g>
    </g>

    <!-- SUB-COLUMN 3: DATABASE LAYER (2 CYLINDERS IN LAVENDER/PINK) -->
    <g transform="translate(350, 65)">
      <!-- DB Cylinder 1: Core Ledger (Top) -->
      <g transform="translate(10, 5)">
        <!-- Cylinder shape -->
        <path d="M0, 16 C0, 6 140, 6 140, 16 L140, 155 C140, 165 0, 165 0, 155 Z" fill="#fae8ff" stroke="#d8b4fe" stroke-width="1.5"/>
        <ellipse cx="70" cy="16" rx="70" ry="11" fill="#f3e8ff" stroke="#d8b4fe" stroke-width="1.5"/>
        <text x="70" y="44" font-size="12" font-weight="800" fill="#581c87" text-anchor="middle">DB (Core Ledger)</text>
        <text x="70" y="58" font-size="10" font-weight="600" fill="#701a75" text-anchor="middle">PostgreSQL 16</text>
        <line x1="15" y1="66" x2="125" y2="66" stroke="#d8b4fe" stroke-width="0.8"/>
        
        <text x="15" y="84" font-size="10" font-weight="600" fill="#334155">• schema: public</text>
        <text x="15" y="100" font-size="10" fill="#475569">• Accounts &amp; Postings</text>
        <text x="15" y="116" font-size="10" fill="#475569">• 004_ledger_seals.sql</text>
        <text x="15" y="132" font-size="10" font-weight="700" fill="#047857">• SHA-256 Hash Chain</text>
        <text x="15" y="148" font-size="9" font-style="italic" fill="#581c87">Row-Level Security (RLS)</text>
      </g>

      <!-- DB Cylinder 2: Ops & Leases (Bottom) -->
      <g transform="translate(10, 220)">
        <path d="M0, 16 C0, 6 140, 6 140, 16 L140, 175 C140, 185 0, 185 0, 175 Z" fill="#fae8ff" stroke="#d8b4fe" stroke-width="1.5"/>
        <ellipse cx="70" cy="16" rx="70" ry="11" fill="#f3e8ff" stroke="#d8b4fe" stroke-width="1.5"/>
        <text x="70" y="44" font-size="12" font-weight="800" fill="#581c87" text-anchor="middle">DB (Ops &amp; Leases)</text>
        <text x="70" y="58" font-size="10" font-weight="600" fill="#701a75" text-anchor="middle">Control &amp; State</text>
        <line x1="15" y1="66" x2="125" y2="66" stroke="#d8b4fe" stroke-width="0.8"/>

        <text x="15" y="84" font-size="10" font-weight="600" fill="#334155">• schema: fw_control</text>
        <text x="15" y="100" font-size="10" fill="#475569">• Worker Leases &amp; Locks</text>
        <text x="15" y="116" font-size="10" fill="#475569">• Heartbeat Dispatch</text>
        <text x="15" y="132" font-size="10" fill="#475569">• Idempotency Keys (24h)</text>
        <text x="15" y="148" font-size="10" font-weight="600" fill="#334155">• schema: fw_ops</text>
        <text x="15" y="164" font-size="9" font-style="italic" fill="#581c87">Audit Trail &amp; Locks</text>
      </g>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 5. RIGHT BOX: ASYNC WORKER SERVER (ORANGE HEADER)        -->
  <!-- ======================================================== -->
  <g transform="translate(885, 185)">
    <rect width="265" height="335" rx="4" fill="#ffffff" stroke="#c2410c" stroke-width="1.4" filter="url(#soft-shadow)"/>
    
    <!-- Orange Header Banner -->
    <rect width="265" height="36" rx="4" fill="#c2410c"/>
    <rect y="28" width="265" height="8" fill="#c2410c"/>
    <text x="132" y="24" font-size="15" font-weight="800" fill="#ffffff" text-anchor="middle">Async Worker Server</text>

    <!-- Subtitle -->
    <text x="132" y="52" font-size="10" font-weight="600" fill="#94a3b8" text-anchor="middle">Background Processing &amp; Solvers</text>

    <!-- Worker Cards inside -->
    <g transform="translate(15, 65)">
      <!-- Card 1: Action-Based Ingestion & Market -->
      <g transform="translate(0, 0)">
        <rect width="235" height="115" rx="3" fill="#fef3c7" stroke="#fde68a" stroke-width="1.2"/>
        <text x="117" y="24" font-size="12" font-weight="800" fill="#92400e" text-anchor="middle">Ingestion &amp; Market Workers</text>
        <line x1="15" y1="34" x2="220" y2="34" stroke="#fde68a" stroke-width="0.8"/>
        
        <text x="15" y="54" font-size="11" font-weight="600" fill="#78350f">• 1. Ingestion Worker:</text>
        <text x="25" y="70" font-size="10" fill="#92400e">Quét CSV, OCR ảnh hàng đợi</text>
        <text x="15" y="88" font-size="11" font-weight="600" fill="#78350f">• 2. Market Worker:</text>
        <text x="25" y="104" font-size="10" fill="#92400e">Polling Vàng SJC &amp; VN30 (15s)</text>
      </g>

      <!-- Card 2: Analytical & Solvers -->
      <g transform="translate(0, 130)">
        <rect width="235" height="125" rx="3" fill="#fef3c7" stroke="#fde68a" stroke-width="1.2"/>
        <text x="117" y="24" font-size="12" font-weight="800" fill="#92400e" text-anchor="middle">Forecast &amp; Agent Solvers</text>
        <line x1="15" y1="34" x2="220" y2="34" stroke="#fde68a" stroke-width="0.8"/>

        <text x="15" y="54" font-size="11" font-weight="600" fill="#78350f">• 3. Forecast Worker:</text>
        <text x="25" y="70" font-size="10" fill="#92400e">Monte Carlo Runway &amp; Dự báo</text>
        <text x="15" y="88" font-size="11" font-weight="600" fill="#78350f">• 4. Agent Worker &amp; 5. Reaper:</text>
        <text x="25" y="104" font-size="10" fill="#92400e">Agent kế hoạch, dọn token/drafts</text>
        <text x="15" y="120" font-size="9" font-style="italic" fill="#047857">Lease &amp; Heartbeat via fw_control</text>
      </g>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 6. BOTTOM RIGHT: 3RD PARTY SERVICES & METADATA (YELLOW)  -->
  <!-- ======================================================== -->
  <g transform="translate(885, 540)">
    <rect width="265" height="165" rx="4" fill="#fef9c3" stroke="#fde047" stroke-width="1.4" filter="url(#soft-shadow)"/>
    <text x="132" y="24" font-size="12" font-weight="800" fill="#854d0e" text-anchor="middle">3rd Party Services &amp; Cloud ($0)</text>
    <line x1="15" y1="34" x2="250" y2="34" stroke="#fde047" stroke-width="0.8"/>

    <g transform="translate(15, 42)">
      <text x="0" y="16" font-size="11" font-weight="700" fill="#581c87">🤖 Google Gemini 2.5 Flash Free</text>
      <text x="14" y="30" font-size="9" fill="#713f12">Tư vấn tài chính ngôn ngữ, ToolGateway</text>

      <text x="0" y="48" font-size="11" font-weight="700" fill="#047857">✉️ Resend API / Mail Sink</text>
      <text x="14" y="62" font-size="9" fill="#713f12">Giao vận mã OTP đăng nhập không mật khẩu</text>

      <text x="0" y="80" font-size="11" font-weight="700" fill="#0369a1">☁️ Backblaze B2 &amp; Cloudflare D1</text>
      <text x="14" y="94" font-size="9" fill="#713f12">Backup AES-256 ($0 egress) + Cache 5GB</text>

      <text x="0" y="112" font-size="11" font-weight="700" fill="#b91c1c">🐙 GitHub Actions CI/CD</text>
      <text x="14" y="124" font-size="9" fill="#713f12">Chốt chặn verify-pins &amp; 140+ Vitest tests</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 7. CONNECTING ARROWS & INTERFACE DATA FLOWS               -->
  <!-- ======================================================== -->

  <!-- Flow 1: Clients <==> API Layer (3 Broad Light Blue Arrows) -->
  <g fill="#bfdbfe" stroke="#3b82f6" stroke-width="1.2">
    <!-- Arrow 1: User Web -> API -->
    <path d="M 285,310 L 330,310 L 330,305 L 340,315 L 330,325 L 330,320 L 285,320 Z"/>
    
    <!-- Arrow 2: Android -> API -->
    <path d="M 285,455 L 330,455 L 330,450 L 340,460 L 330,470 L 330,465 L 285,465 Z"/>

    <!-- Arrow 3: Desktop -> API -->
    <path d="M 285,600 L 330,600 L 330,595 L 340,605 L 330,615 L 330,610 L 285,610 Z"/>
  </g>

  <!-- Flow 2: API Layer <==> Application Layer -->
  <g stroke="#581c87" stroke-width="1.6">
    <line x1="440" y1="310" x2="460" y2="310"/>
    <polygon points="460,310 454,307 454,313" fill="#581c87"/>

    <line x1="440" y1="445" x2="460" y2="445"/>
    <polygon points="460,445 454,442 454,448" fill="#581c87"/>

    <line x1="440" y1="585" x2="460" y2="585"/>
    <polygon points="460,585 454,582 454,588" fill="#581c87"/>
  </g>

  <!-- Flow 3: Application Layer <==> Database Layer -->
  <g stroke="#c2410c" stroke-width="1.5">
    <line x1="645" y1="320" x2="685" y2="320"/>
    <polygon points="685,320 679,317 679,323" fill="#c2410c"/>

    <line x1="685" y1="340" x2="645" y2="340"/>
    <polygon points="645,340 651,337 651,343" fill="#c2410c"/>

    <line x1="645" y1="535" x2="685" y2="535"/>
    <polygon points="685,535 679,532 679,538" fill="#c2410c"/>

    <line x1="685" y1="555" x2="645" y2="555"/>
    <polygon points="645,555 651,552 651,558" fill="#c2410c"/>
  </g>

  <!-- Flow 4: Database Layer <==> Async Workers -->
  <g stroke="#581c87" stroke-width="1.6">
    <path d="M 805,330 L 880,330" marker-end="url(#arr-purple)"/>
    <path d="M 880,430 L 805,430" marker-end="url(#arr-purple)"/>
  </g>

  <!-- Flow 5: Async Workers <==> 3rd Party Metadata -->
  <g stroke="#c2410c" stroke-width="1.5">
    <path d="M 970,522 L 970,538" marker-end="url(#arr-orange)"/>
    <path d="M 1050,538 L 1050,522" marker-end="url(#arr-orange)"/>
  </g>

  <!-- Flow 6: Observability down to Core & Workers -->
  <g stroke="#0c4a60" stroke-width="1.5" stroke-dasharray="4 3">
    <!-- From Grafana to API Layer -->
    <path d="M 442,160 L 442,183" marker-end="url(#arr-teal)"/>
    <!-- From Contracts to App Layer -->
    <path d="M 584,160 L 584,183" marker-end="url(#arr-teal)"/>
    <!-- From SRE Health to Workers -->
    <path d="M 785,130 L 980,130 L 980,183" fill="none" marker-end="url(#arr-teal)"/>
  </g>

</svg>
`;
}

async function renderCalibraintStyle() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildCalibraintStyleDiagram();
  const svgPath1 = path.join(outDir1, '02-web-application-architecture.svg');
  const pngPath1 = path.join(outDir1, '02-web-application-architecture.png');
  const svgPath2 = path.join(outDir2, '02-web-application-architecture.svg');
  const pngPath2 = path.join(outDir2, '02-web-application-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1200, height: 750 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Calibraint-style Web Application Architecture generated successfully: ${pngPath1}`);
}

renderCalibraintStyle().catch(err => {
  console.error(err);
  process.exit(1);
});
