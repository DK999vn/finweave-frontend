import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildClassicDFD() {
  const width = 1400;
  const height = 1350;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Arial', 'Segoe UI', Helvetica, sans-serif;">
  <defs>
    <!-- Classic sharp black arrowhead matching textbook reference -->
    <marker id="black-arrow" markerWidth="14" markerHeight="10" refX="12" refY="5" orient="auto">
      <path d="M0,0 L14,5 L0,10 L3,5 Z" fill="#000000"/>
    </marker>
  </defs>

  <!-- Title (Classic Academic Style) -->
  <text x="700" y="55" font-size="24" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">Figure 1. System Context Diagram (DFD Level 0) — FinWeave System</text>

  <!-- ======================================================== -->
  <!-- CENTER CIRCLE: FinWeave System                           -->
  <!-- ======================================================== -->
  <circle cx="680" cy="650" r="145" fill="#ffffff" stroke="#000000" stroke-width="4.5"/>
  <text x="680" y="635" font-size="32" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">FinWeave</text>
  <text x="680" y="675" font-size="32" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">System</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITY 1: User (Top-Left)                       -->
  <!-- ======================================================== -->
  <rect x="80" y="110" width="280" height="200" fill="#ffffff" stroke="#000000" stroke-width="4"/>
  <text x="220" y="210" font-size="36" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">User</text>
  <text x="220" y="250" font-size="18" font-style="italic" fill="#444444" text-anchor="middle">(Người dùng cá nhân)</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITY 2: Banking & E-Wallets (Top-Right)       -->
  <!-- ======================================================== -->
  <rect x="1020" y="110" width="300" height="200" fill="#ffffff" stroke="#000000" stroke-width="4"/>
  <text x="1170" y="195" font-size="30" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">Banking &amp;</text>
  <text x="1170" y="235" font-size="30" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">E-Wallets</text>
  <text x="1170" y="270" font-size="16" font-style="italic" fill="#444444" text-anchor="middle">(TPBank, VCB, ZaloPay, MoMo)</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITY 3: Financial Market Feeds (Middle-Right) -->
  <!-- ======================================================== -->
  <rect x="1020" y="550" width="300" height="200" fill="#ffffff" stroke="#000000" stroke-width="4"/>
  <text x="1170" y="635" font-size="28" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">Financial Market</text>
  <text x="1170" y="675" font-size="28" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">Data Feeds</text>
  <text x="1170" y="710" font-size="16" font-style="italic" fill="#444444" text-anchor="middle">(Gold SJC, VN30, Spot FX)</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITY 4: AI Service (Google Gemini) (Bottom-Right) -->
  <!-- ======================================================== -->
  <rect x="980" y="990" width="340" height="200" fill="#ffffff" stroke="#000000" stroke-width="4"/>
  <text x="1150" y="1075" font-size="30" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">AI Service</text>
  <text x="1150" y="1115" font-size="22" font-style="italic" fill="#000000" text-anchor="middle">(Google Gemini API)</text>
  <text x="1150" y="1150" font-size="16" font-style="italic" fill="#444444" text-anchor="middle">(Tư vấn tài chính ngôn ngữ)</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITY 5: Cloud Storage & Backup (Bottom)       -->
  <!-- ======================================================== -->
  <rect x="510" y="1060" width="340" height="190" fill="#ffffff" stroke="#000000" stroke-width="4"/>
  <text x="680" y="1140" font-size="28" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">Cloud Storage</text>
  <text x="680" y="1175" font-size="28" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">&amp; Backup</text>
  <text x="680" y="1210" font-size="16" font-style="italic" fill="#444444" text-anchor="middle">(Backblaze B2 / Cloudflare D1)</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITY 6: Email Service (Bottom-Left)            -->
  <!-- ======================================================== -->
  <rect x="80" y="850" width="290" height="190" fill="#ffffff" stroke="#000000" stroke-width="4"/>
  <text x="225" y="930" font-size="28" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">Email Service</text>
  <text x="225" y="965" font-size="20" font-style="italic" fill="#000000" text-anchor="middle">(Resend API / Mail)</text>
  <text x="225" y="1000" font-size="16" font-style="italic" fill="#444444" text-anchor="middle">(Phát mã OTP xác thực)</text>


  <!-- ======================================================== -->
  <!-- CURVED DATA FLOW ARROWS & CLEAN LABELS                   -->
  <!-- ======================================================== -->

  <!-- Flow 1: System -> User (Financial Reports) -->
  <!-- Originates from top of circle, curves up and left into right of User box -->
  <path d="M640, 510 Q580, 240 370, 180" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="460" y="260" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(-30, 460, 260)">Financial Reports</text>

  <!-- Flow 2: User -> System (Receipt Screenshots) -->
  <!-- Exits bottom-right of User box, curves into upper-left of circle -->
  <path d="M360, 270 Q490, 360 580, 535" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="430" y="380" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(35, 430, 380)">Receipt Screenshots</text>

  <!-- Flow 3: User -> System (Cash Transactions & Count) -->
  <!-- Exits bottom of User box, loops down and curves into left of circle -->
  <path d="M280, 315 Q360, 500 540, 610" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="350" y="475" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(40, 350, 475)">Cash Entries &amp; Count</text>

  <!-- Flow 4: System -> User (Advice & Safety Alerts) -->
  <!-- Exits left of circle, curves out and up into bottom-left of User box -->
  <path d="M535, 660 Q340, 660 170, 320" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="250" y="580" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(-65, 250, 580)">Runway &amp; Spending Advice</text>


  <!-- Flow 5: Banking & E-Wallets -> System (Statements & Image Evidence) -->
  <!-- Exits bottom-left of Banking box, curves into top-right of circle -->
  <path d="M1020, 270 Q830, 380 755, 520" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="830" y="415" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(-35, 830, 415)">Bank Statements &amp; Images</text>


  <!-- Flow 6: Market Data Feeds -> System (Price Tickers) -->
  <!-- Exits left of Market box directly into right of circle -->
  <path d="M1020, 650 L835, 650" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="930" y="630" font-size="18" font-weight="bold" font-style="italic" fill="#000000" text-anchor="middle">Gold &amp; Stock Quotes</text>


  <!-- Flow 7: System -> AI Service (Anonymized Context & Queries) -->
  <!-- Exits bottom-right of circle, curves down into top-left of AI Service box -->
  <path d="M800, 725 Q930, 830 1020, 990" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="965" y="845" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(48, 965, 845)">Anonymized Prompts</text>

  <!-- Flow 8: AI Service -> System (Insights & Plan Drafts) -->
  <!-- Exits left of AI Service box, curves into bottom of circle -->
  <path d="M980, 1070 Q840, 990 755, 785" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="815" y="970" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(-45, 815, 970)">AI Insights &amp; Plan Drafts</text>


  <!-- Flow 9: System -> Cloud Storage (Encrypted Backups) -->
  <!-- Exits bottom of circle straight down into top of Cloud Storage box -->
  <path d="M680, 795 L680, 1050" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="490" y="930" font-size="18" font-weight="bold" font-style="italic" fill="#000000">Encrypted Backups (AES-256)</text>


  <!-- Flow 10: System -> Email Service (OTP Codes) -->
  <!-- Exits lower-left of circle, curves down into top-right of Email box -->
  <path d="M555, 745 Q440, 845 375, 905" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="385" y="825" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(-30, 385, 825)">One-Time Passwords (OTP)</text>

  <!-- Flow 11: Email Service -> User (OTP Delivery) -->
  <!-- Exits top of Email box, curves up along left side into bottom of User box -->
  <path d="M150, 850 Q50, 580 130, 315" fill="none" stroke="#000000" stroke-width="3.5" marker-end="url(#black-arrow)"/>
  <text x="40" y="580" font-size="18" font-weight="bold" font-style="italic" fill="#000000" transform="rotate(-90, 40, 580)">OTP Delivery</text>

</svg>
`;
}

async function renderClassic() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildClassicDFD();
  const svgPath1 = path.join(outDir1, '01-system-context-diagram.svg');
  const pngPath1 = path.join(outDir1, '01-system-context-diagram.png');
  const svgPath2 = path.join(outDir2, '01-system-context-diagram.svg');
  const pngPath2 = path.join(outDir2, '01-system-context-diagram.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1400, height: 1350 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Perfect Classic DFD generated successfully at: ${pngPath1}`);
}

renderClassic().catch(err => {
  console.error(err);
  process.exit(1);
});
