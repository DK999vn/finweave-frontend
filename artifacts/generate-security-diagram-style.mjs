import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildSecurityDiagramSVG() {
  const width = 1600;
  const height = 960;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arr-dark" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#1e293b"/>
    </marker>
    <marker id="arr-blue" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#0284c7"/>
    </marker>

    <!-- Drop Shadows -->
    <filter id="soft-shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="1" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.12"/>
    </filter>
  </defs>

  <!-- Clean Canvas Background -->
  <rect width="${width}" height="${height}" fill="#ffffff"/>

  <!-- ======================================================== -->
  <!-- CONCENTRIC DEFENSE-IN-DEPTH ONION LAYERS                -->
  <!-- Matching exact geometry of media_1794751153992_2439a321  -->
  <!-- ======================================================== -->

  <!-- LAYER 1: ACCOUNT & PERIMETER SECURITY (Outermost Oval, Light Purple) -->
  <!-- top: 15, bottom: 945, cy: 480, ry: 465, cx: 660, rx: 650 -->
  <ellipse cx="660" cy="480" rx="650" ry="465" fill="#f3e8ff" stroke="#c084fc" stroke-width="1.8"/>

  <!-- LAYER 2: NETWORK & RUNTIME SECURITY (Light Blue Oval) -->
  <!-- top: 58, bottom: 920, cy: 489, ry: 431, cx: 660, rx: 620 -->
  <ellipse cx="660" cy="489" rx="620" ry="431" fill="#f0f9ff" stroke="#7dd3fc" stroke-width="1.8"/>

  <!-- LAYER 3: IDENTITY & ACCESS SECURITY (Light Warm Yellow Oval) -->
  <!-- top: 305, bottom: 885, cy: 595, ry: 290, cx: 660, rx: 510 -->
  <ellipse cx="660" cy="595" rx="510" ry="290" fill="#fefce8" stroke="#fde047" stroke-width="1.8"/>

  <!-- LAYER 4: DATA & CRYPTOGRAPHIC SECURITY (Light Orange / Peach Oval) -->
  <!-- top: 460, bottom: 845, cy: 652, ry: 192, cx: 660, rx: 410 -->
  <ellipse cx="660" cy="652" rx="410" ry="192" fill="#fff7ed" stroke="#fdba74" stroke-width="1.8"/>

  <!-- LAYER 5: OBSERVABILITY & INCIDENT RESPONSE (Innermost Light Pink Oval) -->
  <!-- top: 620, bottom: 800, cy: 710, ry: 90, cx: 660, rx: 300 -->
  <ellipse cx="660" cy="710" rx="300" ry="90" fill="#ffe4e6" stroke="#fda4af" stroke-width="1.8"/>


  <!-- ======================================================== -->
  <!-- LAYER HEADER TITLES (Top centered of each arc)           -->
  <!-- ======================================================== -->
  <!-- Layer 1 Title -->
  <text x="660" y="42" font-size="16" font-weight="800" fill="#4c1d95" text-anchor="middle" letter-spacing="0.5">Layer 1: Account &amp; Perimeter Security</text>

  <!-- Layer 2 Title -->
  <text x="660" y="84" font-size="16" font-weight="800" fill="#0369a1" text-anchor="middle" letter-spacing="0.5">Layer 2: Network &amp; Runtime Security</text>

  <!-- Layer 3 Title -->
  <text x="660" y="332" font-size="15" font-weight="800" fill="#854d0e" text-anchor="middle" letter-spacing="0.5">Layer 3: Identity &amp; Access Security</text>

  <!-- Layer 4 Title -->
  <text x="660" y="488" font-size="15" font-weight="800" fill="#9a3412" text-anchor="middle" letter-spacing="0.5">Layer 4: Data &amp; Cryptographic Security</text>

  <!-- Layer 5 Title -->
  <text x="660" y="646" font-size="15" font-weight="800" fill="#9f1239" text-anchor="middle" letter-spacing="0.5">Layer 5: Monitoring, Audit &amp; Response</text>


  <!-- ======================================================== -->
  <!-- RIGHT MARGIN ITEMS (Column outside Layer 1/2 right edge)  -->
  <!-- Matching AWS Organizations, Root MFA, CloudTrail, Billing -->
  <!-- ======================================================== -->
  <!-- 1. Cloudflare Zero Trust (x: 1450, y: 70) -->
  <g transform="translate(1440, 50)" id="right-cloudflare">
    <rect x="15" y="0" width="46" height="46" rx="6" fill="#be185d" filter="url(#soft-shadow)"/>
    <!-- Network Hierarchy Icon -->
    <circle cx="38" cy="14" r="3.5" fill="#ffffff"/>
    <line x1="38" y1="17.5" x2="38" y2="25" stroke="#ffffff" stroke-width="1.8"/>
    <line x1="26" y1="25" x2="50" y2="25" stroke="#ffffff" stroke-width="1.8"/>
    <line x1="26" y1="25" x2="26" y2="33" stroke="#ffffff" stroke-width="1.8"/>
    <line x1="50" y1="25" x2="50" y2="33" stroke="#ffffff" stroke-width="1.8"/>
    <circle cx="26" cy="33" r="3" fill="#ffffff"/>
    <circle cx="50" cy="33" r="3" fill="#ffffff"/>

    <text x="38" y="62" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">Cloudflare Edge</text>
    <text x="38" y="76" font-size="10.5" fill="#64748b" text-anchor="middle">Zero Trust &amp; WAF</text>
  </g>

  <!-- 2. Master Secret Pepper (Key Icon) (x: 1450, y: 240) -->
  <g transform="translate(1440, 235)" id="right-pepper">
    <circle cx="38" cy="18" r="13" fill="none" stroke="#334155" stroke-width="2.5"/>
    <circle cx="38" cy="18" r="5" fill="#334155"/>
    <path d="M 38,31 L 38,58 M 38,42 L 47,42 M 38,50 L 45,50" fill="none" stroke="#334155" stroke-width="2.5" stroke-linecap="round"/>

    <text x="38" y="74" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">Argon2id Pepper</text>
    <text x="38" y="88" font-size="10.5" fill="#64748b" text-anchor="middle">256-bit Secret Key</text>
  </g>

  <!-- 3. DevSecOps Checksum Gate (Pink Cloud Icon) (x: 1450, y: 430) -->
  <g transform="translate(1440, 425)" id="right-verify-pins">
    <rect x="15" y="0" width="46" height="46" rx="6" fill="#be185d" filter="url(#soft-shadow)"/>
    <path d="M 24,18 L 32,23 L 24,28 M 34,28 L 44,28" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>

    <text x="38" y="62" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">verify-pins.ts</text>
    <text x="38" y="76" font-size="10.5" fill="#64748b" text-anchor="middle">SHA-512 Package Lock</text>
  </g>

  <!-- 4. $0 Production Cost Alarms (Green/Slate Bar Charts) (x: 1450, y: 630) -->
  <g transform="translate(1440, 625)" id="right-billing">
    <rect x="22" y="18" width="8" height="24" rx="1.5" fill="#059669"/>
    <rect x="34" y="8" width="8" height="34" rx="1.5" fill="#059669"/>
    <rect x="46" y="24" width="8" height="18" rx="1.5" fill="#059669"/>
    <circle cx="54" cy="8" r="4" fill="#dc2626"/>

    <text x="38" y="60" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">$0 Cost Guard</text>
    <text x="38" y="74" font-size="10.5" fill="#64748b" text-anchor="middle">Free Quota Alarms</text>
  </g>


  <!-- ======================================================== -->
  <!-- LAYER 2 CONTENT: INGRESS & NETWORK PERIMETER (VPC STYLE) -->
  <!-- Matching exact VPC / Subnets layout of reference         -->
  <!-- ======================================================== -->

  <!-- Left Ingress: Internet Cloud (x: 50, y: 175) -->
  <g transform="translate(50, 165)" id="l2-internet">
    <path d="M 16,36 C 6,36 0,30 0,22 C 0,14 7,9 14,9 C 16,4 23,0 32,0 C 42,0 50,6 52,14 C 58,14 64,18 64,25 C 64,31 58,36 50,36 Z" 
          fill="#ffffff" stroke="#334155" stroke-width="2" filter="url(#soft-shadow)"/>
    <path d="M 26,18 L 26,30 M 22,23 L 26,18 L 30,23" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 38,30 L 38,18 M 34,25 L 38,30 L 42,25" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="32" y="52" font-size="12.5" font-weight="700" fill="#1e293b" text-anchor="middle">Internet</text>
  </g>

  <!-- Cloudflare Tunnel Ingress Node (Orange Bastion Host style) (x: 175, y: 165) -->
  <g transform="translate(170, 160)" id="l2-tunnel-ingress">
    <rect width="52" height="52" rx="6" fill="#f97316" filter="url(#soft-shadow)"/>
    <rect x="10" y="10" width="32" height="32" rx="3" fill="#ffffff"/>
    <path d="M 18,22 L 26,16 L 34,22 L 34,32 C 34,36 26,39 26,39 C 26,39 18,36 18,32 Z" fill="#f97316"/>
    <text x="26" y="68" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Cloudflare Tunnel</text>
    <text x="26" y="82" font-size="10" fill="#64748b" text-anchor="middle">(Zero Public IP)</text>
  </g>

  <!-- Session Guard / OTP Mail Sink (Pink Session Manager style) (x: 170, y: 285) -->
  <g transform="translate(170, 280)" id="l2-session-sink">
    <rect width="52" height="52" rx="6" fill="#be185d" filter="url(#soft-shadow)"/>
    <circle cx="26" cy="22" r="7" fill="#ffffff"/>
    <path d="M 23,26 L 29,26 L 31,36 L 21,36 Z" fill="#ffffff"/>
    <text x="26" y="68" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">OTP Mail Sink</text>
    <text x="26" y="82" font-size="10" fill="#64748b" text-anchor="middle">(Single-Use Session)</text>
  </g>

  <!-- Flow Arrows: Internet -> Cloudflare Tunnel -> Gateway -->
  <line x1="114" y1="186" x2="170" y2="186" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arr-dark)"/>
  <line x1="222" y1="186" x2="275" y2="186" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arr-dark)"/>
  <path d="M 196, 212 L 196, 280" stroke="#1e293b" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#arr-dark)"/>

  <!-- ======================================================== -->
  <!-- LARGE VPC CONTAINER: FinWeave Isolated Network          -->
  <!-- ======================================================== -->
  <g transform="translate(275, 98)" id="l2-vpc-container">
    <!-- VPC Outline (Green dashed border, light white/green fill) -->
    <rect width="890" height="195" rx="6" fill="#f8fafc" stroke="#16a34a" stroke-width="1.8"/>
    <!-- VPC Header Pill -->
    <g transform="translate(10, 7)">
      <rect width="56" height="18" rx="3" fill="#16a34a"/>
      <text x="28" y="13" font-size="10.5" font-weight="800" fill="#ffffff" text-anchor="middle">VPC</text>
      <text x="66" y="14" font-size="11.5" font-weight="700" fill="#15803d">FinWeave Isolated Bridge (172.20.0.0/16)</text>
    </g>

    <!-- Subnet 1: Public Subnets (Fastify Reverse Proxy & WAF) -->
    <g transform="translate(15, 30)" id="subnet-public">
      <rect width="250" height="150" rx="5" fill="#f0fdf4" stroke="#86efac" stroke-width="1.4"/>
      <rect width="250" height="26" rx="5" fill="#bbf7d0"/>
      <rect y="20" width="250" height="6" fill="#bbf7d0"/>
      <g transform="translate(10, 5)">
        <rect x="0" y="5" width="12" height="9" rx="1" fill="#16a34a"/>
        <path d="M 3,5 L 3,3 C 3,1.3 9,1.3 9,3 L 9,5" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      </g>
      <text x="28" y="17" font-size="11.5" font-weight="700" fill="#166534">Public Ingress Subnet</text>

      <!-- Inside: Application Load Balancer / Fastify Gateway -->
      <g transform="translate(75, 38)">
        <rect width="100" height="68" rx="6" fill="#ffffff" stroke="#93c5fd" stroke-width="1.5" filter="url(#soft-shadow)"/>
        <circle cx="50" cy="20" r="4.5" fill="#2563eb"/>
        <circle cx="32" cy="44" r="3.5" fill="#2563eb"/>
        <circle cx="50" cy="44" r="3.5" fill="#2563eb"/>
        <circle cx="68" cy="44" r="3.5" fill="#2563eb"/>
        <line x1="50" y1="24.5" x2="32" y2="40.5" stroke="#2563eb" stroke-width="1.4"/>
        <line x1="50" y1="24.5" x2="50" y2="40.5" stroke="#2563eb" stroke-width="1.4"/>
        <line x1="50" y1="24.5" x2="68" y2="40.5" stroke="#2563eb" stroke-width="1.4"/>

        <text x="50" y="88" font-size="11.5" font-weight="800" fill="#1e293b" text-anchor="middle">Fastify Gateway</text>
        <text x="50" y="101" font-size="9.5" fill="#64748b" text-anchor="middle">Strict CORS &amp; Rate Limit</text>
      </g>
    </g>

    <!-- Subnet 2: Private Subnets (App Service & Async Workers) -->
    <g transform="translate(280, 30)" id="subnet-private">
      <rect width="280" height="150" rx="5" fill="#f0f9ff" stroke="#bae6fd" stroke-width="1.4"/>
      <rect width="280" height="26" rx="5" fill="#bae6fd"/>
      <rect y="20" width="280" height="6" fill="#bae6fd"/>
      <g transform="translate(10, 5)">
        <rect x="0" y="5" width="12" height="9" rx="1" fill="#0284c7"/>
        <path d="M 3,5 L 3,3 C 3,1.3 9,1.3 9,3 L 9,5" fill="none" stroke="#0284c7" stroke-width="1.5"/>
      </g>
      <text x="28" y="17" font-size="11.5" font-weight="700" fill="#0369a1">Private Application Subnet</text>

      <!-- Red dashed Security Groups Box -->
      <g transform="translate(12, 32)">
        <rect width="256" height="106" rx="4" fill="#ffffff" stroke="#f87171" stroke-width="1.2" stroke-dasharray="4 3"/>
        <text x="128" y="14" font-size="10" font-weight="700" fill="#dc2626" text-anchor="middle">Security Sandbox (cap_drop: ALL)</text>

        <!-- Node 24 ESM App Server -->
        <g transform="translate(25, 20)">
          <rect width="46" height="46" rx="5" fill="#ea580c" filter="url(#soft-shadow)"/>
          <rect x="11" y="11" width="24" height="24" fill="#ffffff" rx="2"/>
          <rect x="15" y="15" width="16" height="16" fill="#ea580c"/>
          <text x="23" y="60" font-size="10.5" font-weight="800" fill="#1e293b" text-anchor="middle">Node 24 ESM</text>
          <text x="23" y="72" font-size="9" fill="#64748b" text-anchor="middle">UID 1000 Non-Root</text>
        </g>

        <!-- Async Workers Pool -->
        <g transform="translate(145, 20)">
          <rect width="46" height="46" rx="5" fill="#0284c7" filter="url(#soft-shadow)"/>
          <rect x="12" y="16" width="22" height="18" rx="2" fill="#ffffff"/>
          <path d="M 17,16 L 17,10 C 17,7 29,7 29,10 L 29,16" fill="none" stroke="#ffffff" stroke-width="2.2"/>
          <circle cx="23" cy="25" r="2.5" fill="#0284c7"/>
          <text x="23" y="60" font-size="10.5" font-weight="800" fill="#1e293b" text-anchor="middle">5 Workers Pool</text>
          <text x="23" y="72" font-size="9" fill="#64748b" text-anchor="middle">PG Advisory Lock</text>
        </g>
      </g>
    </g>

    <!-- Subnet 3: Isolated Subnets (PostgreSQL Database & D1 Cache) -->
    <g transform="translate(575, 30)" id="subnet-isolated">
      <rect width="295" height="150" rx="5" fill="#f0f9ff" stroke="#bae6fd" stroke-width="1.4"/>
      <rect width="295" height="26" rx="5" fill="#bae6fd"/>
      <rect y="20" width="295" height="6" fill="#bae6fd"/>
      <g transform="translate(10, 5)">
        <rect x="0" y="5" width="12" height="9" rx="1" fill="#0284c7"/>
        <path d="M 3,5 L 3,3 C 3,1.3 9,1.3 9,3 L 9,5" fill="none" stroke="#0284c7" stroke-width="1.5"/>
      </g>
      <text x="28" y="17" font-size="11.5" font-weight="700" fill="#0369a1">Isolated Database Subnet</text>

      <!-- Red dashed Security Groups Box -->
      <g transform="translate(12, 32)">
        <rect width="271" height="106" rx="4" fill="#ffffff" stroke="#f87171" stroke-width="1.2" stroke-dasharray="4 3"/>
        <text x="135" y="14" font-size="10" font-weight="700" fill="#dc2626" text-anchor="middle">Zero Inbound Internet Route</text>

        <!-- PostgreSQL 16 Primary -->
        <g transform="translate(30, 20)">
          <rect width="46" height="46" rx="5" fill="#2563eb" filter="url(#soft-shadow)"/>
          <ellipse cx="23" cy="16" rx="13" ry="5.5" fill="#ffffff"/>
          <path d="M 10,16 L 10,31 C 10,36 36,36 36,31 L 36,16" fill="none" stroke="#ffffff" stroke-width="1.8"/>
          <path d="M 10,23 C 10,28 36,28 36,23" fill="none" stroke="#ffffff" stroke-width="1.4"/>
          <text x="23" y="60" font-size="10.5" font-weight="800" fill="#1e293b" text-anchor="middle">PostgreSQL 16</text>
          <text x="23" y="72" font-size="9" fill="#64748b" text-anchor="middle">Multi-Schema &amp; RLS</text>
        </g>

        <!-- Cloudflare D1 Cache -->
        <g transform="translate(155, 20)">
          <rect width="46" height="46" rx="5" fill="#0284c7" filter="url(#soft-shadow)"/>
          <rect x="12" y="16" width="22" height="18" rx="2" fill="#ffffff"/>
          <path d="M 17,16 L 17,10 C 17,7 29,7 29,10 L 29,16" fill="none" stroke="#ffffff" stroke-width="2.2"/>
          <circle cx="23" cy="25" r="2.5" fill="#0284c7"/>
          <text x="23" y="60" font-size="10.5" font-weight="800" fill="#1e293b" text-anchor="middle">Cloudflare D1</text>
          <text x="23" y="72" font-size="9" fill="#64748b" text-anchor="middle">Internal Cache Only</text>
        </g>
      </g>
    </g>

    <!-- Connectors inside VPC between Subnets -->
    <line x1="265" y1="105" x2="280" y2="105" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arr-dark)"/>
    <line x1="560" y1="105" x2="575" y2="105" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arr-dark)"/>
  </g>


  <!-- ======================================================== -->
  <!-- LAYER 3 CONTENT: IDENTITY & ACCESS SECURITY              -->
  <!-- ======================================================== -->
  <g id="layer3-identity-content">
    <!-- Item 1: Passwordless OTP (x: 290, y: 365) -->
    <g transform="translate(265, 360)">
      <circle cx="28" cy="18" r="10" fill="none" stroke="#334155" stroke-width="2"/>
      <path d="M 12,38 C 12,28 19,25 28,25 C 37,25 44,28 44,38" fill="none" stroke="#334155" stroke-width="2"/>
      <circle cx="48" cy="14" r="7" fill="none" stroke="#334155" stroke-width="1.8"/>
      <path d="M 44,28 C 48,25 56,26 56,34" fill="none" stroke="#334155" stroke-width="1.8"/>

      <text x="34" y="55" font-size="12.5" font-weight="700" fill="#1e293b" text-anchor="middle">Passwordless OTP</text>
      <text x="34" y="69" font-size="10.5" fill="#64748b" text-anchor="middle">Single-Use (15m TTL)</text>
    </g>

    <!-- Item 2: HttpOnly Session Cookie (x: 520, y: 365) -->
    <g transform="translate(495, 360)">
      <path d="M 10,24 C 10,14 18,8 30,8 C 42,8 50,14 50,24 L 56,26 L 4,26 Z" fill="none" stroke="#334155" stroke-width="2"/>
      <rect x="8" y="26" width="44" height="4" rx="1.5" fill="#334155"/>
      <circle cx="30" cy="17" r="3" fill="#334155"/>

      <text x="30" y="55" font-size="12.5" font-weight="700" fill="#1e293b" text-anchor="middle">HttpOnly Cookie</text>
      <text x="30" y="69" font-size="10.5" fill="#64748b" text-anchor="middle">XSS-Proof Token Storage</text>
    </g>

    <!-- Item 3: Zero Hardcoded Secrets (x: 750, y: 365) -->
    <g transform="translate(730, 360)">
      <circle cx="20" cy="18" r="10" fill="none" stroke="#334155" stroke-width="2"/>
      <path d="M 28,24 L 46,24 M 40,24 L 40,30 M 46,24 L 46,30" fill="none" stroke="#334155" stroke-width="2"/>
      <circle cx="38" cy="12" r="7" fill="#16a34a"/>
      <path d="M 34,12 L 37,15 L 43,9" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>

      <text x="30" y="55" font-size="12.5" font-weight="700" fill="#1e293b" text-anchor="middle">Zero Hardcoded Secrets</text>
      <text x="30" y="69" font-size="10.5" fill="#64748b" text-anchor="middle">Fail-Closed config.ts</text>
    </g>

    <!-- Item 4: PG Advisory Leases (x: 980, y: 365) -->
    <g transform="translate(965, 360)">
      <rect x="14" y="16" width="28" height="22" rx="3" fill="none" stroke="#334155" stroke-width="2"/>
      <path d="M 20,16 L 20,10 C 20,5 36,5 36,10 L 36,16" fill="none" stroke="#334155" stroke-width="2"/>
      <circle cx="28" cy="27" r="3" fill="#334155"/>

      <text x="28" y="55" font-size="12.5" font-weight="700" fill="#1e293b" text-anchor="middle">PG Advisory Leases</text>
      <text x="28" y="69" font-size="10.5" fill="#64748b" text-anchor="middle">Worker Concurrency Guard</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- LAYER 4 CONTENT: DATA & CRYPTOGRAPHIC SECURITY           -->
  <!-- ======================================================== -->
  <g id="layer4-data-content">
    <!-- Item 1: Backblaze B2 (AES-256 Encrypted) (x: 360, y: 520) -->
    <g transform="translate(350, 515)">
      <ellipse cx="28" cy="14" rx="24" ry="8" fill="none" stroke="#16a34a" stroke-width="2.2"/>
      <path d="M 4,14 L 10,44 C 10,50 46,50 46,44 L 52,14" fill="none" stroke="#16a34a" stroke-width="2.2"/>
      <path d="M 2,14 C 2,0 54,0 54,14" fill="none" stroke="#16a34a" stroke-width="1.8"/>

      <g transform="translate(62, 10)">
        <text x="0" y="12" font-size="11" font-weight="700" fill="#166534">🔒 AES-256-GCM</text>
        <text x="0" y="26" font-size="11" font-weight="700" fill="#166534">🔒 SHA-256 Sealed</text>
        <text x="0" y="40" font-size="11" font-weight="700" fill="#166534">🔒 $0 Egress Alliance</text>
      </g>
      <text x="28" y="68" font-size="12.5" font-weight="800" fill="#1e293b" text-anchor="middle">Backblaze B2</text>
    </g>

    <!-- Double-ended arrow between B2 and PostgreSQL -->
    <line x1="565" y1="545" x2="625" y2="545" stroke="#1e293b" stroke-width="1.6" marker-start="url(#arr-dark)" marker-end="url(#arr-dark)"/>

    <!-- Item 2: PostgreSQL 16 RLS (x: 640, y: 515) -->
    <g transform="translate(635, 515)">
      <rect width="52" height="52" rx="6" fill="#2563eb" filter="url(#soft-shadow)"/>
      <ellipse cx="26" cy="18" rx="15" ry="6" fill="#ffffff"/>
      <path d="M 11,18 L 11,36 C 11,41 41,41 41,36 L 41,18" fill="none" stroke="#ffffff" stroke-width="2.2"/>
      <path d="M 11,27 C 11,32 41,32 41,27" fill="none" stroke="#ffffff" stroke-width="1.8"/>

      <g transform="translate(62, 16)">
        <rect x="0" y="6" width="14" height="12" rx="2" fill="none" stroke="#334155" stroke-width="1.8"/>
        <path d="M 3,6 L 3,3 C 3,0 11,0 11,3 L 11,6" fill="none" stroke="#334155" stroke-width="1.8"/>
        <text x="20" y="17" font-size="11.5" font-weight="700" fill="#1e293b">Row-Level Security (RLS)</text>
      </g>

      <text x="26" y="68" font-size="12.5" font-weight="800" fill="#1e293b" text-anchor="middle">PostgreSQL 16</text>
    </g>

    <!-- Item 3: 004_ledger_seals SHA-256 (Red Shield) (x: 880, y: 515) -->
    <g transform="translate(870, 515)">
      <rect width="52" height="52" rx="6" fill="#be185d" filter="url(#soft-shadow)"/>
      <path d="M 14,14 L 26,8 L 38,14 L 38,28 C 38,36 26,42 26,42 C 26,42 14,36 14,28 Z" fill="none" stroke="#ffffff" stroke-width="2"/>
      <rect x="21" y="24" width="10" height="9" rx="1.5" fill="#ffffff"/>
      <path d="M 23,24 L 23,20 C 23,18 29,18 29,20 L 29,24" fill="none" stroke="#ffffff" stroke-width="1.5"/>

      <text x="26" y="68" font-size="12.5" font-weight="800" fill="#1e293b" text-anchor="middle">004_ledger_seals</text>
      <text x="26" y="82" font-size="10.5" fill="#64748b" text-anchor="middle">SHA-256 Tamper Chain</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- LAYER 5 CONTENT: MONITORING, AUDIT & RESPONSE            -->
  <!-- ======================================================== -->
  <g id="layer5-response-content">
    <!-- Item 1: Grafana Cloud OTLP (Red Shield Icon) (x: 470, y: 675) -->
    <g transform="translate(460, 670)">
      <rect width="52" height="52" rx="6" fill="#dc2626" filter="url(#soft-shadow)"/>
      <path d="M 14,12 L 26,6 L 38,12 L 38,26 C 38,34 26,42 26,42 C 26,42 14,34 14,26 Z" fill="none" stroke="#ffffff" stroke-width="2.2"/>
      <path d="M 20,24 L 24,28 L 32,18" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>

      <text x="26" y="68" font-size="12.5" font-weight="800" fill="#1e293b" text-anchor="middle">Grafana Cloud</text>
      <text x="26" y="82" font-size="10.5" fill="#64748b" text-anchor="middle">OTLP Telemetry &amp; Logs</text>
    </g>

    <!-- Item 2: Prometheus Metrics Alarms (x: 650, y: 675) -->
    <g transform="translate(650, 670)">
      <rect x="8" y="24" width="8" height="24" rx="1.5" fill="#dc2626"/>
      <rect x="20" y="14" width="8" height="34" rx="1.5" fill="#dc2626"/>
      <rect x="32" y="20" width="8" height="28" rx="1.5" fill="#dc2626"/>
      <circle cx="44" cy="12" r="5" fill="#dc2626"/>
      <line x1="44" y1="17" x2="44" y2="48" stroke="#dc2626" stroke-width="1.8"/>

      <text x="28" y="73" font-size="12.5" font-weight="800" fill="#1e293b" text-anchor="middle">Prometheus Alarms</text>
      <text x="28" y="87" font-size="10.5" fill="#64748b" text-anchor="middle">Lease Latency &amp; Heartbeat</text>
    </g>

    <!-- Item 3: restore-verify.sh Drills (x: 830, y: 675) -->
    <g transform="translate(830, 670)">
      <rect width="52" height="52" rx="6" fill="#be185d" filter="url(#soft-shadow)"/>
      <circle cx="26" cy="26" r="14" fill="none" stroke="#ffffff" stroke-width="2"/>
      <circle cx="26" cy="26" r="6" fill="#ffffff"/>
      <path d="M 26,6 L 26,12 M 26,40 L 26,46 M 6,26 L 12,26 M 40,26 L 46,26" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>

      <text x="26" y="68" font-size="12.5" font-weight="800" fill="#1e293b" text-anchor="middle">restore-verify.sh</text>
      <text x="26" y="82" font-size="10.5" fill="#64748b" text-anchor="middle">Automated Disaster Drill</text>
    </g>
  </g>

</svg>
`;
}

async function renderSecurityDiagram() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildSecurityDiagramSVG();
  const svgPath1 = path.join(outDir1, '05-security-architecture.svg');
  const pngPath1 = path.join(outDir1, '05-security-architecture.png');
  const svgPath2 = path.join(outDir2, '05-security-architecture.svg');
  const pngPath2 = path.join(outDir2, '05-security-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1600, height: 960 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Security Architecture Diagram generated successfully: ${pngPath1}`);
}

renderSecurityDiagram().catch(err => {
  console.error(err);
  process.exit(1);
});
