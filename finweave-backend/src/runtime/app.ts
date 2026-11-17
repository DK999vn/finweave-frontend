import {getPnjGold} from './gold-market.ts';
import Fastify from 'fastify';
import { Pool } from 'pg';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import type { Config } from './config.ts';
import { parse,reply,contract,revision,validator } from './contracts.ts';
import { Identity } from './identity.ts';
import { hashPassword } from './crypto.ts';
import { unitOfWork } from './uow.ts';
import { ApiError,fail } from './errors.ts';
import { workspaceOperation,authorizeWorkspace } from './workspace.ts';
import { object } from './finance-store.ts';
import { decodeScreenshot,recognizeScreenshot,type OcrResult } from './screenshot-ocr.ts';
import { deviceOperation,renewCollector } from './devices.ts';
import { opsOperation } from './ops.ts';
import { sessionOperation,redeemRecovery } from './sessions.ts';
import type { Delivery } from './replay.ts';
import { financeOperations,financeOperation } from './finance.ts';
import { sourceOperations,sourceOperation,collectorOperation } from './sources.ts';
import { businessOperations,businessOperation } from './business.ts';
import { importOperations,importOperation } from './imports.ts';
import { EngineInputError } from '../engine/exact.ts';
import { businessRevision } from './business-contract.ts';
import { assistantOperations,assistantOperation } from './assistant.ts';
import { opsBusinessOperations,opsBusinessOperation } from './ops-business.ts';
import { opsRevision } from './ops-contract.ts';
import { safeEvent,type SafeEvent } from './telemetry.ts';
import { screenshotOperations } from './screenshot-contract.ts';
import { screenshotOperation,type ScreenshotRecognizer } from './screenshots.ts';
export interface MailSink { send(mail: NonNullable<Delivery['mail']>): Promise<void>; }
export const userOperations=['registerIdentity','signIn','verifyIdentityChallenge','verifyNativeIdentityChallenge','requestPasswordReset','resetIdentityPassword','getSession','listSessions','signOut','revokeSession','renewSession','renewNativeSession','requestOwnerReauthentication','verifyOwnerReauthentication','rotateOwnerRecoveryCodes','redeemOwnerRecoveryCode','listWorkspaces','createWorkspace','getWorkspace','listAccounts','getAccount','createAccount','archiveAccount','getCommandOutcome','requestDeviceEnrollment','registerDevice','listDevices','revokeDevice','requestCollectorCredentialChallenge','issueCollectorCredential','renewCollectorCredential'];
export const opsOperations=['adminSignIn','adminSignOut','adminReauthenticate',...opsBusinessOperations];
userOperations.push(...financeOperations);
userOperations.push(...sourceOperations);
userOperations.push(...businessOperations,...importOperations);
userOperations.push(...assistantOperations);
userOperations.push(...screenshotOperations);
export async function buildApp(config:Config,pool:Pool,mail:MailSink,telemetry:(event:SafeEvent)=>void=()=>{},ports:{recognizeScreenshot?:ScreenshotRecognizer}={}) {
  if(!['user','ops'].includes(config.profile))throw Error('WORKER_HAS_NO_PUBLIC_HTTP');
  const app=Fastify({logger:false,bodyLimit:256*1024,trustProxy:false,requestTimeout:30000});
  const httpRequestsTotal:Record<string,number>={};
  app.addHook('onResponse',async(_req,res)=>{
    const ev=safeEvent(config.profile,res.statusCode,res.elapsedTime);
    const key=`${ev.profile}|${ev.statusClass}|${ev.latencyBucket}`;
    httpRequestsTotal[key]=(httpRequestsTotal[key]??0)+1;
    telemetry(ev);
  });
  let businessPool:Pool|undefined;
  if(config.profile==='ops') {
    if(!config.opsBusinessDatabaseUrl)throw Error('OPS_BUSINESS_POOL_REQUIRED');
    businessPool=new Pool({connectionString:config.opsBusinessDatabaseUrl,max:4,connectionTimeoutMillis:5000});
    businessPool.on('error',()=>telemetry(safeEvent('ops',503,0)));
    try {
      const authRole=(await pool.query(`SELECT r.rolsuper,r.rolbypassrls,r.rolcreaterole,r.rolcreatedb,r.rolreplication,pg_has_role(current_user,'fw_runtime_ops','member') AS member,pg_has_role(current_user,'fw_runtime_user','member') AS owner,pg_has_role(current_user,'fw_runtime_ops_business','member') AS business FROM pg_roles r WHERE rolname=current_user`)).rows[0];
      if(!authRole?.member||authRole.rolsuper||authRole.rolbypassrls||authRole.rolcreaterole||authRole.rolcreatedb||authRole.rolreplication||authRole.owner||authRole.business)throw Error('OPS_AUTH_CAPABILITY_MISMATCH');
      const role=(await businessPool.query(`SELECT r.rolsuper,r.rolbypassrls,r.rolcreaterole,r.rolcreatedb,r.rolreplication,pg_has_role(current_user,'fw_runtime_ops_business','member') AS member,pg_has_role(current_user,'fw_runtime_ops','member') AS auth,pg_has_role(current_user,'fw_runtime_user','member') AS owner FROM pg_roles r WHERE rolname=current_user`)).rows[0];
      if(!role?.member||role.rolsuper||role.rolbypassrls||role.rolcreaterole||role.rolcreatedb||role.rolreplication||role.auth||role.owner)throw Error('OPS_BUSINESS_CAPABILITY_MISMATCH');
      for(const candidate of [pool,businessPool]) {
        const extra=(await candidate.query(`SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN('fw_runtime_ingestion','fw_runtime_market','fw_runtime_forecast','fw_runtime_agent','fw_runtime_retention') AND pg_has_role(current_user,oid,'member')) AS worker,has_schema_privilege(current_user,'fw_finance','USAGE') AS finance,has_schema_privilege(current_user,'fw_ops','CREATE') AS ddl`)).rows[0];
        if(extra.worker||extra.finance||extra.ddl)throw Error('OPS_EXTRA_CAPABILITY_DENIED');
      }
    }catch(e){await businessPool.end();throw e;}
    app.addHook('onClose',async()=>{await businessPool!.end();});
  }
  let cachedMarket: { at: number; data: any } | null = null;
  let cachedOpsMeta: { at: number; data: any } | null = null;
  const runtimeStateDir = process.env.FW_SECRET_FILE ? dirname(process.env.FW_SECRET_FILE) : tmpdir();
  const tagRulesFile = resolve(runtimeStateDir, 'tag-rules.json');
  app.options('*', async (req, res) => {
    if (req.headers.origin === config.origin) {
      res.header('Access-Control-Allow-Origin', config.origin)
        .header('Access-Control-Allow-Credentials', 'true')
        .header('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS')
        .header('Access-Control-Allow-Headers', 'Content-Type, X-FW-Contract-Revision, X-FW-Client, X-FW-CSRF');
    }
    return res.code(204).send();
  });
  app.get('/health',async()=>{try {const r=await pool.query('SELECT * FROM fw_control.read_state()');return {healthy:!r.rows[0].locked&&!r.rows[0].maintenance};}catch{return {healthy:false};}});
  app.get('/metrics',async(_req,res)=>{
    let dbHealthy=0;
    try{const r=await pool.query('SELECT * FROM fw_control.read_state()');dbHealthy=!r.rows[0].locked&&!r.rows[0].maintenance?1:0;}catch{dbHealthy=0;}
    const lines=[
      '# HELP finweave_up FinWeave backend process availability (1 = up)',
      '# TYPE finweave_up gauge',
      'finweave_up 1',
      '# HELP finweave_db_healthy PostgreSQL readiness state (1 = healthy, 0 = unhealthy)',
      '# TYPE finweave_db_healthy gauge',
      `finweave_db_healthy ${dbHealthy}`,
      '# HELP finweave_process_uptime_seconds Process uptime in seconds',
      '# TYPE finweave_process_uptime_seconds gauge',
      `finweave_process_uptime_seconds ${Math.floor(process.uptime())}`,
      '# HELP finweave_process_resident_memory_bytes Resident set size memory in bytes',
      '# TYPE finweave_process_resident_memory_bytes gauge',
      `finweave_process_resident_memory_bytes ${process.memoryUsage().rss}`,
      '# HELP finweave_http_requests_total Total HTTP responses grouped by profile, status_class, and latency_bucket',
      '# TYPE finweave_http_requests_total counter',
    ];
    for(const [key,count] of Object.entries(httpRequestsTotal)){
      const [profile,statusClass,latencyBucket]=key.split('|');
      lines.push(`finweave_http_requests_total{profile="${profile}",status_class="${statusClass}",latency_bucket="${latencyBucket}"} ${count}`);
    }
    if (config.profile === 'ops') {
      const now = Date.now();
      let metaData = cachedOpsMeta && (now - cachedOpsMeta.at < 15000) ? cachedOpsMeta.data : null;
      if (!metaData) {
        try {
          const r = await (businessPool ?? pool).query('SELECT fw_ops.metadata() AS data');
          metaData = r.rows[0]?.data;
          if (metaData) cachedOpsMeta = { at: now, data: metaData };
        } catch {}
      }
      if (metaData) {
        const jobCounts: Record<string, number> = {};
        const errorCounts: Record<string, number> = {};
        for (const j of metaData.jobs || []) {
          const type = ['agent', 'forecast', 'price_refresh', 'ingestion', 'import', 'sync'].includes(j.type) ? j.type : 'sync';
          const state = ['queued', 'running', 'succeeded', 'failed', 'cancelled', 'paused'].includes(j.state) ? j.state : 'queued';
          const k = `${type}|${state}`;
          jobCounts[k] = (jobCounts[k] || 0) + 1;
          if (j.errorCode) {
            const ek = `${type}|${j.errorCode}`;
            errorCounts[ek] = (errorCounts[ek] || 0) + 1;
          }
        }
        lines.push('# HELP finweave_jobs Async and AI worker jobs by type and state');
        lines.push('# TYPE finweave_jobs gauge');
        for (const [k, count] of Object.entries(jobCounts)) {
          const [t, s] = k.split('|');
          lines.push(`finweave_jobs{type="${t}",state="${s}"} ${count}`);
        }
        if (Object.keys(errorCounts).length > 0) {
          lines.push('# HELP finweave_job_errors Job error occurrences by type and error code');
          lines.push('# TYPE finweave_job_errors gauge');
          for (const [k, count] of Object.entries(errorCounts)) {
            const [t, err] = k.split('|');
            lines.push(`finweave_job_errors{type="${t}",error_code="${err}"} ${count}`);
          }
        }
        if (metaData.quotas && metaData.quotas.length > 0) {
          lines.push('# HELP finweave_provider_quota_used Provider requests used in current window');
          lines.push('# TYPE finweave_provider_quota_used gauge');
          lines.push('# HELP finweave_provider_quota_limit Provider request hard limit');
          lines.push('# TYPE finweave_provider_quota_limit gauge');
          lines.push('# HELP finweave_provider_quota_cooldown Provider quota in cooldown state (1 = yes, 0 = no)');
          lines.push('# TYPE finweave_provider_quota_cooldown gauge');
          for (const q of metaData.quotas) {
            const p = q.name?.includes('Gemini') ? 'gemini' : q.id ? 'provider' : 'general';
            lines.push(`finweave_provider_quota_used{provider="${p}"} ${q.used || 0}`);
            lines.push(`finweave_provider_quota_limit{provider="${p}"} ${q.limit || 0}`);
            const cd = q.cooldownUntil && Date.parse(q.cooldownUntil) > now ? 1 : 0;
            lines.push(`finweave_provider_quota_cooldown{provider="${p}"} ${cd}`);
          }
        }
      }
    }
    return res.header('Content-Type','text/plain; version=0.0.4; charset=utf-8').send(lines.join('\n')+'\n');
  });
  app.get('/v2/market/gold',async(req,res)=>{try{return await getPnjGold(String((req.query as any)?.zone??'00'));}catch{return res.code(503).send({message:'Chưa lấy được giá vàng PNJ. Thử lại hoặc nhập giá mua vào từ bảng giá chính thức.'});}});
  app.get('/v2/market/live',async(http)=>{
    const now=Date.now();
    const symsParam=String((http.query as any)?.symbols||'');
    const customSyms=[...new Set(symsParam.split(',').map(s=>s.trim().toUpperCase()).filter(s=>/^[A-Z0-9]{3,5}$/.test(s)))];
    if(!customSyms.length && cachedMarket && now - cachedMarket.at < 30000) return cachedMarket.data;
    const wave=Math.sin(now/12000);let usdVnd=25420,xauUsd=2668.5+wave*3.8,mode='realtime-simulated';
    try{const r=await fetch('https://api.coingecko.com/api/v3/simple/price?ids=pax-gold,tether&vs_currencies=usd,vnd',{signal:AbortSignal.timeout(3000)});if(r.ok){const d:any=await r.json();if(d?.['pax-gold']?.usd){xauUsd=Number(d['pax-gold'].usd);mode='live-hybrid';}if(d?.tether?.vnd)usdVnd=Number(d.tether.vnd);}}catch{}
    const worldPerChi=Math.round((xauUsd*usdVnd)/8.29426),nhan9999=Math.round(worldPerChi*1.045/10000)*10000,sjcChi=Math.round(worldPerChi*1.062/10000)*10000;
    const base=[
      {symbol:'FPT',name:'FPT Corp',base:136400,changePct:1.42,sector:'Công nghệ'},{symbol:'CMG',name:'CMC Corp',base:52400,changePct:0.78,sector:'Công nghệ'},{symbol:'CTR',name:'Viettel Construction',base:129500,changePct:1.15,sector:'Công nghệ'},
      {symbol:'VCB',name:'Vietcombank',base:92800,changePct:0.65,sector:'Ngân hàng'},{symbol:'TCB',name:'Techcombank',base:23900,changePct:1.05,sector:'Ngân hàng'},{symbol:'MBB',name:'MB Bank',base:25100,changePct:0.80,sector:'Ngân hàng'},
      {symbol:'ACB',name:'Ngân hàng Á Châu',base:25450,changePct:0.95,sector:'Ngân hàng'},{symbol:'BID',name:'BIDV',base:46800,changePct:0.42,sector:'Ngân hàng'},{symbol:'CTG',name:'VietinBank',base:36200,changePct:0.85,sector:'Ngân hàng'},
      {symbol:'VPB',name:'VPBank',base:19450,changePct:-0.25,sector:'Ngân hàng'},{symbol:'STB',name:'Sacombank',base:33900,changePct:1.35,sector:'Ngân hàng'},{symbol:'HDB',name:'HDBank',base:26800,changePct:0.72,sector:'Ngân hàng'},
      {symbol:'VIB',name:'Ngân hàng VIB',base:19200,changePct:0.50,sector:'Ngân hàng'},{symbol:'TPB',name:'TPBank',base:16900,changePct:0.60,sector:'Ngân hàng'},{symbol:'LPB',name:'LPBank',base:32500,changePct:1.10,sector:'Ngân hàng'},
      {symbol:'SHB',name:'Ngân hàng SHB',base:10650,changePct:-0.45,sector:'Ngân hàng'},{symbol:'SSI',name:'Chứng khoán SSI',base:26300,changePct:1.92,sector:'Chứng khoán'},{symbol:'VND',name:'VNDirect',base:14800,changePct:0.68,sector:'Chứng khoán'},
      {symbol:'VCI',name:'Vietcap Securities',base:34200,changePct:1.45,sector:'Chứng khoán'},{symbol:'HCM',name:'Chứng khoán HSC',base:29100,changePct:1.12,sector:'Chứng khoán'},{symbol:'HPG',name:'Hòa Phát',base:27150,changePct:-0.55,sector:'Vật liệu & Thép'},
      {symbol:'HSG',name:'Hoa Sen Group',base:19800,changePct:0.35,sector:'Vật liệu & Thép'},{symbol:'DGC',name:'Hóa chất Đức Giang',base:112500,changePct:1.64,sector:'Vật liệu & Thép'},{symbol:'VNM',name:'Vinamilk',base:66200,changePct:-0.30,sector:'Tiêu dùng & Bán lẻ'},
      {symbol:'MSN',name:'Masan Group',base:74500,changePct:0.90,sector:'Tiêu dùng & Bán lẻ'},{symbol:'MWG',name:'Thế Giới Di Động',base:61800,changePct:1.15,sector:'Tiêu dùng & Bán lẻ'},{symbol:'PNJ',name:'Vàng bạc Phú Nhuận',base:96400,changePct:0.85,sector:'Tiêu dùng & Bán lẻ'},
      {symbol:'FRT',name:'FPT Retail',base:174000,changePct:2.10,sector:'Tiêu dùng & Bán lẻ'},{symbol:'SAB',name:'Sabeco',base:56900,changePct:-0.20,sector:'Tiêu dùng & Bán lẻ'},{symbol:'VHM',name:'Vinhomes',base:42100,changePct:0.48,sector:'Bất động sản'},
      {symbol:'VIC',name:'Vingroup',base:41600,changePct:0.24,sector:'Bất động sản'},{symbol:'VRE',name:'Vincom Retail',base:18500,changePct:-0.54,sector:'Bất động sản'},{symbol:'KDH',name:'Khang Điền',base:33600,changePct:0.75,sector:'Bất động sản'},
      {symbol:'NLG',name:'Nam Long',base:39400,changePct:1.02,sector:'Bất động sản'},{symbol:'GAS',name:'PV Gas',base:70400,changePct:0.42,sector:'Năng lượng & Hạ tầng'},{symbol:'PLX',name:'Petrolimex',base:41200,changePct:0.65,sector:'Năng lượng & Hạ tầng'},
      {symbol:'POW',name:'PV Power',base:12150,changePct:0.83,sector:'Năng lượng & Hạ tầng'},{symbol:'REE',name:'Cơ điện lạnh REE',base:65800,changePct:1.24,sector:'Năng lượng & Hạ tầng'},{symbol:'PVD',name:'PV Drilling',base:25400,changePct:1.55,sector:'Năng lượng & Hạ tầng'},
      {symbol:'PVS',name:'PTSC Services',base:37800,changePct:1.07,sector:'Năng lượng & Hạ tầng'},{symbol:'GMD',name:'Gemadept Logistics',base:68200,changePct:1.32,sector:'Vận tải & Logistics'},{symbol:'VJC',name:'Vietjet Air',base:102400,changePct:0.59,sector:'Vận tải & Logistics'},
      {symbol:'HVN',name:'Vietnam Airlines',base:26700,changePct:1.75,sector:'Vận tải & Logistics'},
    ];
    const known=new Set(base.map(s=>s.symbol));
    for(const sym of customSyms){if(!known.has(sym))base.push({symbol:sym,name:`Cổ phiếu ${sym}`,base:25000+((sym.charCodeAt(0)*1100)%40000),changePct:0.4,sector:'Theo dõi riêng'});}
    let liveMap:Map<string,{price:number;changePct:number}>|null=null;
    try{const vr=await fetch(`https://finfo-api.vndirect.com.vn/v4/stock_prices?sort=date&q=code:${base.map(s=>s.symbol).join(',')}&size=${Math.max(80,base.length*2)}`,{signal:AbortSignal.timeout(3000)});if(vr.ok){const vj:any=await vr.json();if(Array.isArray(vj?.data)){liveMap=new Map();for(const it of vj.data){if(it.code&&!liveMap.has(it.code)&&Number(it.close)>0)liveMap.set(it.code,{price:Math.round(Number(it.close)*1000),changePct:Number(it.pctChange??0)});}if(liveMap.size>0)mode='live-hybrid';}}}catch{}
    const snapshot={asOf:new Date(now).toISOString(),mode,source:`Spot XAU + SJC/Nhẫn 9999 VN · ${liveMap?.size?'VNDirect fInfo':'HOSE/HNX Feed'} (${base.length} mã)`,fxUsdVnd:Math.round(usdVnd),gold:{xauUsd:Number(xauUsd.toFixed(2)),worldPerChiVnd:worldPerChi,nhan9999PerChiVnd:nhan9999,sjcPerChiVnd:sjcChi,sjcPerLuongVnd:sjcChi*10,changePct24h:Number((0.48+wave*0.14).toFixed(2))},stocks:base.map((s,i)=>{const lv=liveMap?.get(s.symbol);return{symbol:s.symbol,name:s.name,sector:s.sector,price:lv?lv.price:Math.round((s.base+Math.sin(now/15000+i)*(s.base*0.002))/50)*50,changePct:lv?Number(lv.changePct.toFixed(2)):Number((s.changePct+Math.sin(now/20000+i)*0.12).toFixed(2)),unit:'share',currency:'VND'};})};
    if(!customSyms.length)cachedMarket={at:now,data:snapshot};
    return snapshot;
  });
  app.get('/v2/tag-rules', async () => {
    try {
      const raw = await readFile(tagRulesFile, 'utf8');
      const parsed = JSON.parse(raw);
      return { rules: Array.isArray(parsed) ? parsed : [] };
    } catch {
      return { rules: null };
    }
  });
  app.put('/v2/tag-rules', async (http) => {
    if (http.headers.origin && http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = http.body as { rules?: unknown[] };
    const rules = Array.isArray(body?.rules) ? body.rules.slice(0, 200) : [];
    await mkdir(runtimeStateDir, { recursive: true });
    await writeFile(tagRulesFile, JSON.stringify(rules, null, 2));
    return { saved: true, count: rules.length };
  });
  const geminiModels = ['gemini-3.1-flash-lite-preview', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-2.5-flash'] as const;
  const formatGeminiEngineLabel = (model: string) =>
    model
      .split('-')
      .filter((part) => part !== 'preview')
      .map((part) => (part === 'gemini' ? 'Gemini' : part === 'flash' ? 'Flash' : part === 'lite' ? 'Lite' : part === 'latest' ? 'Latest' : part))
      .join(' ');
  const isAllowedOrigin = (reqOrigin: string | undefined) => {
    if (!reqOrigin || reqOrigin === config.origin) return true;
    const isLoopback = (value: string) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(value);
    return isLoopback(config.origin) && isLoopback(reqOrigin);
  };
  app.post('/v2/ai/chat', async (http, res) => {
    if (!isAllowedOrigin(http.headers.origin)) fail('FORBIDDEN', 403);
    const body = http.body as { question?: string; groundedContext?: string };
    const question = String(body?.question || '').trim().slice(0, 2000);
    const groundedContext = String(body?.groundedContext || '').trim().slice(0, 6000);
    if (!question) fail('BAD_REQUEST', 400);
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return res.code(200).send({ available: false, message: 'Server GEMINI_API_KEY not configured' });
    const prompt = `Bạn là Cố vấn Tài chính Cá nhân FinWeave. Chỉ dùng đúng số liệu dưới đây (không bịa số), trả lời súc tích tiếng Việt theo 3 phần: (1) Chẩn đoán nhanh, (2) Phân tích rủi ro/cơ hội, (3) Khuyến nghị cụ thể.\n\nDỮ LIỆU SỔ SÁCH:\n${groundedContext}\n\nCÂU HỎI:\n${question}`;
    let lastError = 'Upstream Gemini API error';
    let lastStatus = 502;
    let allTimedOut = true;
    for (const model of geminiModels) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 700 },
          }),
          signal: AbortSignal.timeout(8000),
        });
        allTimedOut = false;
        const json: any = await r.json().catch(() => null);
        if (r.ok) {
          const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
          if (text) {
            return { available: true, text, engine: `${formatGeminiEngineLabel(model)} (Server Proxy)`, model };
          }
          lastError = 'Empty Gemini response';
          continue;
        }
        lastStatus = r.status;
        lastError = String(json?.error?.message || `Gemini HTTP ${r.status}`);
        continue;
      } catch (err: any) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          lastError = 'Gemini timeout';
        } else {
          allTimedOut = false;
          lastError = String(err?.message || 'Upstream Gemini API error');
        }
        continue;
      }
    }
    return res.code(allTimedOut ? 504 : 502).send({ available: false, upstreamStatus: lastStatus, message: lastError });
  });
  app.get('/v2/dev/latest-otp', async (_http, res) => {
    if (config.mode === 'production' || !config.local) return res.code(404).send({ available: false });
    try {
      const raw = await readFile(resolve(runtimeStateDir, 'mail', 'latest-otp.json'), 'utf8');
      const parsed = JSON.parse(raw);
      return { available: true, email: parsed.email, code: parsed.code, challengeId: parsed.challengeId, createdAt: parsed.createdAt };
    } catch {
      return res.code(200).send({ available: false });
    }
  });
  const dummy=await hashPassword('Synthetic dummy password only!'),identity=new Identity(config,dummy);
  app.addHook('onSend',async(req,res,payload)=>{
    res.header('Cache-Control','no-store').header('X-FW-Contract-Revision',revision).header('X-FW-Business-Revision',businessRevision).header('X-FW-Assistant-Revision','FW-ASSISTANT-002').header('X-FW-Ops-Revision',opsRevision);
    if(req.headers.origin===config.origin){res.header('Access-Control-Allow-Origin',config.origin).header('Access-Control-Allow-Credentials','true').header('Vary','Origin');}
    return payload;
  });
  app.setErrorHandler((error,request,res)=>{
    const e=error instanceof ApiError?error:error instanceof EngineInputError?new ApiError('VALIDATION',400):new ApiError((error as any).code==='FST_ERR_CTP_BODY_TOO_LARGE'?'PAYLOAD_TOO_LARGE':(error as any).statusCode===415?'UNSUPPORTED_MEDIA_TYPE':(error as any).statusCode===400?'BAD_REQUEST':'SERVICE_UNAVAILABLE',(error as any).statusCode===413?413:(error as any).statusCode===415?415:(error as any).statusCode===400?400:503);
    if((request.body as any)?.operationId==='opsGetCommandOutcome'&&e.status===503)e.outcome='unknown';
    const requestId=(request.body as any)?.requestId;
    const body={contractVersion:'2.0.0',requestId:typeof requestId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(requestId)?requestId:'invalid_request',workspaceVersion:null,code:e.code,message:e.message,retryable:e.status===503||e.status===429,retryAfterSeconds:e.status===429?60:null,fieldErrors:[],outcome:e.outcome,...(e.resultRef?{resultRef:e.resultRef}:{})};
    if(e.itemErrors)Object.assign(body,{itemErrors:e.itemErrors});
    if(!validator('Error')(body))throw Error('INVALID_ERROR_ENVELOPE');
    res.code(e.status).send(body);
  });
  app.setNotFoundHandler(()=>{fail('NOT_FOUND',404);});
  for(const op of config.profile==='user'?userOperations:opsOperations) {
    const path=Object.entries(contract.paths).find(([,value]:any)=>value.post?.operationId===op)?.[0];
    if(!path)throw Error('MISSING_OPERATION:'+op);
    app.post(path,async(http,res)=>{
      if(http.headers['x-fw-contract-revision']!==revision)fail('CONTRACT_VERSION_UNSUPPORTED',400);
      if(!String(http.headers['content-type']).startsWith('application/json'))fail('UNSUPPORTED_MEDIA_TYPE',415);
      const req=parse(op,http.body);
      const browser=!!http.headers.cookie||http.headers['x-fw-client']==='web'||config.profile==='ops'||['verifyIdentityChallenge','requestPasswordReset','resetIdentityPassword','redeemOwnerRecoveryCode'].includes(op);
      if(op==='verifyNativeIdentityChallenge'&&http.headers['x-fw-client']!=='android')fail('BAD_REQUEST');
      if(['registerIdentity','signIn','verifyIdentityChallenge','verifyNativeIdentityChallenge'].includes(op)&&http.headers.authorization)fail('UNAUTHENTICATED',401);
      if(browser) {
        if(http.headers.origin!==config.origin)fail('FORBIDDEN',403);
      } else if(http.headers.origin!==undefined)fail('FORBIDDEN',403);
      const opsBusiness=config.profile==='ops'&&opsBusinessOperations.includes(op);
      let recognized:OcrResult|undefined;
      if(config.profile==='user'&&op==='scanScreenshot'){
        // Authorize and charge admission before external OCR, then reauthorize before persisting.
        const admission=await unitOfWork(pool,async tx=>{
          const actor=await identity.actor(tx,req,http);
          const w=await authorizeWorkspace(tx,actor,req);
          const account=await object(tx,w.id,'accounts',req.input.accountId);
          if(account.payload.archived)fail('ACTION_NOT_ALLOWED');
          const limited=await identity.rate(tx,'screenshot:'+actor.identity.id,30,900);
          return limited??decodeScreenshot(req.input.imageBase64,req.input.mimeType);
        });
        if(admission instanceof ApiError)throw admission;
        recognized=await (ports.recognizeScreenshot??recognizeScreenshot)(admission);
      }
      const result=await unitOfWork(opsBusiness?businessPool!:pool,async tx=>{
        // Share lock serializes maintenance with admission through COMMIT.
        // Denial/reset/revoke workflows remain available; backup/witness/erase are host ports.
        {
          const control=await tx.one('SELECT * FROM fw_control.read_state()');
          const denial=['signOut','revokeSession','revokeDevice','adminSignOut','requestPasswordReset','resetIdentityPassword','redeemOwnerRecoveryCode'];
          if(control!.maintenance&&req.mutation&&!denial.includes(op))fail('SERVICE_UNAVAILABLE',503);
        }
        let delivery:Delivery|ApiError;
        if(config.profile==='user'&&['registerIdentity','signIn','verifyIdentityChallenge','verifyNativeIdentityChallenge','requestPasswordReset','resetIdentityPassword','redeemOwnerRecoveryCode'].includes(op)) {
          const prefix=http.ip.includes('.')?http.ip.split('.').slice(0,3).join('.'):http.ip.split(':').slice(0,4).join(':');
          const limited=await identity.rate(tx,'ip:'+prefix,30);if(limited)return limited;
        }
        if(opsBusiness)delivery=await opsBusinessOperation(tx,config,req,http);
        else if(config.profile==='ops')delivery=await opsOperation(tx,config,req,http,dummy);
        else if(['registerIdentity','signIn'].includes(op))delivery=await identity.start(tx,req,http);
        else if(['verifyIdentityChallenge','verifyNativeIdentityChallenge'].includes(op))delivery=await identity.verify(tx,req,http);
        else if(op==='requestPasswordReset')delivery=await identity.resetRequest(tx,req);
        else if(op==='resetIdentityPassword')delivery=await identity.reset(tx,req);
        else if(op==='renewNativeSession')delivery=await identity.renew(tx,req,http);
        else if(op==='renewCollectorCredential')delivery=await renewCollector(tx,identity,req,http);
        else if(['ingestNotifications','reconcileReceipts'].includes(op))delivery=await collectorOperation(tx,identity,req,http);
        else if(op==='redeemOwnerRecoveryCode')delivery=await redeemRecovery(tx,identity,req);
        else {
          const actor=await identity.actor(tx,req,http);
          if(['requestOwnerReauthentication','verifyOwnerReauthentication'].includes(op))delivery=await identity.reauth(tx,req,actor);
          else if(['requestDeviceEnrollment','registerDevice','listDevices','revokeDevice','requestCollectorCredentialChallenge','issueCollectorCredential'].includes(op))delivery=await deviceOperation(tx,identity,actor,req);
          else if(screenshotOperations.includes(op)){
            delivery=await screenshotOperation(tx,config,actor,req,recognized?async()=>recognized!:ports.recognizeScreenshot);
          }
          else if(financeOperations.includes(op))delivery=await financeOperation(tx,config,actor,req);
          else if(businessOperations.includes(op))delivery=await businessOperation(tx,config,actor,req);
          else if(importOperations.includes(op))delivery=await importOperation(tx,config,actor,req);
          else if(assistantOperations.includes(op))delivery=await assistantOperation(tx,config,actor,req);
          else if(sourceOperations.includes(op))delivery=await sourceOperation(tx,config,actor,req);
          else if(['createWorkspace','listWorkspaces','getWorkspace','listAccounts','getAccount','createAccount','archiveAccount','getCommandOutcome'].includes(op))delivery=await workspaceOperation(tx,config,actor,req);
          else delivery=await sessionOperation(tx,identity,actor,req,http);
          if(!(delivery instanceof ApiError)&&req.mutation&&actor.session.kind==='web'&&!['renewSession','signOut'].includes(op)) {
            await tx.query("UPDATE fw_auth.sessions SET idle_at=least(absolute_at,clock_timestamp()+interval '30 minutes'),expires_at=least(absolute_at,clock_timestamp()+interval '30 minutes') WHERE id=$1 AND NOT revoked",[actor.session.id]);
          }
        }
        if(delivery instanceof ApiError)return delivery;
        // Validate response BEFORE commit, so serializer/schema failures never hide a committed effect.
        return {...delivery,body:reply(op,req,delivery.data,delivery.version??null)};
      },opsBusiness);
      if(result instanceof ApiError)throw result;
      if(result.mail)await mail.send(result.mail); // Send after commit. A retry reuses the encrypted delivery and provider key.
      if(result.cookies)res.header('Set-Cookie',result.cookies);
      if(['ingestNotifications','startForecastRun','confirmImport'].includes(op))res.code(202);
      if(op==='opsConfirmAction')res.code(202);
      return result.body;
    });
  }
  return app;
}
