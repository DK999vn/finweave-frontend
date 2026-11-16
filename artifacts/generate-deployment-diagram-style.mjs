import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildDeploymentStyleDiagram() {
  const width = 1600;
  const height = 900;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Soft Drop Shadows -->
    <filter id="card-shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0284c7" flood-opacity="0.08"/>
    </filter>
    <filter id="glow-blue" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="8" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>

    <!-- Linear Gradients -->
    <linearGradient id="blue-banner" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </linearGradient>
    <linearGradient id="accent-banner" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0ea5e9"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
    <linearGradient id="blue-block" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
  </defs>

  <!-- OUTER BORDER -->
  <rect x="15" y="15" width="1570" height="870" rx="8" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.8"/>

  <!-- ======================================================== -->
  <!-- 1. LEFT COLUMN: SYSTEM DEPLOYMENT ARCHITECTURE           -->
  <!-- ======================================================== -->
  <g transform="translate(30, 30)">
    <!-- Column Outer Frame -->
    <rect width="180" height="840" rx="6" fill="#f0f9ff" stroke="#bfdbfe" stroke-width="1.2"/>
    
    <!-- Top Blue Header Banner -->
    <rect width="180" height="52" rx="6" fill="url(#blue-banner)"/>
    <rect y="42" width="180" height="10" fill="#0369a1"/>
    <text x="90" y="24" font-size="13" font-weight="800" fill="#ffffff" text-anchor="middle">System deployment</text>
    <text x="90" y="40" font-size="13" font-weight="800" fill="#ffffff" text-anchor="middle">architecture</text>

    <!-- Stack of Pill Tags -->
    <g transform="translate(15, 68)">
      <!-- Pill 1 -->
      <rect x="0" y="0" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="22" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Cloudflare Pages CDN</text>

      <!-- Pill 2 -->
      <rect x="0" y="44" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="66" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Worker Edge Gateway</text>

      <!-- Pill 3 -->
      <rect x="0" y="88" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="110" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Cloudflare Tunnel (ZT)</text>

      <!-- Pill 4 -->
      <rect x="0" y="132" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="154" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Fastify Node 24 Core</text>

      <!-- Pill 5 -->
      <rect x="0" y="176" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="198" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Async Workers Fleet</text>

      <!-- Pill 6 -->
      <rect x="0" y="220" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="242" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Neon PostgreSQL 16</text>

      <!-- Pill 7 -->
      <rect x="0" y="264" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="286" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Cloudflare D1 Cache</text>

      <!-- Pill 8 -->
      <rect x="0" y="308" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="330" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Backblaze B2 Storage</text>

      <!-- Pill 9 -->
      <rect x="0" y="352" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="374" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Docker Compose Lab</text>

      <!-- Pill 10 -->
      <rect x="0" y="396" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="418" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Fail-Closed Runtime</text>
    </g>

    <!-- Bottom Left 3D Isometric Developer / Workstation Graphic -->
    <g transform="translate(25, 680)">
      <!-- Isometric Desk & Screen -->
      <polygon points="65,15 130,50 65,85 0,50" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
      <polygon points="0,50 65,85 65,95 0,60" fill="#bae6fd"/>
      <polygon points="65,85 130,50 130,60 65,95" fill="#7dd3fc"/>
      <!-- Monitor -->
      <polygon points="40,25 90,0 90,40 40,65" fill="#0284c7"/>
      <polygon points="43,26 87,4 87,38 43,60" fill="#38bdf8"/>
      <!-- Stand -->
      <rect x="62" y="55" width="6" height="15" fill="#64748b"/>
      <text x="65" y="115" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">FinWeave DevSecOps</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 2. RIGHT COLUMN: CLUSTER DEPLOYMENT & SECURITY           -->
  <!-- ======================================================== -->
  <g transform="translate(1385, 30)">
    <!-- Column Outer Frame -->
    <rect width="180" height="840" rx="6" fill="#f0f9ff" stroke="#bfdbfe" stroke-width="1.2"/>
    
    <!-- Top Blue Header Banner -->
    <rect width="180" height="52" rx="6" fill="url(#blue-banner)"/>
    <rect y="42" width="180" height="10" fill="#0369a1"/>
    <text x="90" y="24" font-size="13" font-weight="800" fill="#ffffff" text-anchor="middle">Cluster</text>
    <text x="90" y="40" font-size="13" font-weight="800" fill="#ffffff" text-anchor="middle">deployment</text>

    <!-- Stack of Pill Tags -->
    <g transform="translate(15, 68)">
      <!-- Pill 1 -->
      <rect x="0" y="0" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="22" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Row-Level Security (RLS)</text>

      <!-- Pill 2 -->
      <rect x="0" y="44" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="66" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Double-Entry Invariant</text>

      <!-- Pill 3 -->
      <rect x="0" y="88" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="110" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">SHA-256 Seal Chain</text>

      <!-- Pill 4 -->
      <rect x="0" y="132" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="154" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Argon2id + Pepper Auth</text>

      <!-- Pill 5 -->
      <rect x="0" y="176" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="198" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Fail-Closed Gate</text>

      <!-- Pill 6 -->
      <rect x="0" y="220" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="242" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Gate verify-pins.ts</text>

      <!-- Pill 7 -->
      <rect x="0" y="264" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="286" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">AES-256-GCM Backup</text>

      <!-- Pill 8 -->
      <rect x="0" y="308" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="330" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Grafana Cloud OTLP</text>

      <!-- Pill 9 -->
      <rect x="0" y="352" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="374" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Zero Inbound Port Open</text>

      <!-- Pill 10 -->
      <rect x="0" y="396" width="150" height="34" rx="17" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>
      <text x="75" y="418" font-size="11" font-weight="600" fill="#0369a1" text-anchor="middle">Bandwidth Alliance $0</text>
    </g>

    <!-- Bottom Right 3D Isometric Cyber Hub / Data Cylinder Graphic -->
    <g transform="translate(25, 680)">
      <ellipse cx="65" cy="75" rx="55" ry="18" fill="none" stroke="#38bdf8" stroke-width="2"/>
      <ellipse cx="65" cy="65" rx="45" ry="14" fill="none" stroke="#0284c7" stroke-width="2"/>
      <ellipse cx="65" cy="55" rx="35" ry="10" fill="#e0f2fe" stroke="#0369a1" stroke-width="2"/>
      <!-- Glowing streams -->
      <line x1="45" y1="55" x2="45" y2="15" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3 3"/>
      <line x1="65" y1="50" x2="65" y2="5" stroke="#0284c7" stroke-width="2"/>
      <line x1="85" y1="55" x2="85" y2="15" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3 3"/>
      <text x="65" y="115" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">High Availability Core</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 3. RIGHT-CENTER SUB-PANEL (PERFORMANCE & ASSURANCE)      -->
  <!-- ======================================================== -->
  <g transform="translate(1125, 30)">
    <!-- Container -->
    <rect width="245" height="840" rx="6" fill="#f8fafc" stroke="#bfdbfe" stroke-width="1.2"/>

    <!-- BOX 1: Core service components -->
    <g transform="translate(12, 12)">
      <rect width="221" height="185" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <text x="110" y="22" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">Core service components</text>
      <line x1="15" y1="30" x2="206" y2="30" stroke="#e2e8f0" stroke-width="1"/>

      <!-- 2-col pill grid -->
      <g transform="translate(10, 42)">
        <rect x="0" y="0" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="18" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Ledger Kernel</text>

        <rect x="105" y="0" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="18" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">WinRT OCR 3P</text>

        <rect x="0" y="34" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="52" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Market Poller</text>

        <rect x="105" y="34" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="52" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">AI Simulator</text>

        <rect x="0" y="68" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="86" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Argon2id Auth</text>

        <rect x="105" y="68" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="86" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Fail-Closed</text>

        <rect x="0" y="102" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="120" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">RLS Policies</text>

        <rect x="105" y="102" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="120" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Postgres Lease</text>
      </g>
    </g>

    <!-- BOX 2: Cluster deployment method -->
    <g transform="translate(12, 210)">
      <rect width="221" height="185" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <text x="110" y="22" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">DevSecOps &amp; Pipeline</text>
      <line x1="15" y1="30" x2="206" y2="30" stroke="#e2e8f0" stroke-width="1"/>

      <!-- 2-col pill grid -->
      <g transform="translate(10, 42)">
        <rect x="0" y="0" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="18" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">GitHub Actions</text>

        <rect x="105" y="0" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="18" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">verify-pins.ts</text>

        <rect x="0" y="34" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="52" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">140+ Vitests</text>

        <rect x="105" y="34" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="52" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">CORS Allowlist</text>

        <rect x="0" y="68" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="86" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Secret Hygiene</text>

        <rect x="105" y="68" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="86" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Zero Downtime</text>

        <rect x="0" y="102" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="120" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Schema Check</text>

        <rect x="105" y="102" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="120" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Auto Build CI</text>
      </g>
    </g>

    <!-- BOX 3: Performance guarantee -->
    <g transform="translate(12, 408)">
      <rect width="221" height="185" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <text x="110" y="22" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">Disaster Recovery &amp; SRE</text>
      <line x1="15" y1="30" x2="206" y2="30" stroke="#e2e8f0" stroke-width="1"/>

      <!-- 2-col pill grid -->
      <g transform="translate(10, 42)">
        <rect x="0" y="0" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="18" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">backup-b2.sh</text>

        <rect x="105" y="0" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="18" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">AES-256 Crypt</text>

        <rect x="0" y="34" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="52" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">restore-drill</text>

        <rect x="105" y="34" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="52" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">100% Match</text>

        <rect x="0" y="68" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="86" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Grafana Cloud</text>

        <rect x="105" y="68" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="86" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">50GB Free Log</text>

        <rect x="0" y="102" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="47" y="120" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">OTLP Metric</text>

        <rect x="105" y="102" width="95" height="28" rx="4" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="152" y="120" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Prometheus</text>
      </g>
    </g>

    <!-- Bottom Solid Blue Block: Reliability & SLA unit -->
    <g transform="translate(12, 608)">
      <rect width="221" height="60" rx="4" fill="url(#blue-block)"/>
      <text x="110" y="36" font-size="14" font-weight="900" fill="#ffffff" text-anchor="middle">Reliability &amp; SLA Unit</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 4. MAIN CENTER AREA: 4 HORIZONTAL DEPLOYMENT TIERS       -->
  <!-- ======================================================== -->

  <!-- -------------------------------------------------------- -->
  <!-- TIER 1: EDGE INGRESS & LOAD BALANCING ($0 PERIMETER)    -->
  <!-- -------------------------------------------------------- -->
  <g transform="translate(225, 30)">
    <rect width="885" height="215" rx="6" fill="#f8fafc" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>

    <!-- Left Box: Cloudflare Load Balancer & Ingress Gateway -->
    <g transform="translate(15, 15)">
      <rect width="520" height="185" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      
      <!-- 3D Load Balancer Graphic -->
      <g transform="translate(20, 25)">
        <polygon points="35,5 70,22 35,40 0,22" fill="#38bdf8"/>
        <polygon points="0,22 35,40 35,48 0,30" fill="#0284c7"/>
        <polygon points="35,40 70,22 70,30 35,48" fill="#0369a1"/>

        <polygon points="35,25 70,42 35,60 0,42" fill="#7dd3fc"/>
        <polygon points="0,42 35,60 35,68 0,50" fill="#0ea5e9"/>
        <polygon points="35,60 70,42 70,50 35,68" fill="#0284c7"/>
        <text x="35" y="86" font-size="11" font-weight="800" fill="#0369a1" text-anchor="middle">Edge Gateway</text>
      </g>

      <!-- Pill Grid: Cloud Ingress -->
      <g transform="translate(110, 20)">
        <rect x="0" y="0" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="62" y="17" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Cloudflare Pages</text>

        <rect x="135" y="0" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="197" y="17" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Worker Gateway</text>

        <rect x="270" y="0" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="332" y="17" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Cloudflare Tunnel</text>

        <rect x="0" y="36" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="62" y="53" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Unlimited Bandwidth</text>

        <rect x="135" y="36" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="197" y="53" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">100k Req/d Free</text>

        <rect x="270" y="36" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="332" y="53" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Zero Inbound IP</text>

        <rect x="0" y="72" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="62" y="89" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">D1 Edge Cache 5GB</text>

        <rect x="135" y="72" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="197" y="89" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Reverse Proxy /v2/*</text>

        <rect x="270" y="72" width="125" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="332" y="89" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">HTTP/3 Edge SSL</text>

        <rect x="0" y="108" width="125" height="26" rx="13" fill="#f0fdf4" stroke="#86efac"/>
        <text x="62" y="125" font-size="10" font-weight="700" fill="#15803d" text-anchor="middle">Strict CORS Guard</text>

        <rect x="135" y="108" width="125" height="26" rx="13" fill="#f0fdf4" stroke="#86efac"/>
        <text x="197" y="125" font-size="10" font-weight="700" fill="#15803d" text-anchor="middle">No Wildcard Allow</text>

        <rect x="270" y="108" width="125" height="26" rx="13" fill="#f0fdf4" stroke="#86efac"/>
        <text x="332" y="125" font-size="10" font-weight="700" fill="#15803d" text-anchor="middle">Cost: $0.00 / mo</text>
      </g>
    </g>

    <!-- Right Box: Client Delivery & Experience -->
    <g transform="translate(550, 15)">
      <rect width="320" height="185" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>

      <!-- 3D Monitor Graphic -->
      <g transform="translate(230, 25)">
        <rect x="0" y="0" width="60" height="42" rx="3" fill="#0284c7"/>
        <rect x="4" y="4" width="52" height="34" rx="2" fill="#38bdf8"/>
        <rect x="26" y="42" width="8" height="12" fill="#64748b"/>
        <rect x="18" y="54" width="24" height="4" rx="1" fill="#94a3b8"/>
        <text x="30" y="78" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">User Client</text>
      </g>

      <!-- Pill Grid: Client Experience -->
      <g transform="translate(15, 20)">
        <rect x="0" y="0" width="195" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="97" y="17" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">React 18 &amp; Vite 8 SPA</text>

        <rect x="0" y="36" width="195" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="97" y="53" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Botanical Forest Palette</text>

        <rect x="0" y="72" width="195" height="26" rx="13" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="97" y="89" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle">Capacitor Android Shell</text>

        <rect x="0" y="108" width="195" height="26" rx="13" fill="#f0fdf4" stroke="#86efac"/>
        <text x="97" y="125" font-size="10" font-weight="700" fill="#15803d" text-anchor="middle">Sub-100ms Edge TTFB</text>
      </g>
    </g>
  </g>

  <!-- Triangular Transition Arrow: Tier 1 -> Tier 2 -->
  <g transform="translate(630, 246)">
    <polygon points="0,0 80,0 40,16" fill="#7dd3fc"/>
    <polygon points="10,0 70,0 40,12" fill="#0284c7"/>
    <text x="40" y="-3" font-size="10" font-weight="800" fill="#0369a1" text-anchor="middle">Deployment Mode</text>
  </g>


  <!-- -------------------------------------------------------- -->
  <!-- TIER 2: RUNTIME CLUSTER & ASYNC WORKERS FLEET            -->
  <!-- -------------------------------------------------------- -->
  <g transform="translate(225, 265)">
    <rect width="885" height="175" rx="6" fill="#f8fafc" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>

    <!-- Left Box: Fastify Modular Monolith -->
    <g transform="translate(15, 12)">
      <rect width="425" height="150" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      
      <!-- 3D Node.js / Server Icon -->
      <g transform="translate(15, 25)">
        <circle cx="28" cy="28" r="24" fill="#ecfdf5" stroke="#10b981" stroke-width="2"/>
        <path d="M28, 12 L38, 20 L38, 36 L28, 44 L18, 36 L18, 20 Z" fill="#059669"/>
        <text x="28" y="70" font-size="10" font-weight="800" fill="#047857" text-anchor="middle">Fastify Core</text>
      </g>

      <text x="95" y="24" font-size="12" font-weight="800" fill="#0f172a">Fastify Modular Monolith (Node 24)</text>

      <!-- Pill Grid: Fastify features -->
      <g transform="translate(95, 36)">
        <rect x="0" y="0" width="150" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="75" y="16" font-size="9.5" font-weight="600" fill="#047857" text-anchor="middle">Node.js 24 ESM Monolith</text>

        <rect x="160" y="0" width="150" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="235" y="16" font-size="9.5" font-weight="600" fill="#047857" text-anchor="middle">OpenAPI 3.0 Contract Pin</text>

        <rect x="0" y="30" width="150" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="75" y="46" font-size="9.5" font-weight="600" fill="#047857" text-anchor="middle">Argon2id + Secret Pepper</text>

        <rect x="160" y="30" width="150" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="235" y="46" font-size="9.5" font-weight="600" fill="#047857" text-anchor="middle">HttpOnly SameSite Cookie</text>

        <rect x="0" y="60" width="150" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="75" y="76" font-size="9.5" font-weight="600" fill="#047857" text-anchor="middle">Dual Profile: user / ops</text>

        <rect x="160" y="60" width="150" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="235" y="76" font-size="9.5" font-weight="600" fill="#047857" text-anchor="middle">Fail-Closed config.ts</text>
      </g>
    </g>

    <!-- Right Box: 5 Async Background Workers -->
    <g transform="translate(455, 12)">
      <rect width="415" height="150" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>

      <!-- 3D Gears Icon -->
      <g transform="translate(15, 25)">
        <circle cx="28" cy="28" r="24" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
        <circle cx="28" cy="28" r="12" fill="none" stroke="#d97706" stroke-width="3" stroke-dasharray="6 3"/>
        <text x="28" y="70" font-size="10" font-weight="800" fill="#b45309" text-anchor="middle">Worker Fleet</text>
      </g>

      <text x="95" y="24" font-size="12" font-weight="800" fill="#0f172a">Async Workers (PostgreSQL Lease &amp; Heartbeat)</text>

      <!-- Pill Grid: 5 Workers -->
      <g transform="translate(95, 36)">
        <rect x="0" y="0" width="145" height="24" rx="12" fill="#fffbeb" stroke="#fde68a"/>
        <text x="72" y="16" font-size="9.5" font-weight="600" fill="#b45309" text-anchor="middle">1. Ingestion: OCR / CSV</text>

        <rect x="155" y="0" width="145" height="24" rx="12" fill="#fffbeb" stroke="#fde68a"/>
        <text x="227" y="16" font-size="9.5" font-weight="600" fill="#b45309" text-anchor="middle">2. Market: Gold / VN30</text>

        <rect x="0" y="30" width="145" height="24" rx="12" fill="#fffbeb" stroke="#fde68a"/>
        <text x="72" y="46" font-size="9.5" font-weight="600" fill="#b45309" text-anchor="middle">3. Forecast: Monte Carlo</text>

        <rect x="155" y="30" width="145" height="24" rx="12" fill="#fffbeb" stroke="#fde68a"/>
        <text x="227" y="46" font-size="9.5" font-weight="600" fill="#b45309" text-anchor="middle">4. Agent: Planner Loop</text>

        <rect x="0" y="60" width="145" height="24" rx="12" fill="#fffbeb" stroke="#fde68a"/>
        <text x="72" y="76" font-size="9.5" font-weight="600" fill="#b45309" text-anchor="middle">5. Retention Reaper</text>

        <rect x="155" y="60" width="145" height="24" rx="12" fill="#fffbeb" stroke="#fde68a"/>
        <text x="227" y="76" font-size="9.5" font-weight="600" fill="#b45309" text-anchor="middle">Lease Lock in fw_control</text>
      </g>
    </g>
  </g>


  <!-- -------------------------------------------------------- -->
  <!-- TIER 3: DATA SUBSTRATE & STATE CLUSTERING                -->
  <!-- -------------------------------------------------------- -->
  <g transform="translate(225, 455)">
    <rect width="885" height="150" rx="6" fill="#f8fafc" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>

    <!-- Left Box: Clustering solution (PostgreSQL 16) -->
    <g transform="translate(15, 12)">
      <rect width="415" height="125" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <text x="110" y="24" font-size="12" font-weight="800" fill="#0f172a">Primary ACID Ledger Substrate</text>

      <!-- Pill Grid -->
      <g transform="translate(15, 36)">
        <rect x="0" y="0" width="185" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="92" y="16" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">PostgreSQL 16 (Neon / Local)</text>

        <rect x="195" y="0" width="185" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="287" y="16" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">12 Production Migrations</text>

        <rect x="0" y="30" width="185" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="92" y="46" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">schema: public (Double-Entry)</text>

        <rect x="195" y="30" width="185" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="287" y="46" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">schema: fw_control (Leases)</text>

        <rect x="0" y="60" width="185" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="92" y="76" font-size="9.5" font-weight="700" fill="#15803d" text-anchor="middle">Row-Level Security (RLS)</text>

        <rect x="195" y="60" width="185" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="287" y="76" font-size="9.5" font-weight="700" fill="#15803d" text-anchor="middle">SHA-256 Ledger Seals</text>
      </g>
    </g>

    <!-- Center 3D Switch / Database Node -->
    <g transform="translate(442, 45)">
      <circle cx="15" cy="20" r="14" fill="#0284c7"/>
      <path d="M7,20 L15,12 L23,20 M15,12 L15,28" stroke="#ffffff" stroke-width="2"/>
    </g>

    <!-- Right Box: Distributed Cache & Backup Storage -->
    <g transform="translate(485, 12)">
      <rect width="385" height="125" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <text x="110" y="24" font-size="12" font-weight="800" fill="#0f172a">Cache &amp; Encrypted Backup Strategy</text>

      <!-- Pill Grid -->
      <g transform="translate(15, 36)">
        <rect x="0" y="0" width="170" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="85" y="16" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Cloudflare D1 (5GB SQLite)</text>

        <rect x="180" y="0" width="170" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="265" y="16" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Backblaze B2 (10GB S3)</text>

        <rect x="0" y="30" width="170" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="85" y="46" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">Cache Vàng/VN30 30s</text>

        <rect x="180" y="30" width="170" height="24" rx="12" fill="#f0f9ff" stroke="#bae6fd"/>
        <text x="265" y="46" font-size="9.5" font-weight="600" fill="#0369a1" text-anchor="middle">AES-256-GCM Dumps</text>

        <rect x="0" y="60" width="170" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="85" y="76" font-size="9.5" font-weight="700" fill="#15803d" text-anchor="middle">Zero-Egress Alliance ($0)</text>

        <rect x="180" y="60" width="170" height="24" rx="12" fill="#f0fdf4" stroke="#86efac"/>
        <text x="265" y="76" font-size="9.5" font-weight="700" fill="#15803d" text-anchor="middle">Automated Restore Drill</text>
      </g>
    </g>
  </g>

  <!-- Triangular Transition Arrows: Tier 3 -> Tier 4 -->
  <g transform="translate(420, 606)">
    <polygon points="0,0 80,0 40,16" fill="#7dd3fc"/>
    <polygon points="10,0 70,0 40,12" fill="#0284c7"/>
    <text x="40" y="-3" font-size="10" font-weight="800" fill="#0369a1" text-anchor="middle">Architecture Mode</text>
  </g>

  <g transform="translate(850, 606)">
    <polygon points="0,0 80,0 40,16" fill="#7dd3fc"/>
    <polygon points="10,0 70,0 40,12" fill="#0284c7"/>
    <text x="40" y="-3" font-size="10" font-weight="800" fill="#0369a1" text-anchor="middle">Topology Model</text>
  </g>


  <!-- -------------------------------------------------------- -->
  <!-- TIER 4: DUAL ENVIRONMENT TOPOLOGIES (CLOUD $0 VS DOCKER) -->
  <!-- -------------------------------------------------------- -->
  <g transform="translate(225, 625)">
    <rect width="885" height="245" rx="6" fill="#f8fafc" stroke="#bfdbfe" stroke-width="1.2" filter="url(#card-shadow)"/>

    <!-- Left Sub-Block: Môi trường A - Cloud $0 Production -->
    <g transform="translate(15, 12)">
      <rect width="425" height="220" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <text x="212" y="24" font-size="13" font-weight="800" fill="#047857" text-anchor="middle">MÔI TRƯỜNG A: CLOUD $0 PRODUCTION</text>
      <line x1="20" y1="34" x2="405" y2="34" stroke="#e2e8f0" stroke-width="1"/>

      <!-- 3-col pill grid -->
      <g transform="translate(15, 46)">
        <rect x="0" y="0" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="62" y="18" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Cloudflare Pages</text>

        <rect x="135" y="0" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="197" y="18" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Worker Gateway</text>

        <rect x="270" y="0" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="332" y="18" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Cloudflare Tunnel</text>

        <rect x="0" y="36" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="62" y="54" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Neon PG 16 (0.5GB)</text>

        <rect x="135" y="36" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="197" y="54" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Cloudflare D1 (5GB)</text>

        <rect x="270" y="36" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="332" y="54" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Backblaze B2 (10GB)</text>

        <rect x="0" y="72" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="62" y="90" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Auto-Suspend Save</text>

        <rect x="135" y="72" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="197" y="90" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Zero Inbound Ports</text>

        <rect x="270" y="72" width="125" height="28" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
        <text x="332" y="90" font-size="9.5" font-weight="700" fill="#065f46" text-anchor="middle">Bandwidth Alliance</text>

        <rect x="0" y="108" width="125" height="28" rx="4" fill="#f0fdf4" stroke="#86efac"/>
        <text x="62" y="126" font-size="9.5" font-weight="800" fill="#15803d" text-anchor="middle">Fail-Closed Gate</text>

        <rect x="135" y="108" width="125" height="28" rx="4" fill="#f0fdf4" stroke="#86efac"/>
        <text x="197" y="126" font-size="9.5" font-weight="800" fill="#15803d" text-anchor="middle">Resend Email OTP</text>

        <rect x="270" y="108" width="125" height="28" rx="4" fill="#f0fdf4" stroke="#86efac"/>
        <text x="332" y="126" font-size="9.5" font-weight="800" fill="#15803d" text-anchor="middle">Total Cost: $0/mo</text>
      </g>
    </g>

    <!-- Right Sub-Block: Môi trường B - Docker Compose Lab -->
    <g transform="translate(455, 12)">
      <rect width="415" height="220" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
      <text x="207" y="24" font-size="13" font-weight="800" fill="#1d4ed8" text-anchor="middle">MÔI TRƯỜNG B: DOCKER COMPOSE LAB</text>
      <line x1="20" y1="34" x2="395" y2="34" stroke="#e2e8f0" stroke-width="1"/>

      <!-- 3-col pill grid -->
      <g transform="translate(15, 46)">
        <rect x="0" y="0" width="120" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="60" y="18" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">finweave-web</text>

        <rect x="130" y="0" width="125" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="192" y="18" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">finweave-backend</text>

        <rect x="265" y="0" width="120" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="325" y="18" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">finweave-postgres</text>

        <rect x="0" y="36" width="120" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="60" y="54" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">Nginx 1.27 Alpine</text>

        <rect x="130" y="36" width="125" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="192" y="54" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">Node 24 Alpine</text>

        <rect x="265" y="36" width="120" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="325" y="54" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">PostgreSQL 16</text>

        <rect x="0" y="72" width="120" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="60" y="90" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">Bridge Network</text>

        <rect x="130" y="72" width="125" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="192" y="90" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">Tesseract vie+eng</text>

        <rect x="265" y="72" width="120" height="28" rx="4" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="325" y="90" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">Local Loopback</text>

        <rect x="0" y="108" width="120" height="28" rx="4" fill="#f0f9ff" stroke="#93c5fd"/>
        <text x="60" y="126" font-size="9.5" font-weight="800" fill="#1d4ed8" text-anchor="middle">cap_drop ALL</text>

        <rect x="130" y="108" width="125" height="28" rx="4" fill="#f0f9ff" stroke="#93c5fd"/>
        <text x="192" y="126" font-size="9.5" font-weight="800" fill="#1d4ed8" text-anchor="middle">Non-Root (UID 1000)</text>

        <rect x="265" y="108" width="120" height="28" rx="4" fill="#f0f9ff" stroke="#93c5fd"/>
        <text x="325" y="126" font-size="9.5" font-weight="800" fill="#1d4ed8" text-anchor="middle">Ubuntu / WSL2</text>
      </g>
    </g>
  </g>

  <!-- Left/Right Sub-panel Triangular Connectors -->
  <polygon points="1110,120 1125,125 1110,130" fill="#0284c7"/>
  <polygon points="1110,340 1125,345 1110,350" fill="#0284c7"/>
  <polygon points="1110,530 1125,535 1110,540" fill="#0284c7"/>

</svg>
`;
}

async function renderDeploymentDiagram() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildDeploymentStyleDiagram();
  const svgPath1 = path.join(outDir1, '03-deployment-architecture.svg');
  const pngPath1 = path.join(outDir1, '03-deployment-architecture.png');
  const svgPath2 = path.join(outDir2, '03-deployment-architecture.svg');
  const pngPath2 = path.join(outDir2, '03-deployment-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Deployment Architecture generated successfully: ${pngPath1}`);
}

renderDeploymentDiagram().catch(err => {
  console.error(err);
  process.exit(1);
});
