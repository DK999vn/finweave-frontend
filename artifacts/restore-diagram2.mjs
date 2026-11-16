import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

// Import buildDiagram2 source
const allContent = fs.readFileSync(path.join(__dirname, 'generate-all-diagrams.mjs'), 'utf8');
const startIdx = allContent.indexOf('function buildDiagram2() {');
const endIdx = allContent.indexOf('// DIAGRAM 3:', startIdx);
const diagram2Code = allContent.substring(startIdx, endIdx);

// Execute function
const fn = new Function(`${diagram2Code}; return buildDiagram2();`);
const svg = fn();

async function restore() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svgPath1 = path.join(outDir1, '02-web-application-architecture.svg');
  const pngPath1 = path.join(outDir1, '02-web-application-architecture.png');
  const svgPath2 = path.join(outDir2, '02-web-application-architecture.svg');
  const pngPath2 = path.join(outDir2, '02-web-application-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1800, height: 1350 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f8fafc;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Diagram 2 restored successfully: ${pngPath1}`);
}

restore().catch(err => {
  console.error(err);
  process.exit(1);
});
