import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwrightPkg from '../finweave-web/node_modules/@playwright/test/index.js';
const { chromium } = playwrightPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir1 = path.join(__dirname, 'diagrams');
const outDir2 = 'C:/Users/Lenovo/.gemini/antigravity/brain/64a6767f-f215-40d5-be25-2f929e8d6142/diagrams';

function buildAIEngineSVG() {
  const width = 1520;
  const height = 1165;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff; font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
  <defs>
    <!-- Arrowhead markers -->
    <marker id="arr-dark" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#1e293b"/>
    </marker>
    <marker id="arr-blue" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#2563eb"/>
    </marker>
    <marker id="arr-green" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#16a34a"/>
    </marker>

    <!-- Soft Drop Shadows -->
    <filter id="soft-shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.08"/>
    </filter>
    <filter id="card-shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.12"/>
    </filter>
  </defs>

  <!-- Clean Canvas Background -->
  <rect width="${width}" height="${height}" fill="#ffffff"/>

  <!-- ======================================================== -->
  <!-- TOP ACTORS (Application users & AI developers)           -->
  <!-- ======================================================== -->
  <!-- 1. Application users (Top Left) -->
  <g transform="translate(160, 20)" id="actor-app-users">
    <rect width="180" height="46" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
    <g transform="translate(14, 11)">
      <circle cx="10" cy="9" r="5" fill="#334155"/>
      <path d="M 2,23 C 2,17 6,15 10,15 C 14,15 18,17 18,23 Z" fill="#334155"/>
      <circle cx="21" cy="8" r="4" fill="#64748b"/>
      <path d="M 17,21 C 17,17 19,15 22,15 C 25,15 27,17 27,21 Z" fill="#64748b"/>
    </g>
    <text x="50" y="28" font-size="13" font-weight="700" fill="#1e293b">Application users</text>
  </g>

  <!-- 2. AI Developers / FinWeave Engineers (Top Center-Right) -->
  <g transform="translate(730, 20)" id="actor-developers">
    <rect width="180" height="46" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
    <g transform="translate(14, 11)">
      <circle cx="10" cy="9" r="5" fill="#334155"/>
      <path d="M 2,23 C 2,17 6,15 10,15 C 14,15 18,17 18,23 Z" fill="#334155"/>
      <circle cx="21" cy="8" r="4" fill="#64748b"/>
      <path d="M 17,21 C 17,17 19,15 22,15 C 25,15 27,17 27,21 Z" fill="#64748b"/>
    </g>
    <text x="50" y="28" font-size="13" font-weight="700" fill="#1e293b">AI developers</text>
  </g>


  <!-- ======================================================== -->
  <!-- MAIN BLUE OUTER CONTAINER: FinWeave Subsystem            -->
  <!-- Matching Google Cloud border in media_1794752206751      -->
  <!-- ======================================================== -->
  <g transform="translate(30, 95)" id="outer-container">
    <!-- Big Blue Rounded Border -->
    <rect width="1460" height="870" rx="16" fill="#ffffff" stroke="#2563eb" stroke-width="3"/>
    
    <!-- Top-Left Blue Header Tab -->
    <rect x="0" y="0" width="230" height="48" rx="14" fill="#2563eb"/>
    <rect x="0" y="20" width="230" height="28" fill="#2563eb"/>
    <rect x="0" y="0" width="30" height="48" fill="#2563eb"/>
    <text x="24" y="32" font-size="20" font-weight="900" fill="#ffffff" letter-spacing="0.5">FinWeave</text>

    <!-- Region / Environment Label -->
    <text x="25" y="76" font-size="13" font-weight="700" fill="#475569">Region</text>
    <text x="75" y="76" font-size="12" fill="#64748b">(Production Cloudflare &amp; Docker $0 Stack)</text>


    <!-- ====================================================== -->
    <!-- FRONTEND SERVICE (Cloud Run style)                     -->
    <!-- ====================================================== -->
    <g transform="translate(110, 80)" id="frontend-service">
      <rect width="230" height="66" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
      <g transform="translate(14, 14)">
        <polygon points="12,4 28,18 12,32 16,36 36,18 16,0" fill="#ea580c"/>
        <polygon points="4,8 14,18 4,28 8,32 22,18 8,4" fill="#3b82f6"/>
      </g>
      <text x="60" y="28" font-size="13.5" font-weight="800" fill="#1e293b">Frontend</text>
      <text x="60" y="46" font-size="11" fill="#64748b">React 18 SPA (Cloudflare Pages)</text>
    </g>

    <!-- Human-in-the-loop interaction loop from Frontend back to Application users -->
    <path d="M 340, 113 L 530, 113 L 530, -50 L 340, -50" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
    <text x="540" y="40" font-size="11.5" font-weight="600" fill="#1e293b">Human-in-the-loop interaction</text>
    <text x="540" y="56" font-size="10" fill="#64748b">(Xác nhận bản nháp draft_plans)</text>


    <!-- ====================================================== -->
    <!-- CENTRAL GREEN BOX: AGENTS / AI FINANCIAL ENGINE        -->
    <!-- Matching Agents box in media_1794752206751             -->
    <!-- ====================================================== -->
    <g transform="translate(20, 180)" id="agents-engine-container">
      <rect width="800" height="525" rx="8" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/>
      <text x="16" y="24" font-size="14" font-weight="900" fill="#166534">Agents</text>
      <text x="75" y="24" font-size="12" font-weight="700" fill="#15803d">(AI Financial Engine - ai-advisor.ts)</text>

      <!-- 1. Coordinator Agent (Top Center of Green Box) -->
      <g transform="translate(130, 40)" id="coordinator-agent">
        <rect width="200" height="56" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
        <g transform="translate(14, 12)">
          <polygon points="16,2 22,8 16,14 10,8" fill="#0284c7"/>
          <polygon points="8,10 14,16 8,22 2,16" fill="#0284c7"/>
          <polygon points="24,10 30,16 24,22 18,16" fill="#0284c7"/>
          <polygon points="16,18 22,24 16,30 10,24" fill="#0284c7"/>
          <circle cx="16" cy="16" r="3" fill="#ffffff"/>
        </g>
        <text x="54" y="26" font-size="13" font-weight="800" fill="#1e293b">Coordinator</text>
        <text x="54" y="42" font-size="11" fill="#64748b">Financial Orchestrator</text>
      </g>

      <!-- Step 3: Subagent invocation -->
      <line x1="230" y1="96" x2="230" y2="135" stroke="#1e293b" stroke-width="1.6"/>
      <circle cx="230" cy="116" r="10" fill="#16a34a"/>
      <text x="230" y="120" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle">3</text>
      <text x="248" y="120" font-size="11" font-weight="600" fill="#166534">Subagent invocation</text>

      <!-- Horizontal branch line to Sequence (left) and Iterative (right) -->
      <path d="M 230, 135 L 110, 135 L 110, 175" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
      <path d="M 230, 135 L 360, 135 L 360, 175" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>

      <!-- ==================================================== -->
      <!-- SUB-BOX 1: SEQUENCE (Deterministic Solvers - Tier 1) -->
      <!-- ==================================================== -->
      <g transform="translate(25, 155)" id="sequence-box">
        <rect width="180" height="235" rx="6" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.4" stroke-dasharray="4 3"/>
        <text x="12" y="18" font-size="11.5" font-weight="700" fill="#166534">Sequence</text>
        <text x="12" y="32" font-size="9.5" fill="#047857">(Deterministic Tier 1)</text>

        <!-- Subagent 1: Task-A (Savings & Runway Solver) -->
        <g transform="translate(15, 42)">
          <rect width="150" height="60" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
          <g transform="translate(10, 14)">
            <polygon points="12,2 17,7 12,12 7,7" fill="#0284c7"/>
            <polygon points="6,8 11,13 6,18 1,13" fill="#0284c7"/>
            <polygon points="18,8 23,13 18,18 13,13" fill="#0284c7"/>
            <polygon points="12,14 17,19 12,24 7,19" fill="#0284c7"/>
          </g>
          <text x="42" y="24" font-size="11.5" font-weight="800" fill="#1e293b">Task-A (Runway)</text>
          <text x="42" y="38" font-size="10" fill="#047857">ai-advisor.ts ($0)</text>
          <text x="42" y="50" font-size="9" fill="#64748b">Runway &amp; Savings</text>
        </g>

        <!-- Downward arrow between Task-A and Task-A.1 -->
        <line x1="90" y1="102" x2="90" y2="135" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>

        <!-- Subagent 2: Task-A.1 (Golden Ratio Asset Allocator) -->
        <g transform="translate(15, 135)">
          <rect width="150" height="60" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
          <g transform="translate(10, 14)">
            <polygon points="12,2 17,7 12,12 7,7" fill="#0284c7"/>
            <polygon points="6,8 11,13 6,18 1,13" fill="#0284c7"/>
            <polygon points="18,8 23,13 18,18 13,13" fill="#0284c7"/>
            <polygon points="12,14 17,19 12,24 7,19" fill="#0284c7"/>
          </g>
          <text x="42" y="24" font-size="11.5" font-weight="800" fill="#1e293b">Task-A.1 (Asset)</text>
          <text x="42" y="38" font-size="10" fill="#0284c7">Golden Ratio Alloc</text>
          <text x="42" y="50" font-size="9" fill="#64748b">Cash, Gold, VN30</text>
        </g>
      </g>

      <!-- ==================================================== -->
      <!-- SUB-BOX 2: ITERATIVE REFINEMENT (Simulation & Eval)   -->
      <!-- ==================================================== -->
      <g transform="translate(225, 155)" id="iterative-box">
        <rect width="550" height="235" rx="6" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.4" stroke-dasharray="4 3"/>
        <text x="380" y="20" font-size="12" font-weight="700" fill="#166534">Iterative refinement</text>

        <!-- Subagent 3: Task-B (Monte Carlo Simulator) -->
        <g transform="translate(25, 42)">
          <rect width="170" height="60" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
          <g transform="translate(10, 14)">
            <polygon points="12,2 17,7 12,12 7,7" fill="#0284c7"/>
            <polygon points="6,8 11,13 6,18 1,13" fill="#0284c7"/>
            <polygon points="18,8 23,13 18,18 13,13" fill="#0284c7"/>
            <polygon points="12,14 17,19 12,24 7,19" fill="#0284c7"/>
          </g>
          <text x="42" y="24" font-size="11.5" font-weight="800" fill="#1e293b">Task-B (Simulator)</text>
          <text x="42" y="38" font-size="10" fill="#b45309">Monte Carlo 10k</text>
          <text x="42" y="50" font-size="9" fill="#64748b">10,000 cashflow paths</text>
        </g>

        <!-- Downward arrow to Quality Evaluator -->
        <line x1="110" y1="102" x2="110" y2="135" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>

        <!-- Subagent 4: Quality & Invariant Evaluator -->
        <g transform="translate(25, 135)">
          <rect width="170" height="60" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
          <g transform="translate(10, 14)">
            <polygon points="12,2 17,7 12,12 7,7" fill="#0284c7"/>
            <polygon points="6,8 11,13 6,18 1,13" fill="#0284c7"/>
            <polygon points="18,8 23,13 18,18 13,13" fill="#0284c7"/>
            <polygon points="12,14 17,19 12,24 7,19" fill="#0284c7"/>
          </g>
          <text x="42" y="22" font-size="11" font-weight="800" fill="#1e293b">Quality evaluator</text>
          <text x="42" y="36" font-size="9.5" font-weight="700" fill="#059669">Invariant ΣDr = ΣCr</text>
          <text x="42" y="48" font-size="9" fill="#64748b">exact.ts Cents Check</text>
        </g>

        <!-- Subagent 5: Constraint Adjuster / Prompt Enhancer -->
        <g transform="translate(305, 88)">
          <rect width="185" height="60" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
          <g transform="translate(10, 14)">
            <polygon points="12,2 17,7 12,12 7,7" fill="#0284c7"/>
            <polygon points="6,8 11,13 6,18 1,13" fill="#0284c7"/>
            <polygon points="18,8 23,13 18,18 13,13" fill="#0284c7"/>
            <polygon points="12,14 17,19 12,24 7,19" fill="#0284c7"/>
          </g>
          <text x="42" y="22" font-size="11" font-weight="800" fill="#1e293b">Prompt enhancer</text>
          <text x="42" y="36" font-size="9.5" fill="#6d28d9">Constraint Adjuster</text>
          <text x="42" y="48" font-size="9" fill="#64748b">Grounding injection</text>
        </g>

        <!-- Rework Loop Arrows -->
        <path d="M 195, 165 L 400, 165 L 400, 148" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
        <text x="210" y="180" font-size="10.5" fill="#1e293b">If rework is required</text>

        <path d="M 400, 88 L 400, 72 L 195, 72" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
        <text x="245" y="66" font-size="10.5" fill="#1e293b">Updated prompt</text>
      </g>

      <!-- Arrows from Sequence and Iterative down to Response Generator -->
      <path d="M 115, 390 L 115, 415 L 180, 415 L 180, 440" stroke="#1e293b" stroke-width="1.5" fill="none"/>
      <path d="M 335, 390 L 335, 415 L 180, 415 L 180, 440" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
      <circle cx="180" cy="415" r="10" fill="#16a34a"/>
      <text x="180" y="419" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle">4</text>

      <!-- 6. Response Generator Subagent -->
      <g transform="translate(90, 440)" id="response-generator">
        <rect width="210" height="56" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
        <g transform="translate(14, 12)">
          <polygon points="16,2 22,8 16,14 10,8" fill="#0284c7"/>
          <polygon points="8,10 14,16 8,22 2,16" fill="#0284c7"/>
          <polygon points="24,10 30,16 24,22 18,16" fill="#0284c7"/>
          <polygon points="16,18 22,24 16,30 10,24" fill="#0284c7"/>
          <circle cx="16" cy="16" r="3" fill="#ffffff"/>
        </g>
        <text x="50" y="26" font-size="12.5" font-weight="800" fill="#1e293b">Response Generator</text>
        <text x="50" y="42" font-size="10.5" fill="#64748b">Plan Synthesizer Subagent</text>
      </g>

      <!-- Step 5: Response returning to Coordinator Agent (Clean placement on line outside card!) -->
      <circle cx="340" cy="468" r="9" fill="#16a34a"/>
      <text x="340" y="471.5" font-size="10" font-weight="bold" fill="#ffffff" text-anchor="middle">5</text>

      <!-- Response Path looping right and up to Coordinator -->
      <path d="M 300, 468 L 760, 468 L 760, 68 L 330, 68" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
      <text x="350" y="60" font-size="11" font-weight="600" fill="#166534">Response</text>
    </g>


    <!-- ====================================================== -->
    <!-- RIGHT SIDE: MODEL ARMOR & AI MODEL (GEMINI)            -->
    <!-- Matching Model Armor, AI model, Model runtime          -->
    <!-- ====================================================== -->

    <!-- ADK / Config Box (top right of green box) -->
    <g transform="translate(805, 175)">
      <rect width="60" height="40" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
      <text x="30" y="24" font-size="12" font-weight="800" fill="#1e293b" text-anchor="middle">ADK</text>
      <text x="30" y="35" font-size="9" fill="#64748b" text-anchor="middle">config.ts</text>
    </g>

    <!-- Line from AI developers down through ADK -->
    <line x1="820" y1="-50" x2="820" y2="175" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>

    <!-- Model Armor (tool-gateway.ts Sandbox) -->
    <g transform="translate(790, 310)" id="model-armor">
      <rect width="180" height="56" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
      <!-- Multi-color 4-quadrant Shield -->
      <g transform="translate(14, 11)">
        <polygon points="16,2 30,8 30,22 C 30,29 16,34 16,34 C 16,34 2,29 2,22 L 2,8 Z" fill="#ffffff" stroke="#334155" stroke-width="1.8"/>
        <path d="M 16,3 L 29,8.5 L 29,18 L 16,18 Z" fill="#ea580c"/>
        <path d="M 3,8.5 L 16,3 L 16,18 L 3,18 Z" fill="#2563eb"/>
        <path d="M 3,18 L 16,18 L 16,33 C 16,33 3,28 3,22 Z" fill="#16a34a"/>
        <path d="M 16,18 L 29,18 C 29,22 29,28 16,33 Z" fill="#eab308"/>
      </g>
      <text x="56" y="26" font-size="13" font-weight="800" fill="#1e293b">Model Armor</text>
      <text x="56" y="42" font-size="11" fill="#047857">tool-gateway.ts</text>
    </g>

    <!-- AI Model (Google Gemini 2.5 Flash Free BYO-Key) -->
    <g transform="translate(1030, 310)" id="ai-model">
      <rect width="180" height="56" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
      <g transform="translate(14, 12)">
        <polygon points="16,2 19,11 28,16 19,21 16,30 13,21 4,16 13,11" fill="#2563eb"/>
        <polygon points="16,6 18,12 24,16 18,20 16,26 14,20 8,16 14,12" fill="#38bdf8"/>
      </g>
      <text x="54" y="26" font-size="13" font-weight="800" fill="#1e293b">AI model</text>
      <text x="54" y="42" font-size="11" fill="#2563eb">(e.g., Gemini 2.5 Flash)</text>
    </g>

    <!-- Model Runtime Box (Far Right) -->
    <g transform="translate(1250, 300)" id="model-runtime">
      <text x="0" y="-10" font-size="12" font-weight="700" fill="#1e293b">Model runtime:</text>
      
      <!-- Option 1: Gemini Platform / BYO-Key -->
      <g transform="translate(0, 0)">
        <rect width="190" height="48" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
        <g transform="translate(10, 10)">
          <polygon points="14,2 17,9 24,14 17,19 14,26 11,19 4,14 11,9" fill="#7c3aed"/>
        </g>
        <text x="44" y="22" font-size="11.5" font-weight="700" fill="#1e293b">BYO-Key Free Tier</text>
        <text x="44" y="36" font-size="9.5" fill="#64748b">Google AI Studio</text>
      </g>

      <text x="25" y="64" font-size="11" fill="#64748b">or</text>

      <!-- Option 2: Cloud Run / Edge Worker -->
      <g transform="translate(0, 74)">
        <rect width="190" height="48" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
        <g transform="translate(10, 8)">
          <polygon points="10,4 22,15 10,26 14,30 30,15 14,0" fill="#ea580c"/>
        </g>
        <text x="44" y="22" font-size="11.5" font-weight="700" fill="#1e293b">Cloudflare Worker</text>
        <text x="44" y="36" font-size="9.5" fill="#64748b">Sub-10ms Gateway</text>
      </g>

      <text x="25" y="138" font-size="11" fill="#64748b">or</text>

      <!-- Option 3: Local Node 24 ESM Docker -->
      <g transform="translate(0, 148)">
        <rect width="190" height="48" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
        <g transform="translate(10, 8)">
          <polygon points="15,2 28,10 28,24 15,32 2,24 2,10" fill="none" stroke="#2563eb" stroke-width="2"/>
        </g>
        <text x="44" y="22" font-size="11.5" font-weight="700" fill="#1e293b">Node 24 ESM Docker</text>
        <text x="44" y="36" font-size="9.5" fill="#64748b">Isolated Bridge ($0)</text>
      </g>
    </g>

    <!-- Connectors between Coordinator, Model Armor, and AI Model -->
    <path d="M 820, 245 L 820, 310" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>
    <path d="M 330, 220 L 1120, 220 L 1120, 310" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
    <text x="965" y="210" font-size="11" font-weight="600" fill="#1e293b">Inference requests</text>

    <line x1="970" y1="338" x2="1030" y2="338" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>

    <path d="M 1120, 366 L 1120, 480 L 820, 480" stroke="#1e293b" stroke-width="1.5" fill="none" marker-end="url(#arr-dark)"/>
    <text x="970" y="472" font-size="11" font-weight="600" fill="#1e293b">Inference responses</text>


    <!-- ====================================================== -->
    <!-- BOTTOM OF GREEN BOX: ENGINE RUNTIME & OBSERVABILITY    -->
    <!-- Matching Agents runtime & Google Cloud Observability   -->
    <!-- ====================================================== -->
    <g transform="translate(30, 715)">
      <text x="0" y="28" font-size="12" font-weight="700" fill="#1e293b">Agents</text>
      <text x="0" y="42" font-size="12" font-weight="700" fill="#1e293b">runtime:</text>

      <g transform="translate(80, 8)">
        <rect width="180" height="46" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
        <g transform="translate(10, 8)">
          <polygon points="10,4 22,15 10,26 14,30 30,15 14,0" fill="#ea580c"/>
        </g>
        <text x="44" y="20" font-size="11.5" font-weight="700" fill="#1e293b">Node 24 ESM</text>
        <text x="44" y="34" font-size="9.5" fill="#64748b">UID 1000 Non-Root</text>
      </g>

      <text x="270" y="34" font-size="11" fill="#64748b">or</text>

      <g transform="translate(295, 8)">
        <rect width="195" height="46" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
        <g transform="translate(10, 8)">
          <polygon points="14,2 17,9 24,14 17,19 14,26 11,19 4,14 11,9" fill="#10b981"/>
        </g>
        <text x="40" y="20" font-size="11.5" font-weight="700" fill="#1e293b">5 Workers Pool</text>
        <text x="40" y="34" font-size="9.5" fill="#64748b">PG Advisory Lock</text>
      </g>

      <text x="500" y="34" font-size="11" fill="#64748b">or</text>

      <g transform="translate(525, 8)">
        <rect width="180" height="46" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
        <g transform="translate(10, 8)">
          <polygon points="15,2 28,10 28,24 15,32 2,24 2,10" fill="none" stroke="#2563eb" stroke-width="2"/>
        </g>
        <text x="40" y="20" font-size="11.5" font-weight="700" fill="#1e293b">Docker Compose</text>
        <text x="40" y="34" font-size="9.5" fill="#64748b">Isolated Network</text>
      </g>
    </g>

    <!-- Observability Box: Grafana Cloud Observability -->
    <g transform="translate(585, 785)" id="grafana-observability">
      <rect width="260" height="52" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
      <g transform="translate(12, 10)">
        <rect x="4" y="16" width="6" height="16" rx="1" fill="#dc2626"/>
        <rect x="14" y="6" width="6" height="26" rx="1" fill="#dc2626"/>
        <rect x="24" y="12" width="6" height="20" rx="1" fill="#dc2626"/>
      </g>
      <text x="50" y="24" font-size="12.5" font-weight="800" fill="#1e293b">Grafana Cloud OTLP</text>
      <text x="50" y="40" font-size="10.5" fill="#64748b">Telemetry &amp; Audit Logs (50GB Free)</text>
    </g>

    <path d="M 715, 705 L 715, 785" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>


    <!-- ====================================================== -->
    <!-- BOTTOM-RIGHT INSIDE BLUE BOX: INTERNAL TOOLS           -->
    <!-- Matching MCP clients & Tools within Google Cloud       -->
    <!-- ====================================================== -->
    <g transform="translate(810, 605)" id="mcp-clients">
      <rect width="130" height="38" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.4" filter="url(#soft-shadow)"/>
      <rect x="8" y="38" width="114" height="4" rx="1" fill="#cbd5e1"/>
      <rect x="16" y="42" width="98" height="4" rx="1" fill="#cbd5e1"/>
      <text x="65" y="24" font-size="12" font-weight="800" fill="#1e293b" text-anchor="middle">Tool Gateway</text>
    </g>

    <path d="M 820, 366 L 820, 605" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>

    <g transform="translate(980, 675)" id="internal-tools-container">
      <rect width="250" height="150" rx="6" fill="#f8fafc" stroke="#2563eb" stroke-width="1.4" stroke-dasharray="4 3"/>
      <text x="125" y="18" font-size="11.5" font-weight="700" fill="#1e3a8a" text-anchor="middle">Tools within FinWeave</text>

      <!-- Sub-card 1: Databases (PostgreSQL 16 & D1) -->
      <g transform="translate(18, 30)">
        <rect width="95" height="75" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.2" filter="url(#soft-shadow)"/>
        <g transform="translate(32, 10)">
          <ellipse cx="16" cy="8" rx="14" ry="5" fill="#bfdbfe" stroke="#2563eb" stroke-width="1.2"/>
          <path d="M 2,8 L 2,24 C 2,29 30,29 30,24 L 30,8" fill="none" stroke="#2563eb" stroke-width="1.2"/>
          <path d="M 2,16 C 2,21 30,21 30,16" fill="none" stroke="#2563eb" stroke-width="1.2"/>
        </g>
        <text x="47" y="52" font-size="11" font-weight="700" fill="#1e293b" text-anchor="middle">Databases</text>
        <text x="47" y="65" font-size="9" fill="#047857" text-anchor="middle">PostgreSQL 16</text>
      </g>

      <!-- Sub-card 2: APIs & Invariant Gate -->
      <g transform="translate(135, 30)">
        <rect width="95" height="75" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.2" filter="url(#soft-shadow)"/>
        <g transform="translate(30, 10)">
          <rect width="35" height="26" rx="3" fill="#f1f5f9" stroke="#475569" stroke-width="1.2"/>
          <text x="17" y="18" font-size="12" font-weight="bold" fill="#0f172a" text-anchor="middle">&lt; / &gt;</text>
        </g>
        <text x="47" y="52" font-size="11" font-weight="700" fill="#1e293b" text-anchor="middle">exact.ts</text>
        <text x="47" y="65" font-size="9" fill="#0369a1" text-anchor="middle">Invariant Gate</text>
      </g>
    </g>

    <!-- Bus line from Tool Gateway to Internal and External tools -->
    <path d="M 875, 643 L 875, 652 L 1342.5, 652" stroke="#1e293b" stroke-width="1.5" fill="none"/>

    <!-- Drop 1 to Databases -->
    <line x1="1045.5" y1="652" x2="1045.5" y2="675" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>
    <text x="1045.5" y="644" font-size="9" font-weight="700" fill="#334155" text-anchor="middle">MCP servers</text>

    <!-- Drop 2 to exact.ts -->
    <line x1="1162.5" y1="652" x2="1162.5" y2="675" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>
    <text x="1162.5" y="644" font-size="9" font-weight="700" fill="#334155" text-anchor="middle">MCP servers</text>

    <!-- Drop 3 to External Services (passes through bottom of blue box y=870 to y=905) -->
    <line x1="1225.5" y1="652" x2="1225.5" y2="905" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>
    <text x="1225.5" y="855" font-size="9" font-weight="700" fill="#334155" text-anchor="middle">MCP servers</text>

    <!-- Drop 4 to External Files (passes through bottom of blue box y=870 to y=905) -->
    <line x1="1342.5" y1="652" x2="1342.5" y2="905" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>
    <text x="1342.5" y="855" font-size="9" font-weight="700" fill="#334155" text-anchor="middle">MCP servers</text>

  </g>


  <!-- ======================================================== -->
  <!-- OUTSIDE BOTTOM-RIGHT: EXTERNAL TOOLS & CLOUD SERVICES    -->
  <!-- Matching External tools in media_1794752206751           -->
  <!-- ======================================================== -->
  <g transform="translate(1190, 1000)" id="external-tools-container">
    <rect width="250" height="135" rx="6" fill="#f8fafc" stroke="#2563eb" stroke-width="1.4" stroke-dasharray="4 3"/>
    <text x="125" y="18" font-size="11.5" font-weight="700" fill="#1e3a8a" text-anchor="middle">External tools</text>

    <!-- External 1: Market Data Services (Gold & VN30) -->
    <g transform="translate(18, 30)">
      <rect width="95" height="75" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.2" filter="url(#soft-shadow)"/>
      <g transform="translate(32, 10)">
        <polygon points="16,2 30,9 16,16 2,9" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
        <polygon points="2,9 16,16 16,30 2,23" fill="#fde68a" stroke="#d97706" stroke-width="1.2"/>
        <polygon points="30,9 16,16 16,30 30,23" fill="#f59e0b" stroke="#d97706" stroke-width="1.2"/>
      </g>
      <text x="47" y="52" font-size="11" font-weight="700" fill="#1e293b" text-anchor="middle">Services</text>
      <text x="47" y="65" font-size="9" fill="#b45309" text-anchor="middle">SJC Gold/VN30</text>
    </g>

    <!-- External 2: Backblaze B2 Object Storage (Files) -->
    <g transform="translate(135, 30)">
      <rect width="95" height="75" rx="5" fill="#ffffff" stroke="#334155" stroke-width="1.2" filter="url(#soft-shadow)"/>
      <g transform="translate(34, 10)">
        <path d="M 0,0 L 18,0 L 26,8 L 26,28 L 0,28 Z" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
        <path d="M 18,0 L 18,8 L 26,8" fill="#e2e8f0" stroke="#334155" stroke-width="1"/>
      </g>
      <text x="47" y="52" font-size="11" font-weight="700" fill="#1e293b" text-anchor="middle">Files</text>
      <text x="47" y="65" font-size="9" fill="#0284c7" text-anchor="middle">Backblaze B2</text>
    </g>
  </g>


  <!-- ======================================================== -->
  <!-- OUTSIDE BOTTOM-LEFT: PLATFORM ADMINISTRATORS & DEVOPS    -->
  <!-- ======================================================== -->
  <g transform="translate(120, 1000)" id="actor-devops">
    <rect width="270" height="52" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.6" filter="url(#soft-shadow)"/>
    <g transform="translate(14, 14)">
      <circle cx="10" cy="9" r="5" fill="#334155"/>
      <path d="M 2,23 C 2,17 6,15 10,15 C 14,15 18,17 18,23 Z" fill="#334155"/>
      <circle cx="21" cy="8" r="4" fill="#64748b"/>
      <path d="M 17,21 C 17,17 19,15 22,15 C 25,15 27,17 27,21 Z" fill="#64748b"/>
    </g>
    <text x="50" y="24" font-size="12" font-weight="800" fill="#1e293b">Platform administrators</text>
    <text x="50" y="40" font-size="11.5" font-weight="700" fill="#475569">DevOps &amp; SRE engineers</text>
  </g>

  <!-- Arrow up from DevOps into FinWeave Subsystem -->
  <line x1="255" y1="1000" x2="255" y2="965" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>

  <!-- Step 1 & 2 Numbered Badges on Connectors -->
  <!-- Step 1: Prompt from Application users down to Frontend -->
  <line x1="240" y1="66" x2="240" y2="175" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>
  <circle cx="240" cy="115" r="10" fill="#16a34a"/>
  <text x="240" y="119" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle">1</text>
  <text x="256" y="119" font-size="11.5" font-weight="700" fill="#166534">Prompt / Query</text>

  <!-- Step 2: From Frontend down into Coordinator Agent -->
  <line x1="240" y1="240" x2="240" y2="310" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr-dark)"/>
  <circle cx="240" cy="275" r="10" fill="#16a34a"/>
  <text x="240" y="279" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle">2</text>

</svg>
`;
}

async function renderAIEngineDiagram() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();

  const svg = buildAIEngineSVG();
  const svgPath1 = path.join(outDir1, '06-ai-architecture.svg');
  const pngPath1 = path.join(outDir1, '06-ai-architecture.png');
  const svgPath2 = path.join(outDir2, '06-ai-architecture.svg');
  const pngPath2 = path.join(outDir2, '06-ai-architecture.png');

  fs.writeFileSync(svgPath1, svg.trim());
  fs.writeFileSync(svgPath2, svg.trim());

  await page.setViewportSize({ width: 1520, height: 1165 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${svg}</body></html>`);
  await page.waitForTimeout(100);

  const buf = await page.screenshot({ fullPage: true, type: 'png' });
  fs.writeFileSync(pngPath1, buf);
  fs.writeFileSync(pngPath2, buf);

  await browser.close();
  console.log(`Enterprise AI Architecture Diagram generated successfully: ${pngPath1}`);
}

renderAIEngineDiagram().catch(err => {
  console.error(err);
  process.exit(1);
});
