import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildCleanDataFlowSVG() {
  const width = 1600;
  const height = 960;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arr-blue" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#2b6cb0"/>
    </marker>
    <marker id="arr-red" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#dc2626"/>
    </marker>

    <!-- Metallic Database Gradients -->
    <linearGradient id="db-grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="25%" stop-color="#64748b"/>
      <stop offset="50%" stop-color="#94a3b8"/>
      <stop offset="75%" stop-color="#475569"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
    <linearGradient id="db-top-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>

    <!-- Cloud Gradient -->
    <linearGradient id="cloud-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#f1f5f9"/>
    </linearGradient>

    <!-- Drop Shadow Filter -->
    <filter id="soft-shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="1" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.12"/>
    </filter>
    <filter id="red-x-shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="1" dy="2" stdDeviation="2.5" flood-color="#7f1d1d" flood-opacity="0.35"/>
    </filter>
  </defs>

  <!-- Clean White Background -->
  <rect width="${width}" height="${height}" fill="#ffffff"/>

  <!-- ======================================================== -->
  <!-- 1. TOP HEADER BANNER (3 PHASES)                          -->
  <!-- Matching exact style of media_1794750859365_eab97294.jpg -->
  <!-- ======================================================== -->
  <g id="header-banner">
    <!-- Header 1: DATA COLLECTION/CREATION -->
    <rect x="0" y="0" width="530" height="40" fill="#2b6cb0"/>
    <text x="265" y="25" font-size="13.5" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="1">DATA COLLECTION/CREATION</text>

    <!-- Header 2: DATA STORAGE -->
    <rect x="532" y="0" width="536" height="40" fill="#2b6cb0"/>
    <text x="800" y="25" font-size="13.5" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="1">DATA STORAGE</text>

    <!-- Header 3: DATA USE / DATA TRANSFER -->
    <rect x="1070" y="0" width="530" height="40" fill="#2b6cb0"/>
    <text x="1335" y="25" font-size="13.5" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="1">DATA USE / DATA TRANSFER</text>
  </g>

  <!-- Vertical Divider Lines -->
  <line x1="531" y1="40" x2="531" y2="${height}" stroke="#e2e8f0" stroke-width="1.5"/>
  <line x1="1069" y1="40" x2="1069" y2="${height}" stroke="#e2e8f0" stroke-width="1.5"/>


  <!-- ======================================================== -->
  <!-- COLUMN 1: DATA COLLECTION / CREATION                     -->
  <!-- ======================================================== -->

  <!-- 1. Excel / Statement Document Icon (x: 65, y: 65) -->
  <g id="source-excel" transform="translate(65, 60)">
    <path d="M 0,0 L 32,0 L 44,12 L 44,56 L 0,56 Z" fill="#ffffff" stroke="#334155" stroke-width="2" filter="url(#soft-shadow)"/>
    <path d="M 32,0 L 32,12 L 44,12" fill="#e2e8f0" stroke="#334155" stroke-width="1.5"/>
    <rect x="8" y="14" width="6" height="6" fill="#2b6cb0"/>
    <line x1="18" y1="17" x2="36" y2="17" stroke="#334155" stroke-width="2"/>
    <rect x="8" y="26" width="6" height="6" fill="#2b6cb0"/>
    <line x1="18" y1="29" x2="36" y2="29" stroke="#334155" stroke-width="2"/>
    <rect x="8" y="38" width="6" height="6" fill="#2b6cb0"/>
    <line x1="18" y1="41" x2="36" y2="41" stroke="#334155" stroke-width="2"/>
    <text x="22" y="74" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Excel-list</text>
    <text x="22" y="89" font-size="10.5" fill="#64748b" text-anchor="middle">(Statements/Bills)</text>
  </g>

  <!-- 2. FinWeave User (Account Owner) (x: 65, y: 195) -->
  <g id="source-user-coordinator" transform="translate(65, 190)">
    <circle cx="22" cy="16" r="14" fill="#2b6cb0"/>
    <path d="M 2,48 C 2,33 11,28 22,28 C 33,28 42,33 42,48 Z" fill="#2b6cb0"/>
    <text x="22" y="66" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">FinWeave User</text>
    <text x="22" y="81" font-size="10.5" fill="#64748b" text-anchor="middle">(Account Owner)</text>
  </g>

  <!-- 3. Server System Icon (Market Feeds) (x: 61, y: 335) -->
  <g id="source-market-system" transform="translate(61, 330)">
    <rect x="0" y="0" width="50" height="46" rx="3" fill="#1e293b" stroke="#334155" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <rect x="4" y="4" width="42" height="10" rx="1.5" fill="#334155"/>
    <circle cx="9" cy="9" r="2" fill="#22c55e"/>
    <line x1="16" y1="9" x2="40" y2="9" stroke="#94a3b8" stroke-width="1.5"/>

    <rect x="4" y="18" width="42" height="10" rx="1.5" fill="#334155"/>
    <circle cx="9" cy="23" r="2" fill="#38bdf8"/>
    <line x1="16" y1="23" x2="40" y2="23" stroke="#94a3b8" stroke-width="1.5"/>

    <rect x="4" y="32" width="42" height="10" rx="1.5" fill="#334155"/>
    <circle cx="9" cy="37" r="2" fill="#22c55e"/>
    <line x1="16" y1="37" x2="40" y2="37" stroke="#94a3b8" stroke-width="1.5"/>

    <text x="25" y="64" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Market Feeds</text>
    <text x="25" y="79" font-size="10.5" fill="#64748b" text-anchor="middle">(SJC Gold &amp; VN30)</text>
  </g>

  <!-- 4. Group of Users Icon (Participants) (x: 53, y: 535) -->
  <g id="source-participants" transform="translate(53, 530)">
    <circle cx="16" cy="18" r="10" fill="#2b6cb0" opacity="0.8"/>
    <path d="M 4,40 C 4,28 10,25 16,25 C 22,25 28,28 28,40 Z" fill="#2b6cb0" opacity="0.8"/>
    <circle cx="52" cy="18" r="10" fill="#2b6cb0" opacity="0.8"/>
    <path d="M 40,40 C 40,28 46,25 52,25 C 58,25 64,28 64,40 Z" fill="#2b6cb0" opacity="0.8"/>
    <circle cx="34" cy="14" r="12" fill="#2b6cb0"/>
    <path d="M 18,44 C 18,30 25,26 34,26 C 43,26 50,30 50,44 Z" fill="#2b6cb0"/>

    <text x="34" y="62" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Participants</text>
    <text x="34" y="77" font-size="10.5" fill="#64748b" text-anchor="middle">(Family Members)</text>
  </g>

  <!-- Device Cluster under Participants (x: 185, y: 605) -->
  <g id="devices-col1" transform="translate(185, 605)">
    <rect x="0" y="0" width="30" height="20" rx="2" fill="#ffffff" stroke="#334155" stroke-width="1.5"/>
    <line x1="0" y1="15" x2="30" y2="15" stroke="#334155" stroke-width="1"/>
    <path d="M 11,20 L 9,25 L 21,25 L 19,20" fill="#334155"/>
    <rect x="34" y="3" width="9" height="22" rx="1.5" fill="#ffffff" stroke="#334155" stroke-width="1.5"/>
    <line x1="36" y1="6" x2="41" y2="6" stroke="#334155" stroke-width="1"/>
    <circle cx="38" cy="20" r="1.2" fill="#334155"/>
    <rect x="47" y="7" width="9" height="18" rx="1.5" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
    <circle cx="51" cy="22" r="1" fill="#334155"/>
  </g>

  <!-- 5. Response Team with Headset (x: 61, y: 715) -->
  <g id="source-response-team" transform="translate(61, 715)">
    <circle cx="24" cy="18" r="14" fill="#dc2626"/>
    <path d="M 4,50 C 4,35 13,30 24,30 C 35,30 44,35 44,50 Z" fill="#dc2626"/>
    <path d="M 10,18 A 14,14 0 0,1 38,18" fill="none" stroke="#1e293b" stroke-width="2.5"/>
    <rect x="8" y="14" width="4" height="8" rx="1.5" fill="#1e293b"/>
    <rect x="36" y="14" width="4" height="8" rx="1.5" fill="#1e293b"/>
    <path d="M 38,20 C 38,28 32,32 26,32" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
    <circle cx="25" cy="32" r="2" fill="#1e293b"/>

    <text x="24" y="68" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">SRE &amp; Security</text>
    <text x="24" y="83" font-size="10.5" fill="#64748b" text-anchor="middle">(Audit &amp; CI Gate)</text>
  </g>

  <!-- Intermediate 1A: FinWeave Portal (Server + Globe) (x: 340, y: 200) -->
  <g id="col1-portal-top" transform="translate(340, 195)">
    <rect x="0" y="0" width="44" height="38" rx="3" fill="#1e293b" stroke="#334155" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <rect x="3" y="3" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="7" r="1.5" fill="#22c55e"/>
    <rect x="3" y="15" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="19" r="1.5" fill="#38bdf8"/>
    <rect x="3" y="27" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="31" r="1.5" fill="#22c55e"/>
    <g transform="translate(32, 10)">
      <circle cx="14" cy="14" r="14" fill="#ffffff" stroke="#16a34a" stroke-width="2"/>
      <ellipse cx="14" cy="14" rx="7" ry="14" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="0" y1="14" x2="28" y2="14" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="3" y1="7" x2="25" y2="7" stroke="#16a34a" stroke-width="1"/>
      <line x1="3" y1="21" x2="25" y2="21" stroke="#16a34a" stroke-width="1"/>
    </g>
    <text x="32" y="56" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">FinWeave Web</text>
    <text x="32" y="70" font-size="10.5" fill="#64748b" text-anchor="middle">(Fastify Gateway)</text>
  </g>

  <!-- Intermediate 1B: FinWeave End-User App/Web (Server + Globe) (x: 340, y: 545) -->
  <g id="col1-app-web" transform="translate(340, 545)">
    <rect x="0" y="0" width="44" height="38" rx="3" fill="#1e293b" stroke="#334155" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <rect x="3" y="3" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="7" r="1.5" fill="#22c55e"/>
    <rect x="3" y="15" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="19" r="1.5" fill="#38bdf8"/>
    <rect x="3" y="27" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="31" r="1.5" fill="#22c55e"/>
    <g transform="translate(32, 10)">
      <circle cx="14" cy="14" r="14" fill="#ffffff" stroke="#16a34a" stroke-width="2"/>
      <ellipse cx="14" cy="14" rx="7" ry="14" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="0" y1="14" x2="28" y2="14" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="3" y1="7" x2="25" y2="7" stroke="#16a34a" stroke-width="1"/>
      <line x1="3" y1="21" x2="25" y2="21" stroke="#16a34a" stroke-width="1"/>
    </g>
    <text x="32" y="56" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">FinWeave App/Web</text>
    <text x="32" y="70" font-size="10.5" fill="#64748b" text-anchor="middle">(OCR &amp; Cash Modal)</text>
  </g>


  <!-- ======================================================== -->
  <!-- COLUMN 2: DATA STORAGE                                   -->
  <!-- ======================================================== -->

  <!-- Top Cloud Storage: Backblaze B2 ($0 Egress) (x: 770, y: 175) -->
  <g id="storage-cloud-b2" transform="translate(768, 170)">
    <path d="M 16,36 C 6,36 0,30 0,22 C 0,14 7,9 14,9 C 16,4 23,0 32,0 C 42,0 50,6 52,14 C 58,14 64,18 64,25 C 64,31 58,36 50,36 Z" 
          fill="url(#cloud-grad)" stroke="#334155" stroke-width="2" filter="url(#soft-shadow)"/>
    <path d="M 32,12 L 32,28 M 24,20 L 32,28 L 40,20" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="32" y="54" font-size="12.5" font-weight="700" fill="#1e293b" text-anchor="middle">Backblaze B2 Storage</text>
    <text x="32" y="69" font-size="10.5" fill="#64748b" text-anchor="middle">(AES-256 Encrypted Dumps)</text>
  </g>

  <!-- Center Core Database: PostgreSQL 16 (3D Cylinder) (x: 772, y: 535) -->
  <g id="storage-primary-db" transform="translate(772, 530)">
    <path d="M 0,16 L 0,60 C 0,72 56,72 56,60 L 56,16 Z" fill="url(#db-grad)" stroke="#1e293b" stroke-width="2" filter="url(#soft-shadow)"/>
    <path d="M 0,30 C 0,42 56,42 56,30" fill="none" stroke="#cbd5e1" stroke-width="2"/>
    <path d="M 0,45 C 0,57 56,57 56,45" fill="none" stroke="#cbd5e1" stroke-width="2"/>
    <path d="M 0,60 C 0,72 56,72 56,60" fill="none" stroke="#1e293b" stroke-width="2"/>
    <ellipse cx="28" cy="16" rx="28" ry="12" fill="url(#db-top-grad)" stroke="#1e293b" stroke-width="2"/>

    <text x="28" y="86" font-size="13" font-weight="700" fill="#1e293b" text-anchor="middle">PostgreSQL 16</text>
    <text x="28" y="101" font-size="10.5" fill="#64748b" text-anchor="middle">(Double-Entry Ledger &amp; RLS)</text>
  </g>

  <!-- Bottom Deleted / Purged Database with Red X (x: 778, y: 710) -->
  <g id="storage-deleted-db" transform="translate(778, 705)">
    <path d="M 0,12 L 0,46 C 0,56 44,56 44,46 L 44,12 Z" fill="url(#db-grad)" stroke="#1e293b" stroke-width="1.8" filter="url(#soft-shadow)"/>
    <path d="M 0,24 C 0,34 44,34 44,24" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>
    <path d="M 0,35 C 0,45 44,45 44,35" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>
    <ellipse cx="22" cy="12" rx="22" ry="9" fill="url(#db-top-grad)" stroke="#1e293b" stroke-width="1.8"/>

    <!-- Bold Red Cross 'X' (Identical to reference!) -->
    <line x1="28" y1="18" x2="56" y2="48" stroke="#dc2626" stroke-width="5.5" stroke-linecap="round" filter="url(#red-x-shadow)"/>
    <line x1="56" y1="18" x2="28" y2="48" stroke="#dc2626" stroke-width="5.5" stroke-linecap="round" filter="url(#red-x-shadow)"/>

    <text x="22" y="70" font-size="12" font-weight="700" fill="#dc2626" text-anchor="middle">Delete *3</text>
    <text x="22" y="84" font-size="10" fill="#7f1d1d" text-anchor="middle">(Expired OTP &amp; Drafts)</text>
  </g>


  <!-- ======================================================== -->
  <!-- COLUMN 3: DATA USE / DATA TRANSFER                       -->
  <!-- ======================================================== -->

  <!-- Intermediate 3A: FinWeave End-User App/Web (x: 1160, y: 175) -->
  <g id="col3-app-user" transform="translate(1160, 170)">
    <rect x="0" y="0" width="44" height="38" rx="3" fill="#1e293b" stroke="#334155" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <rect x="3" y="3" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="7" r="1.5" fill="#22c55e"/>
    <rect x="3" y="15" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="19" r="1.5" fill="#38bdf8"/>
    <rect x="3" y="27" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="31" r="1.5" fill="#22c55e"/>
    <g transform="translate(32, 10)">
      <circle cx="14" cy="14" r="14" fill="#ffffff" stroke="#16a34a" stroke-width="2"/>
      <ellipse cx="14" cy="14" rx="7" ry="14" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="0" y1="14" x2="28" y2="14" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="3" y1="7" x2="25" y2="7" stroke="#16a34a" stroke-width="1"/>
      <line x1="3" y1="21" x2="25" y2="21" stroke="#16a34a" stroke-width="1"/>
    </g>
    <text x="32" y="56" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">FinWeave App/Web</text>
    <text x="32" y="70" font-size="10.5" fill="#64748b" text-anchor="middle">(SPA &amp; Net Worth)</text>
  </g>

  <!-- Device Cluster under Col3 App (x: 1250, y: 230) -->
  <g id="devices-col3" transform="translate(1250, 225)">
    <rect x="0" y="0" width="30" height="20" rx="2" fill="#ffffff" stroke="#334155" stroke-width="1.5"/>
    <line x1="0" y1="15" x2="30" y2="15" stroke="#334155" stroke-width="1"/>
    <path d="M 11,20 L 9,25 L 21,25 L 19,20" fill="#334155"/>
    <rect x="34" y="3" width="9" height="22" rx="1.5" fill="#ffffff" stroke="#334155" stroke-width="1.5"/>
    <line x1="36" y1="6" x2="41" y2="6" stroke="#334155" stroke-width="1"/>
    <circle cx="38" cy="20" r="1.2" fill="#334155"/>
    <rect x="47" y="7" width="9" height="18" rx="1.5" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
    <circle cx="51" cy="22" r="1" fill="#334155"/>
  </g>

  <!-- Intermediate 3B: AI Quantitative Advisor (x: 1160, y: 380) -->
  <g id="col3-portal-ai" transform="translate(1160, 380)">
    <rect x="0" y="0" width="44" height="38" rx="3" fill="#1e293b" stroke="#334155" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <rect x="3" y="3" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="7" r="1.5" fill="#22c55e"/>
    <rect x="3" y="15" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="19" r="1.5" fill="#38bdf8"/>
    <rect x="3" y="27" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="31" r="1.5" fill="#22c55e"/>
    <g transform="translate(32, 10)">
      <circle cx="14" cy="14" r="14" fill="#ffffff" stroke="#16a34a" stroke-width="2"/>
      <ellipse cx="14" cy="14" rx="7" ry="14" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="0" y1="14" x2="28" y2="14" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="3" y1="7" x2="25" y2="7" stroke="#16a34a" stroke-width="1"/>
      <line x1="3" y1="21" x2="25" y2="21" stroke="#16a34a" stroke-width="1"/>
    </g>
    <text x="32" y="56" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">AI Quantitative Engine</text>
    <text x="32" y="70" font-size="10.5" fill="#64748b" text-anchor="middle">(Monte Carlo Runway)</text>
  </g>

  <!-- Intermediate 3C: Gemini LLM Consultation (x: 1160, y: 565) -->
  <g id="col3-portal-llm" transform="translate(1160, 565)">
    <rect x="0" y="0" width="44" height="38" rx="3" fill="#1e293b" stroke="#334155" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <rect x="3" y="3" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="7" r="1.5" fill="#22c55e"/>
    <rect x="3" y="15" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="19" r="1.5" fill="#38bdf8"/>
    <rect x="3" y="27" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="31" r="1.5" fill="#22c55e"/>
    <g transform="translate(32, 10)">
      <circle cx="14" cy="14" r="14" fill="#ffffff" stroke="#16a34a" stroke-width="2"/>
      <ellipse cx="14" cy="14" rx="7" ry="14" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="0" y1="14" x2="28" y2="14" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="3" y1="7" x2="25" y2="7" stroke="#16a34a" stroke-width="1"/>
      <line x1="3" y1="21" x2="25" y2="21" stroke="#16a34a" stroke-width="1"/>
    </g>
    <text x="32" y="56" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Gemini Flash LLM</text>
    <text x="32" y="70" font-size="10.5" fill="#64748b" text-anchor="middle">(tool-gateway Sandbox)</text>
  </g>

  <!-- Intermediate 3D: Grafana Cloud Observability (x: 1160, y: 715) -->
  <g id="col3-portal-grafana" transform="translate(1160, 715)">
    <rect x="0" y="0" width="44" height="38" rx="3" fill="#1e293b" stroke="#334155" stroke-width="1.5" filter="url(#soft-shadow)"/>
    <rect x="3" y="3" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="7" r="1.5" fill="#22c55e"/>
    <rect x="3" y="15" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="19" r="1.5" fill="#38bdf8"/>
    <rect x="3" y="27" width="38" height="8" rx="1" fill="#334155"/>
    <circle cx="8" cy="31" r="1.5" fill="#22c55e"/>
    <g transform="translate(32, 10)">
      <circle cx="14" cy="14" r="14" fill="#ffffff" stroke="#16a34a" stroke-width="2"/>
      <ellipse cx="14" cy="14" rx="7" ry="14" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="0" y1="14" x2="28" y2="14" stroke="#16a34a" stroke-width="1.5"/>
      <line x1="3" y1="7" x2="25" y2="7" stroke="#16a34a" stroke-width="1"/>
      <line x1="3" y1="21" x2="25" y2="21" stroke="#16a34a" stroke-width="1"/>
    </g>
    <text x="32" y="56" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Grafana Cloud</text>
    <text x="32" y="70" font-size="10.5" fill="#64748b" text-anchor="middle">(Telemetry &amp; Audit Logs)</text>
  </g>

  <!-- Far Right Actors (Consumers) -->
  <!-- Consumer 1: Group of Participants (x: 1485, y: 190) -->
  <g id="consumer-participants" transform="translate(1485, 185)">
    <circle cx="16" cy="18" r="10" fill="#2b6cb0" opacity="0.8"/>
    <path d="M 4,40 C 4,28 10,25 16,25 C 22,25 28,28 28,40 Z" fill="#2b6cb0" opacity="0.8"/>
    <circle cx="52" cy="18" r="10" fill="#2b6cb0" opacity="0.8"/>
    <path d="M 40,40 C 40,28 46,25 52,25 C 58,25 64,28 64,40 Z" fill="#2b6cb0" opacity="0.8"/>
    <circle cx="34" cy="14" r="12" fill="#2b6cb0"/>
    <path d="M 18,44 C 18,30 25,26 34,26 C 43,26 50,30 50,44 Z" fill="#2b6cb0"/>

    <text x="34" y="62" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Participants</text>
    <text x="34" y="77" font-size="10.5" fill="#64748b" text-anchor="middle">(Account Users)</text>
  </g>

  <!-- Consumer 2: Decision Maker (Single User) (x: 1495, y: 385) -->
  <g id="consumer-decision-maker" transform="translate(1495, 385)">
    <circle cx="22" cy="16" r="14" fill="#2b6cb0"/>
    <path d="M 2,48 C 2,33 11,28 22,28 C 33,28 42,33 42,48 Z" fill="#2b6cb0"/>
    <text x="22" y="66" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Financial Planner</text>
    <text x="22" y="81" font-size="10.5" fill="#64748b" text-anchor="middle">(Decision Maker)</text>
  </g>

  <!-- Consumer 3: Portal Users (Managers/Advisors) (x: 1495, y: 570) -->
  <g id="consumer-portal-users" transform="translate(1495, 570)">
    <circle cx="22" cy="16" r="14" fill="#2b6cb0"/>
    <path d="M 2,48 C 2,33 11,28 22,28 C 33,28 42,33 42,48 Z" fill="#2b6cb0"/>
    <text x="22" y="66" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Portal Users</text>
    <text x="22" y="81" font-size="10.5" fill="#64748b" text-anchor="middle">(Managers, Advisors)</text>
  </g>

  <!-- Consumer 4: Security Auditor (x: 1495, y: 720) -->
  <g id="consumer-sre-auditor" transform="translate(1495, 720)">
    <circle cx="22" cy="16" r="14" fill="#2b6cb0"/>
    <path d="M 2,48 C 2,33 11,28 22,28 C 33,28 42,33 42,48 Z" fill="#2b6cb0"/>
    <text x="22" y="66" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Security Auditor</text>
    <text x="22" y="81" font-size="10.5" fill="#64748b" text-anchor="middle">(SRE Operations)</text>
  </g>


  <!-- ======================================================== -->
  <!-- CONNECTING DATA FLOW LINES (Orthogonal, Thin Blue, Clean)-->
  <!-- Matching exact line paths of media_1794750859365_eab97294-->
  <!-- ======================================================== -->
  <g id="flow-connectors" stroke="#2b6cb0" stroke-width="1.3" fill="none">

    <!-- 1. Excel-list -> Computer upload to Backblaze B2 (Top line) -->
    <path d="M 109, 90 L 800, 90 L 800, 170" marker-end="url(#arr-blue)"/>
    <text x="230" y="84" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Computer upload of statements &amp; CSV *1</text>
    <text x="270" y="99" font-size="10" fill="#64748b" stroke="none">(secure connection)</text>

    <!-- 2. Excel-list -> Manual upload to Backblaze B2 (Second line) -->
    <path d="M 109, 122 L 780, 122 L 780, 170" marker-end="url(#arr-blue)"/>
    <text x="230" y="116" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Manual upload of receipt images *1</text>
    <text x="260" y="131" font-size="10" fill="#64748b" stroke="none">(secure connection)</text>

    <!-- 3. User -> FinWeave Web Portal -->
    <path d="M 109, 222 L 340, 222" marker-end="url(#arr-blue)"/>
    <text x="145" y="216" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Cash modal &amp; profile data</text>

    <!-- 4. Market system -> PostgreSQL Database (Long line across) -->
    <path d="M 111, 355 L 485, 355 L 485, 555 L 772, 555" marker-end="url(#arr-blue)"/>
    <text x="235" y="350" font-size="11" font-weight="600" fill="#1e293b" stroke="none">API Integration *2</text>
    <text x="225" y="365" font-size="10" fill="#64748b" stroke="none">(Price Ticker Polling)</text>

    <!-- 5. FinWeave Web Portal -> Notifications down to Participants -->
    <path d="M 370, 260 L 370, 465 L 95, 465 L 95, 530" marker-end="url(#arr-blue)"/>
    <text x="175" y="460" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Notifications</text>
    <text x="160" y="475" font-size="10" fill="#64748b" stroke="none">(Email/SMS/Push OTP)</text>

    <!-- 6. Participants -> FinWeave App/Web (OCR & Cash) -->
    <path d="M 117, 575 L 340, 575" marker-end="url(#arr-blue)"/>
    <text x="140" y="570" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Supply bills &amp; entries</text>

    <!-- 7. FinWeave App/Web -> PostgreSQL Database -->
    <path d="M 404, 575 L 772, 575" marker-end="url(#arr-blue)"/>

    <!-- 8. Response Team -> Case Registration / Audit events (Into PostgreSQL) -->
    <path d="M 105, 745 L 495, 745 L 495, 605 L 772, 605" marker-end="url(#arr-blue)"/>
    <text x="220" y="740" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Registration of</text>
    <text x="205" y="755" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Audit &amp; CI Checksums</text>

    <!-- 9. Backblaze B2 -> Flowing into PostgreSQL (Cold load / Backup verify) -->
    <path d="M 800, 235 L 800, 530" marker-end="url(#arr-blue)"/>

    <!-- 10. PostgreSQL -> Hard Delete *3 -->
    <path d="M 800, 630 L 800, 705" marker-end="url(#arr-red)" stroke="#dc2626"/>

    <!-- 11. Distribution Trunk from PostgreSQL & Storage into Column 3 -->
    <!-- PostgreSQL to Trunk at x=950 -->
    <path d="M 828, 560 L 950, 560"/>

    <!-- Trunk distributes to all 4 Portals -->
    <path d="M 950, 195 L 950, 740"/>

    <!-- Branch from B2 directly to App/Web (matching reference line from Blob to App!) -->
    <path d="M 832, 195 L 1160, 195" marker-end="url(#arr-blue)"/>

    <!-- Branch 2 to AI Quantitative Advisor -->
    <path d="M 950, 405 L 1160, 405" marker-end="url(#arr-blue)"/>

    <!-- Branch 3 to Gemini LLM Consultation -->
    <path d="M 950, 590 L 1160, 590" marker-end="url(#arr-blue)"/>

    <!-- Branch 4 to Grafana Cloud -->
    <path d="M 950, 740 L 1160, 740" marker-end="url(#arr-blue)"/>

    <!-- 12. Column 3 Portals -> Far Right Consumers -->
    <!-- Col3 App/Web -> Participants (Bi-directional) -->
    <path d="M 1224, 195 L 1485, 195" marker-end="url(#arr-blue)"/>
    <text x="1280" y="188" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Read/Write</text>
    <text x="1275" y="203" font-size="11" font-weight="600" fill="#1e293b" stroke="none">own data (RLS)</text>

    <!-- AI Advisor -> Decision Maker -->
    <path d="M 1224, 405 L 1495, 405" marker-end="url(#arr-blue)"/>
    <text x="1260" y="385" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Maintain Net Worth base</text>
    <text x="1250" y="400" font-size="11" font-weight="600" fill="#1e293b" stroke="none">&amp; Monte Carlo runway *4</text>

    <!-- Gemini LLM -> Portal Users -->
    <path d="M 1224, 590 L 1495, 590" marker-end="url(#arr-blue)"/>
    <text x="1280" y="583" font-size="11" font-weight="600" fill="#1e293b" stroke="none">AI Draft Plans</text>
    <text x="1270" y="598" font-size="10" fill="#64748b" stroke="none">(Human Confirmed)</text>

    <!-- Grafana Cloud -> Security Auditor -->
    <path d="M 1224, 740 L 1495, 740" marker-end="url(#arr-blue)"/>
    <text x="1285" y="733" font-size="11" font-weight="600" fill="#1e293b" stroke="none">Audit Logs &amp;</text>
    <text x="1280" y="748" font-size="11" font-weight="600" fill="#1e293b" stroke="none">PDF reports</text>

    <!-- Flow from Delete *3 to Grafana Cloud Audit Logs -->
    <path d="M 830, 775 L 1160, 775" stroke="#dc2626" stroke-dasharray="4 3" marker-end="url(#arr-red)"/>
    <text x="965" y="770" font-size="10.5" font-weight="600" fill="#dc2626" stroke="none">Purge verification event log</text>
  </g>

</svg>
`;
}

async function renderCleanDiagram() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildCleanDataFlowSVG();
  const svgPath1 = path.join(outDir1, '04-data-architecture.svg');
  const pngPath1 = path.join(outDir1, '04-data-architecture.png');
  const svgPath2 = path.join(outDir2, '04-data-architecture.svg');
  const pngPath2 = path.join(outDir2, '04-data-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1600, height: 960 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Clean Data Flow Diagram generated successfully: ${pngPath1}`);
}

renderCleanDiagram().catch(err => {
  console.error(err);
  process.exit(1);
});
