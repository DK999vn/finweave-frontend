import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildAzureStyleWebAppArch() {
  const width = 820;
  const height = 720;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arrow-gray" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
      <path d="M0,0.5 L6,3 L0,5.5 Z" fill="#555555"/>
    </marker>
    <marker id="arrow-darkgray" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
      <path d="M0,0.5 L6,3 L0,5.5 Z" fill="#707070"/>
    </marker>
  </defs>

  <!-- ======================================================== -->
  <!-- 1. OUTER DASHED RECTANGLE: AZURE RESOURCE GROUP          -->
  <!-- ======================================================== -->
  <rect x="280" y="20" width="515" height="645" fill="none" stroke="#0078d4" stroke-width="1.8" stroke-dasharray="8 6"/>

  <!-- Resource Group Icon & Label at bottom-right corner -->
  <g transform="translate(775, 638)">
    <!-- 3D Cube Icon -->
    <path d="M0, 14 L18, 24 L36, 14 L18, 4 Z" fill="#0078d4"/>
    <path d="M0, 14 L18, 24 L18, 42 L0, 32 Z" fill="#005a9e"/>
    <path d="M36, 14 L18, 24 L18, 42 L36, 32 Z" fill="#106ebe"/>
    <text x="18" y="55" font-size="12" font-weight="600" fill="#0078d4" text-anchor="middle">Resource</text>
    <text x="18" y="69" font-size="12" font-weight="600" fill="#0078d4" text-anchor="middle">group</text>
  </g>


  <!-- ======================================================== -->
  <!-- 2. COMPONENT 1 (LEFT): APP SERVICE PLAN & APP            -->
  <!-- ======================================================== -->
  <g transform="translate(300, 40)">
    <rect width="245" height="605" fill="#ffffff" stroke="#7f7f7f" stroke-width="1.2"/>
    <text x="122" y="30" font-size="16" font-weight="600" fill="#0078d4" text-anchor="middle">App Service Plan</text>

    <!-- Instances Box with 3 Blue Globe Icons -->
    <g transform="translate(20, 46)">
      <rect width="205" height="64" fill="#ffffff" stroke="#b0b0b0" stroke-width="1.2"/>
      
      <!-- Globe 1 -->
      <g transform="translate(18, 8)">
        <circle cx="24" cy="24" r="21" fill="none" stroke="#0078d4" stroke-width="1.8"/>
        <ellipse cx="24" cy="24" rx="21" ry="9" fill="none" stroke="#0078d4" stroke-width="1.4"/>
        <ellipse cx="24" cy="24" rx="9" ry="21" fill="none" stroke="#0078d4" stroke-width="1.4"/>
      </g>
      <!-- Globe 2 -->
      <g transform="translate(78, 8)">
        <circle cx="24" cy="24" r="21" fill="none" stroke="#0078d4" stroke-width="1.8"/>
        <ellipse cx="24" cy="24" rx="21" ry="9" fill="none" stroke="#0078d4" stroke-width="1.4"/>
        <ellipse cx="24" cy="24" rx="9" ry="21" fill="none" stroke="#0078d4" stroke-width="1.4"/>
      </g>
      <!-- Globe 3 -->
      <g transform="translate(138, 8)">
        <circle cx="24" cy="24" r="21" fill="none" stroke="#0078d4" stroke-width="1.8"/>
        <ellipse cx="24" cy="24" rx="21" ry="9" fill="none" stroke="#0078d4" stroke-width="1.4"/>
        <ellipse cx="24" cy="24" rx="9" ry="21" fill="none" stroke="#0078d4" stroke-width="1.4"/>
      </g>
    </g>
    <text x="122" y="128" font-size="14" fill="#222222" text-anchor="middle">Instances</text>

    <!-- App Service app Icon -->
    <g transform="translate(90, 139)">
      <circle cx="32" cy="32" r="29" fill="none" stroke="#0078d4" stroke-width="2.5"/>
      <ellipse cx="32" cy="32" rx="29" ry="12" fill="none" stroke="#0078d4" stroke-width="1.8"/>
      <ellipse cx="32" cy="32" rx="12" ry="29" fill="none" stroke="#0078d4" stroke-width="1.8"/>
    </g>
    <text x="122" y="222" font-size="15" font-weight="600" fill="#0078d4" text-anchor="middle">App Service app</text>

    <!-- Deployment Slots Group -->
    <g transform="translate(20, 280)">
      <!-- Outer container for deployment slots -->
      <rect x="0" y="0" width="205" height="245" fill="#ffffff" stroke="#b0b0b0" stroke-width="1.2"/>

      <!-- Slot 1: Last-known good -->
      <rect x="18" y="20" width="169" height="38" fill="#fdf5e6" stroke="#cfc3ad" stroke-width="1.5"/>
      <text x="102" y="44" font-size="13" font-weight="600" fill="#222222" text-anchor="middle">last-known good</text>

      <!-- Up Arrow -->
      <line x1="102" y1="88" x2="102" y2="64" stroke="#888888" stroke-width="1.8" marker-end="url(#arrow-darkgray)"/>

      <!-- Slot 2: Production -->
      <rect x="18" y="94" width="169" height="38" fill="#fdf5e6" stroke="#cfc3ad" stroke-width="1.5"/>
      <text x="102" y="118" font-size="13" font-weight="600" fill="#222222" text-anchor="middle">production</text>

      <!-- Up Arrow -->
      <line x1="102" y1="162" x2="102" y2="138" stroke="#888888" stroke-width="1.8" marker-end="url(#arrow-darkgray)"/>

      <!-- Slot 3: Staging -->
      <rect x="18" y="168" width="169" height="38" fill="#fdf5e6" stroke="#cfc3ad" stroke-width="1.5"/>
      <text x="102" y="192" font-size="13" font-weight="600" fill="#222222" text-anchor="middle">staging</text>

      <text x="102" y="230" font-size="13" fill="#222222" text-anchor="middle">Deployment slots</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 3. COMPONENT 2 (TOP-RIGHT): AZURE SQL DATABASE           -->
  <!-- ======================================================== -->
  <g transform="translate(565, 40)">
    <rect width="215" height="270" fill="#ffffff" stroke="#7f7f7f" stroke-width="1.2"/>
    <text x="107" y="28" font-size="16" font-weight="600" fill="#0078d4" text-anchor="middle">Azure SQL Database</text>

    <!-- Logical Server Inner Box -->
    <rect x="15" y="48" width="185" height="204" fill="#ffffff" stroke="#b0b0b0" stroke-width="1.2"/>

    <!-- Logical Server SQL Gear Icon -->
    <g transform="translate(79, 64)">
      <path d="M8,4 C8,1.8 22,1.8 22,4 L22,22 C22,24.2 8,24.2 8,22 Z" fill="#0078d4"/>
      <ellipse cx="15" cy="4" rx="7" ry="2.5" fill="#005a9e"/>
      <ellipse cx="15" cy="22" rx="7" ry="2.5" fill="#0078d4"/>
      <text x="15" y="15" font-size="7" font-weight="bold" fill="#ffffff" text-anchor="middle">SQL</text>
      <!-- Gear icon overlay -->
      <circle cx="23" cy="21" r="5" fill="#707070"/>
      <circle cx="23" cy="21" r="2.2" fill="#ffffff"/>
    </g>
    <text x="107" y="106" font-size="13" font-weight="600" fill="#0078d4" text-anchor="middle">logical server</text>

    <!-- Database 1: SQL Database with Cloud symbol -->
    <g transform="translate(28, 126)">
      <path d="M8,6 C8,2.5 28,2.5 28,6 L28,30 C28,33.5 8,33.5 8,30 Z" fill="#0078d4"/>
      <ellipse cx="18" cy="6" rx="10" ry="3.5" fill="#005a9e"/>
      <ellipse cx="18" cy="30" rx="10" ry="3.5" fill="#0078d4"/>
      <text x="18" y="20" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="middle">SQL</text>
      <!-- Cloud symbol overlay -->
      <path d="M12,28 C10,28 9,26.5 10,25 C9.5,23.5 11,22 13,22 C14,20.5 17,20.5 18,22 C20,21.5 22,23 21.5,25 C22.5,26 21.5,28 20,28 Z" fill="#ffffff" stroke="#0078d4" stroke-width="0.8"/>
      <text x="18" y="47" font-size="12" font-weight="600" fill="#0078d4" text-anchor="middle">database</text>
    </g>

    <!-- Database 2: SQL Database with Cloud symbol -->
    <g transform="translate(122, 126)">
      <path d="M8,6 C8,2.5 28,2.5 28,6 L28,30 C28,33.5 8,33.5 8,30 Z" fill="#0078d4"/>
      <ellipse cx="18" cy="6" rx="10" ry="3.5" fill="#005a9e"/>
      <ellipse cx="18" cy="30" rx="10" ry="3.5" fill="#0078d4"/>
      <text x="18" y="20" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="middle">SQL</text>
      <!-- Cloud symbol overlay -->
      <path d="M12,28 C10,28 9,26.5 10,25 C9.5,23.5 11,22 13,22 C14,20.5 17,20.5 18,22 C20,21.5 22,23 21.5,25 C22.5,26 21.5,28 20,28 Z" fill="#ffffff" stroke="#0078d4" stroke-width="0.8"/>
      <text x="18" y="47" font-size="12" font-weight="600" fill="#0078d4" text-anchor="middle">database</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 4. COMPONENT 3 (BOTTOM-RIGHT): STORAGE ACCOUNT           -->
  <!-- ======================================================== -->
  <g transform="translate(565, 330)">
    <rect width="215" height="255" fill="#ffffff" stroke="#7f7f7f" stroke-width="1.2"/>

    <!-- Storage Account Table/Grid Icon with Hexagon -->
    <g transform="translate(88, 14)">
      <rect x="0" y="0" width="28" height="22" rx="2" fill="#0078d4"/>
      <line x1="9" y1="0" x2="9" y2="22" stroke="#ffffff" stroke-width="1.4"/>
      <line x1="19" y1="0" x2="19" y2="22" stroke="#ffffff" stroke-width="1.4"/>
      <line x1="0" y1="7" x2="28" y2="7" stroke="#ffffff" stroke-width="1.4"/>
      <line x1="0" y1="15" x2="28" y2="15" stroke="#ffffff" stroke-width="1.4"/>
      <!-- Blue Hexagon Badge -->
      <polygon points="32,15 39,11 39,21 32,25 25,21 25,11" fill="#005a9e"/>
    </g>
    <text x="107" y="52" font-size="16" font-weight="600" fill="#0078d4" text-anchor="middle">Storage account</text>

    <!-- Blob Container Inner Box -->
    <rect x="15" y="65" width="185" height="172" fill="#ffffff" stroke="#b0b0b0" stroke-width="1.2"/>
    <text x="107" y="90" font-size="13" fill="#222222" text-anchor="middle">Blob container</text>

    <!-- File Icon 1: App Logs -->
    <g transform="translate(36, 108)">
      <rect x="0" y="0" width="34" height="44" rx="2" fill="#ffffff" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="9" x2="28" y2="9" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="17" x2="28" y2="17" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="25" x2="28" y2="25" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="33" x2="20" y2="33" stroke="#555555" stroke-width="1.4"/>
      <text x="17" y="60" font-size="12" font-style="italic" fill="#222222" text-anchor="middle">app logs</text>
    </g>

    <!-- File Icon 2: Web Server Logs -->
    <g transform="translate(122, 108)">
      <rect x="0" y="0" width="34" height="44" rx="2" fill="#ffffff" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="9" x2="28" y2="9" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="17" x2="28" y2="17" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="25" x2="28" y2="25" stroke="#555555" stroke-width="1.4"/>
      <line x1="6" y1="33" x2="20" y2="33" stroke="#555555" stroke-width="1.4"/>
      <text x="17" y="60" font-size="12" font-style="italic" fill="#222222" text-anchor="middle">web server</text>
      <text x="17" y="74" font-size="12" font-style="italic" fill="#222222" text-anchor="middle">logs</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- 5. ACTORS & ICONS ON THE LEFT (RENDERED ON TOP)          -->
  <!-- ======================================================== -->

  <!-- Azure Active Directory Diamond Icon -->
  <g transform="translate(68, 185)">
    <polygon points="26,0 52,26 26,52 0,26" fill="#0078d4"/>
    <!-- Radiating inner design -->
    <circle cx="26" cy="26" r="6.5" fill="#ffffff"/>
    <line x1="26" y1="8" x2="26" y2="44" stroke="#ffffff" stroke-width="2.2"/>
    <line x1="8" y1="26" x2="44" y2="26" stroke="#ffffff" stroke-width="2.2"/>
    <circle cx="13" cy="26" r="2.5" fill="#ffffff"/>
    <circle cx="39" cy="26" r="2.5" fill="#ffffff"/>
    <circle cx="26" cy="13" r="2.5" fill="#ffffff"/>
    <circle cx="26" cy="39" r="2.5" fill="#ffffff"/>

    <text x="26" y="70" font-size="13" font-weight="600" fill="#0078d4" text-anchor="middle">Azure Active</text>
    <text x="26" y="85" font-size="13" font-weight="600" fill="#0078d4" text-anchor="middle">Directory</text>
  </g>

  <!-- End User Stick Figure -->
  <g transform="translate(22, 380)">
    <circle cx="11" cy="9" r="6.5" fill="none" stroke="#222222" stroke-width="1.8"/>
    <path d="M4, 23 C4, 18 18, 18 18, 23 L18, 44 L14, 44 L14, 57 L8, 57 L8, 44 L4, 44 Z" fill="none" stroke="#222222" stroke-width="1.8"/>
  </g>

  <!-- Developer / QA Figure -->
  <g transform="translate(75, 478)">
    <circle cx="11" cy="9" r="6.5" fill="none" stroke="#222222" stroke-width="1.8"/>
    <path d="M4, 23 C4, 18 18, 18 18, 23 L18, 44 L14, 44 L14, 57 L8, 57 L8, 44 L4, 44 Z" fill="none" stroke="#222222" stroke-width="1.8"/>
  </g>

  <!-- Source Control (GitHub Git Branch Diamond Icon) -->
  <g transform="translate(155, 620)">
    <polygon points="26,0 52,26 26,52 0,26" fill="#0078d4"/>
    <!-- Git Branch icon -->
    <circle cx="17" cy="20" r="3.5" fill="#ffffff"/>
    <circle cx="34" cy="16" r="3.5" fill="#ffffff"/>
    <circle cx="17" cy="34" r="3.5" fill="#ffffff"/>
    <path d="M17, 20 L17, 34" stroke="#ffffff" stroke-width="2.5"/>
    <path d="M17, 28 C26, 28 26, 20 34, 16" fill="none" stroke="#ffffff" stroke-width="2.5"/>

    <text x="26" y="70" font-size="14" font-weight="600" fill="#0078d4" text-anchor="middle">Source control</text>
  </g>


  <!-- ======================================================== -->
  <!-- 6. CONNECTIONS & FLOWS (RENDERED ON TOP OF BOXES)        -->
  <!-- ======================================================== -->

  <!-- Flow 1: User authenticate -> Azure Active Directory -->
  <path d="M38, 380 Q65, 320 85, 275" fill="none" stroke="#555555" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arrow-gray)"/>
  <text x="44" y="325" font-size="13" font-style="italic" fill="#222222">authenticate</text>

  <!-- Flow 2: Azure AD access token -> App Service app (Straight horizontal directly to globe icon) -->
  <line x1="125" y1="211" x2="390" y2="211" stroke="#555555" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arrow-gray)"/>
  <text x="185" y="202" font-size="13" font-style="italic" fill="#222222">access token</text>

  <!-- Flow 3: User IP address -> production slot (Reaches left edge of beige production slot at x=338) -->
  <line x1="42" y1="418" x2="190" y2="418" stroke="#999999" stroke-width="1.4"/>
  <circle cx="190" cy="418" r="4.5" fill="#0078d4"/>
  <text x="135" y="400" font-size="13" fill="#222222">IP address</text>
  <line x1="190" y1="418" x2="338" y2="418" stroke="#0078d4" stroke-width="3"/>

  <!-- Flow 4: Developer validate deployment -> staging slot (Reaches left edge of beige staging slot at x=338) -->
  <line x1="95" y1="514" x2="190" y2="514" stroke="#999999" stroke-width="1.4"/>
  <circle cx="190" cy="514" r="4.5" fill="#0078d4"/>
  <text x="120" y="552" font-size="13" font-style="italic" fill="#222222">validate</text>
  <text x="105" y="568" font-size="13" font-style="italic" fill="#222222">deployment</text>
  <line x1="190" y1="514" x2="338" y2="514" stroke="#0078d4" stroke-width="3"/>

  <!-- Flow 5: Source control deploy -> staging slot -->
  <path d="M210, 620 Q265, 570 338, 514" fill="none" stroke="#555555" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arrow-gray)"/>
  <text x="260" y="580" font-size="13" font-style="italic" fill="#222222">deploy</text>

</svg>
`;
}

async function renderAzureStyle() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildAzureStyleWebAppArch();
  const svgPath1 = path.join(outDir1, '02-web-application-architecture.svg');
  const pngPath1 = path.join(outDir1, '02-web-application-architecture.png');
  const svgPath2 = path.join(outDir2, '02-web-application-architecture.svg');
  const pngPath2 = path.join(outDir2, '02-web-application-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 820, height: 720 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Azure-style Web Application Architecture generated successfully at: ${pngPath1}`);
}

renderAzureStyle().catch(err => {
  console.error(err);
  process.exit(1);
});
