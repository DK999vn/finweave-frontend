import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildFinWeaveWebAppArch() {
  const width = 880;
  const height = 750;

  // FinWeave Palette: Deep Emerald (#065f46), Forest (#047857), Mint (#10b981), Slate (#1e293b, #475569)
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arrow-slate" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
      <path d="M0,0.5 L6,3 L0,5.5 Z" fill="#475569"/>
    </marker>
    <marker id="arrow-emerald" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
      <path d="M0,0.5 L6,3 L0,5.5 Z" fill="#047857"/>
    </marker>
    <marker id="arrow-darkgray" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
      <path d="M0,0.5 L6,3 L0,5.5 Z" fill="#64748b"/>
    </marker>
  </defs>

  <!-- ======================================================== -->
  <!-- 1. OUTER DASHED RECTANGLE: FINWEAVE PRODUCTION STACK     -->
  <!-- ======================================================== -->
  <rect x="290" y="22" width="565" height="675" fill="none" stroke="#059669" stroke-width="2" stroke-dasharray="8 6"/>

  <!-- Production Stack Badge (Bottom-Right) -->
  <g transform="translate(805, 650)">
    <!-- FinWeave Leaf / Shield Badge -->
    <path d="M0, 16 L22, 28 L44, 16 L22, 4 Z" fill="#059669"/>
    <path d="M0, 16 L22, 28 L22, 48 L0, 36 Z" fill="#065f46"/>
    <path d="M44, 16 L22, 28 L22, 48 L44, 36 Z" fill="#10b981"/>
    <text x="22" y="62" font-size="12" font-weight="700" fill="#065f46" text-anchor="middle">FinWeave</text>
    <text x="22" y="76" font-size="11" font-weight="600" fill="#059669" text-anchor="middle">Stack $0</text>
  </g>


  <!-- ======================================================== -->
  <!-- 2. BOX 1 (LEFT): FASTIFY BACKEND RUNTIME & SLOTS         -->
  <!-- ======================================================== -->
  <g transform="translate(310, 42)">
    <rect width="265" height="635" fill="#ffffff" stroke="#64748b" stroke-width="1.3"/>
    
    <!-- Title -->
    <text x="132" y="28" font-size="16" font-weight="700" fill="#065f46" text-anchor="middle">Fastify Backend Runtime</text>
    <text x="132" y="44" font-size="11" font-style="italic" fill="#64748b" text-anchor="middle">(Node.js 24 ESM Modular Monolith)</text>

    <!-- Sub-box: Worker Instances -->
    <g transform="translate(18, 54)">
      <rect width="229" height="70" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
      
      <!-- Worker Icons (4 circles with icons) -->
      <!-- W1: Ingestion -->
      <g transform="translate(15, 8)">
        <circle cx="18" cy="18" r="16" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <path d="M12,18 L16,22 L24,14" fill="none" stroke="#059669" stroke-width="2"/>
        <text x="18" y="44" font-size="9" font-weight="600" fill="#065f46" text-anchor="middle">ingest</text>
      </g>
      <!-- W2: Market -->
      <g transform="translate(68, 8)">
        <circle cx="18" cy="18" r="16" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <path d="M11,22 L16,16 L20,19 L25,13" fill="none" stroke="#059669" stroke-width="2"/>
        <text x="18" y="44" font-size="9" font-weight="600" fill="#065f46" text-anchor="middle">market</text>
      </g>
      <!-- W3: Forecast -->
      <g transform="translate(121, 8)">
        <circle cx="18" cy="18" r="16" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <circle cx="18" cy="18" r="6" fill="none" stroke="#059669" stroke-width="1.8"/>
        <text x="18" y="44" font-size="9" font-weight="600" fill="#065f46" text-anchor="middle">forecast</text>
      </g>
      <!-- W4: Retention -->
      <g transform="translate(174, 8)">
        <circle cx="18" cy="18" r="16" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <path d="M14,14 L22,22 M22,14 L14,22" stroke="#059669" stroke-width="1.8"/>
        <text x="18" y="44" font-size="9" font-weight="600" fill="#065f46" text-anchor="middle">cleanup</text>
      </g>
    </g>
    <text x="132" y="140" font-size="12" font-weight="600" fill="#334155" text-anchor="middle">Worker Dispatch Instances</text>
    <text x="132" y="154" font-size="10" font-style="italic" fill="#64748b" text-anchor="middle">(Lease lock &amp; Heartbeat in fw_control)</text>

    <!-- Main Fastify API Core Icon -->
    <g transform="translate(98, 175)">
      <circle cx="34" cy="34" r="30" fill="#ecfdf5" stroke="#059669" stroke-width="2.5"/>
      <!-- Fastify lightning / bolt symbol -->
      <path d="M38, 16 L24, 34 L33, 34 L28, 52 L44, 32 L34, 32 Z" fill="#059669"/>
    </g>
    <text x="132" y="254" font-size="15" font-weight="700" fill="#065f46" text-anchor="middle">Fastify API Core</text>
    <text x="132" y="269" font-size="11" font-style="italic" fill="#64748b" text-anchor="middle">(Modular Monolith / REST API)</text>

    <!-- Deployment Slots Container -->
    <g transform="translate(18, 290)">
      <rect x="0" y="0" width="229" height="280" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>

      <!-- Slot 1: last-known good (Rollback Release) -->
      <rect x="18" y="20" width="193" height="44" rx="3" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.5"/>
      <text x="114" y="40" font-size="13" font-weight="700" fill="#92400e" text-anchor="middle">last-known good</text>
      <text x="114" y="55" font-size="10" fill="#b45309" text-anchor="middle">Sealed Backup &amp; Rollback Release</text>

      <!-- Up Arrow -->
      <line x1="114" y1="94" x2="114" y2="70" stroke="#64748b" stroke-width="1.8" marker-end="url(#arrow-darkgray)"/>

      <!-- Slot 2: production (Live Traffic) -->
      <rect x="18" y="100" width="193" height="46" rx="3" fill="#ecfdf5" stroke="#059669" stroke-width="2"/>
      <text x="114" y="122" font-size="14" font-weight="800" fill="#065f46" text-anchor="middle">production</text>
      <text x="114" y="137" font-size="10" font-weight="600" fill="#047857" text-anchor="middle">Live User Traffic (Cloudflare Pages)</text>

      <!-- Up Arrow -->
      <line x1="114" y1="178" x2="114" y2="152" stroke="#64748b" stroke-width="1.8" marker-end="url(#arrow-darkgray)"/>

      <!-- Slot 3: staging (CI/CD Deployment Target) -->
      <rect x="18" y="184" width="193" height="46" rx="3" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.5"/>
      <text x="114" y="204" font-size="13" font-weight="700" fill="#334155" text-anchor="middle">staging</text>
      <text x="114" y="220" font-size="10" fill="#475569" text-anchor="middle">verify-pins &amp; Schema Checks</text>

      <text x="114" y="255" font-size="13" font-weight="600" fill="#1e293b" text-anchor="middle">Deployment Slots &amp; Promotion</text>
      <text x="114" y="269" font-size="10" font-style="italic" fill="#64748b" text-anchor="middle">(Zero-Downtime Blue/Green Gate)</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 3. BOX 2 (TOP-RIGHT): POSTGRESQL 16 DATABASE             -->
  <!-- ======================================================== -->
  <g transform="translate(595, 42)">
    <rect width="240" height="310" fill="#ffffff" stroke="#64748b" stroke-width="1.3"/>
    
    <!-- Title -->
    <text x="120" y="28" font-size="16" font-weight="700" fill="#065f46" text-anchor="middle">PostgreSQL 16 Database</text>
    <text x="120" y="44" font-size="11" font-style="italic" fill="#64748b" text-anchor="middle">(Neon Serverless / Local PG 16)</text>

    <!-- Logical Server Inner Box (RLS Kernel) -->
    <rect x="16" y="54" width="208" height="240" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>

    <!-- DB Server Icon (Postgres Cylinder with Key) -->
    <g transform="translate(94, 66)">
      <path d="M10,4 C10,1.8 28,1.8 28,4 L28,26 C28,28.2 10,28.2 10,26 Z" fill="#336791"/>
      <ellipse cx="19" cy="4" rx="9" ry="3" fill="#244b6b"/>
      <ellipse cx="19" cy="26" rx="9" ry="3" fill="#336791"/>
      <text x="19" y="17" font-size="8" font-weight="bold" fill="#ffffff" text-anchor="middle">PG</text>
      <!-- Key/Shield Overlay -->
      <circle cx="28" cy="25" r="5.5" fill="#059669"/>
      <circle cx="28" cy="25" r="2.5" fill="#ffffff"/>
    </g>
    <text x="120" y="115" font-size="13" font-weight="700" fill="#0f172a" text-anchor="middle">Logical Database Server</text>
    <text x="120" y="130" font-size="10" font-style="italic" fill="#047857" text-anchor="middle">(Row-Level Security &amp; Connection Pool)</text>

    <!-- Database Schema 1: Core Ledger (public) -->
    <g transform="translate(30, 142)">
      <path d="M8,6 C8,2.5 32,2.5 32,6 L32,32 C32,35.5 8,35.5 8,32 Z" fill="#059669"/>
      <ellipse cx="20" cy="6" rx="12" ry="4" fill="#065f46"/>
      <ellipse cx="20" cy="32" rx="12" ry="4" fill="#059669"/>
      <text x="20" y="21" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="middle">SQL</text>
      <text x="20" y="49" font-size="12" font-weight="700" fill="#065f46" text-anchor="middle">Core Ledger</text>
      <text x="20" y="63" font-size="10" font-style="italic" fill="#475569" text-anchor="middle">(schema: public)</text>
      <text x="20" y="76" font-size="9" fill="#059669" text-anchor="middle">SHA-256 Seals</text>
    </g>

    <!-- Database Schema 2: Ops & Control (fw_control) -->
    <g transform="translate(136, 142)">
      <path d="M8,6 C8,2.5 32,2.5 32,6 L32,32 C32,35.5 8,35.5 8,32 Z" fill="#334155"/>
      <ellipse cx="20" cy="6" rx="12" ry="4" fill="#1e293b"/>
      <ellipse cx="20" cy="32" rx="12" ry="4" fill="#334155"/>
      <text x="20" y="21" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="middle">OPS</text>
      <text x="20" y="49" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">Control &amp; Ops</text>
      <text x="20" y="63" font-size="10" font-style="italic" fill="#475569" text-anchor="middle">(fw_control/ops)</text>
      <text x="20" y="76" font-size="9" fill="#64748b" text-anchor="middle">Worker Leases</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 4. BOX 3 (BOTTOM-RIGHT): STORAGE & BACKUP VAULT          -->
  <!-- ======================================================== -->
  <g transform="translate(595, 370)">
    <rect width="240" height="305" fill="#ffffff" stroke="#64748b" stroke-width="1.3"/>

    <!-- Vault Icon (Storage Bucket) -->
    <g transform="translate(102, 12)">
      <rect x="0" y="0" width="36" height="26" rx="3" fill="#059669"/>
      <line x1="12" y1="0" x2="12" y2="26" stroke="#ffffff" stroke-width="1.5"/>
      <line x1="24" y1="0" x2="24" y2="26" stroke="#ffffff" stroke-width="1.5"/>
      <line x1="0" y1="9" x2="36" y2="9" stroke="#ffffff" stroke-width="1.5"/>
      <line x1="0" y1="18" x2="36" y2="18" stroke="#ffffff" stroke-width="1.5"/>
    </g>
    <text x="120" y="54" font-size="15" font-weight="700" fill="#065f46" text-anchor="middle">Storage &amp; Backup Vault</text>
    <text x="120" y="69" font-size="11" font-style="italic" fill="#64748b" text-anchor="middle">(Backblaze B2 &amp; Cloudflare D1)</text>

    <!-- Container Inner Box -->
    <rect x="16" y="80" width="208" height="210" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
    <text x="120" y="102" font-size="12" font-weight="600" fill="#1e293b" text-anchor="middle">Encrypted Object Storage</text>
    <text x="120" y="116" font-size="10" font-style="italic" fill="#047857" text-anchor="middle">Zero-Egress via Bandwidth Alliance</text>

    <!-- File Icon 1: App & Audit Logs -->
    <g transform="translate(36, 128)">
      <rect x="0" y="0" width="38" height="48" rx="2" fill="#ffffff" stroke="#475569" stroke-width="1.5"/>
      <line x1="7" y1="10" x2="31" y2="10" stroke="#059669" stroke-width="1.5"/>
      <line x1="7" y1="18" x2="31" y2="18" stroke="#475569" stroke-width="1.4"/>
      <line x1="7" y1="26" x2="31" y2="26" stroke="#475569" stroke-width="1.4"/>
      <line x1="7" y1="34" x2="22" y2="34" stroke="#475569" stroke-width="1.4"/>
      <text x="19" y="64" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">app logs &amp;</text>
      <text x="19" y="78" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">audit trail</text>
      <text x="19" y="92" font-size="9" font-style="italic" fill="#64748b" text-anchor="middle">(NDJSON / log)</text>
    </g>

    <!-- File Icon 2: Encrypted pg_dump Backups -->
    <g transform="translate(134, 128)">
      <rect x="0" y="0" width="38" height="48" rx="2" fill="#ffffff" stroke="#475569" stroke-width="1.5"/>
      <line x1="7" y1="10" x2="31" y2="10" stroke="#f59e0b" stroke-width="1.5"/>
      <line x1="7" y1="18" x2="31" y2="18" stroke="#475569" stroke-width="1.4"/>
      <line x1="7" y1="26" x2="31" y2="26" stroke="#475569" stroke-width="1.4"/>
      <line x1="7" y1="34" x2="22" y2="34" stroke="#475569" stroke-width="1.4"/>
      <!-- Lock badge -->
      <circle cx="28" cy="38" r="5" fill="#f59e0b"/>
      <text x="19" y="64" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">pg_dump</text>
      <text x="19" y="78" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">aes256</text>
      <text x="19" y="92" font-size="9" font-style="italic" fill="#64748b" text-anchor="middle">(Encrypted drill)</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 5. ACTORS ON THE LEFT (RENDERED ON TOP)                  -->
  <!-- ======================================================== -->

  <!-- Identity Service: Passwordless Email OTP / Resend -->
  <g transform="translate(70, 185)">
    <!-- Shield / Key Icon in Forest Green -->
    <polygon points="26,0 52,26 26,52 0,26" fill="#047857"/>
    <!-- Keyhole / envelope inside -->
    <rect x="18" y="20" width="16" height="12" rx="1.5" fill="#ffffff"/>
    <path d="M18,20 L26,26 L34,20" fill="none" stroke="#047857" stroke-width="1.5"/>
    <text x="26" y="70" font-size="13" font-weight="700" fill="#065f46" text-anchor="middle">Identity Service</text>
    <text x="26" y="85" font-size="11" font-style="italic" fill="#64748b" text-anchor="middle">(Email OTP / Resend)</text>
  </g>

  <!-- End User Stick Figure -->
  <g transform="translate(26, 405)">
    <circle cx="11" cy="9" r="6.5" fill="none" stroke="#1e293b" stroke-width="1.8"/>
    <path d="M4, 23 C4, 18 18, 18 18, 23 L18, 44 L14, 44 L14, 57 L8, 57 L8, 44 L4, 44 Z" fill="none" stroke="#1e293b" stroke-width="1.8"/>
    <text x="11" y="72" font-size="11" font-weight="600" fill="#334155" text-anchor="middle">User</text>
  </g>

  <!-- Developer / QA Engineer Figure -->
  <g transform="translate(65, 508)">
    <circle cx="11" cy="9" r="6.5" fill="none" stroke="#1e293b" stroke-width="1.8"/>
    <path d="M4, 23 C4, 18 18, 18 18, 23 L18, 44 L14, 44 L14, 57 L8, 57 L8, 44 L4, 44 Z" fill="none" stroke="#1e293b" stroke-width="1.8"/>
    <text x="11" y="72" font-size="11" font-weight="600" fill="#334155" text-anchor="middle">Dev / QA</text>
  </g>

  <!-- Source Control: GitHub Repository Icon -->
  <g transform="translate(160, 630)">
    <polygon points="26,0 52,26 26,52 0,26" fill="#1e293b"/>
    <!-- Git Branch icon -->
    <circle cx="17" cy="20" r="3.5" fill="#ffffff"/>
    <circle cx="34" cy="16" r="3.5" fill="#ffffff"/>
    <circle cx="17" cy="34" r="3.5" fill="#ffffff"/>
    <path d="M17, 20 L17, 34" stroke="#ffffff" stroke-width="2.5"/>
    <path d="M17, 28 C26, 28 26, 20 34, 16" fill="none" stroke="#ffffff" stroke-width="2.5"/>

    <text x="26" y="70" font-size="13" font-weight="700" fill="#0f172a" text-anchor="middle">Source control</text>
    <text x="26" y="85" font-size="11" font-style="italic" fill="#64748b" text-anchor="middle">(GitHub Actions CI)</text>
  </g>


  <!-- ======================================================== -->
  <!-- 6. CONNECTIONS & FLOWS (ON TOP OF BOXES)                 -->
  <!-- ======================================================== -->

  <!-- Flow 1: User authenticate -> Identity Service -->
  <path d="M42, 405 Q70, 350 88, 285" fill="none" stroke="#475569" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arrow-slate)"/>
  <text x="44" y="345" font-size="12" font-style="italic" fill="#334155">authenticate (OTP)</text>

  <!-- Flow 2: Identity Service session token -> Fastify API Core (Clean horizontal line directly into Fastify green bolt icon) -->
  <line x1="125" y1="211" x2="408" y2="211" stroke="#475569" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arrow-slate)"/>
  <text x="180" y="201" font-size="12" font-style="italic" fill="#065f46">session token (Argon2id cookie)</text>

  <!-- Flow 3: User HTTPS Domain -> production slot (Enters left border at x=346) -->
  <line x1="48" y1="442" x2="195" y2="442" stroke="#94a3b8" stroke-width="1.4"/>
  <circle cx="195" cy="442" r="4.5" fill="#059669"/>
  <text x="135" y="424" font-size="12" font-weight="600" fill="#0f172a">HTTPS / Domain</text>
  <line x1="195" y1="442" x2="346" y2="442" stroke="#059669" stroke-width="3"/>

  <!-- Flow 4: Dev/QA validate deployment -> staging slot (Enters left border at x=346) -->
  <line x1="88" y1="544" x2="195" y2="544" stroke="#94a3b8" stroke-width="1.4"/>
  <circle cx="195" cy="544" r="4.5" fill="#059669"/>
  <text x="140" y="565" font-size="12" font-style="italic" fill="#334155">validate deployment</text>
  <text x="140" y="580" font-size="11" font-style="italic" fill="#475569">(verify-pins.ts)</text>
  <line x1="195" y1="544" x2="346" y2="544" stroke="#059669" stroke-width="3"/>

  <!-- Flow 5: Source control deploy -> staging slot -->
  <path d="M215, 630 Q270, 580 346, 544" fill="none" stroke="#475569" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arrow-slate)"/>
  <text x="245" y="605" font-size="12" font-style="italic" fill="#0f172a">deploy &amp; test</text>

</svg>
`;
}

async function renderFinWeaveWebAppArch() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildFinWeaveWebAppArch();
  const svgPath1 = path.join(outDir1, '02-web-application-architecture.svg');
  const pngPath1 = path.join(outDir1, '02-web-application-architecture.png');
  const svgPath2 = path.join(outDir2, '02-web-application-architecture.svg');
  const pngPath2 = path.join(outDir2, '02-web-application-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 880, height: 750 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`FinWeave Web Application Architecture generated successfully at: ${pngPath1}`);
}

renderFinWeaveWebAppArch().catch(err => {
  console.error(err);
  process.exit(1);
});
