import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),backend=resolve(root,'finweave-backend'),web=resolve(root,'finweave-web');
const run=promisify(execFile),children=[],streams=[],logs=resolve(root,'.local/app-logs',String(Date.now()));
// FW_AI_AGENT (v2|legacy) là cờ chọn luồng Trợ lý AI, không phải cấu hình production: cho đi qua để thử Agent v2 trên máy.
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>(!key.startsWith('FW_')||key==='FW_AI_AGENT')&&key!=='FINWEAVE_TEST_RUNTIME_STATE'));
// FINWEAVE_LOCAL_PORT_OFFSET (e.g. 100) runs this synthetic-local stack beside another FinWeave on the default ports:
// backend 4310+N, ops 4311+N, web 5173+N, admin 4183+N. Default 0 keeps the historical ports.
const offset=Number(process.env.FINWEAVE_LOCAL_PORT_OFFSET||0);
if(!Number.isInteger(offset)||offset<0||offset>1000)throw Error('FINWEAVE_LOCAL_PORT_OFFSET must be an integer 0..1000');
const ports={user:4310+offset,ops:4311+offset,web:5173+offset,admin:4183+offset};
const viteEnv={FINWEAVE_WEB_PORT:String(ports.web),FINWEAVE_ADMIN_PORT:String(ports.admin),FINWEAVE_USER_API_PORT:String(ports.user),FINWEAVE_OPS_API_PORT:String(ports.ops)};
// Only the Gemini key is taken from the repository .env, so local AI answers match production behaviour.
// FW_* production settings in .env are never passed to this synthetic-local stack.
try{const dotenv=parseEnv(await readFile(resolve(root,'.env'),'utf8'));if(dotenv.GEMINI_API_KEY&&!env.GEMINI_API_KEY)env.GEMINI_API_KEY=dotenv.GEMINI_API_KEY;}catch{}
const cli=args=>run(process.execPath,args,{cwd:backend,env,windowsHide:true,timeout:120000,maxBuffer:1024*1024});
let startedDatabase=false,stopping=false,anchoring=false,anchorTimer;
async function stop(){
 if(stopping)return;stopping=true;
 if(anchorTimer){clearInterval(anchorTimer);anchorTimer=undefined;}
 for(const child of children.reverse())if(child.exitCode===null){const closed=new Promise(ok=>child.once('exit',ok));child.kill();await closed;}
 for(const stream of streams)stream.end();
 if(startedDatabase)await cli(['scripts/local-runtime.ts','stop']).catch(()=>{});
}
function launch(name, args, cwd, extra = {}) {
    const child = spawn(process.execPath, args, { cwd, env: { ...env, ...extra }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const stream = createWriteStream(resolve(logs, name + '.log')); streams.push(stream); children.push(child);
    child.stdout.pipe(stream, { end: false }); child.stderr.pipe(stream, { end: false });
    child.once('error', () => { }); return child;
}
async function ready(url) {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
        if (children.some(c => c.exitCode !== null)) throw Error('LOCAL_SERVICE_EXITED');
        try { if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return; } catch { }
        await new Promise(ok => setTimeout(ok, 250));
    }
    throw Error('LOCAL_SERVICE_NOT_READY');
}
try{
 await mkdir(logs,{recursive:true});
 for(const port of [ports.user,ports.ops,ports.web,ports.admin]){
  const probe=createServer();await new Promise((ok,fail)=>{probe.once('error',fail);probe.listen(port,'127.0.0.1',ok);});await new Promise(ok=>probe.close(ok));
 }
 const statePath=resolve(backend,'.local/runtime-state.json');
 try{await readFile(statePath);}catch(e){if(e.code!=='ENOENT')throw e;await cli(['scripts/local-runtime.ts','init']);startedDatabase=true;}
 const state=JSON.parse(await readFile(statePath,'utf8'));
 const {Pool}=createRequire(resolve(backend,'package.json'))('pg');
 const pool=new Pool({connectionString:state.adminUrl,connectionTimeoutMillis:2000});
 try{await pool.query('SELECT 1');}catch{await cli(['scripts/local-runtime.ts','start']);startedDatabase=true;}
 // Bring an existing local database up to the current migrations (e.g. 018) before the services start.
 await cli(['scripts/local-runtime.ts','migrate']);
 // With a port offset, give each service a copy of its secret whose loopback origin uses the shifted port.
 const secretFor=async profile=>{
  const source=resolve(state.dir,profile+'.json');if(!offset)return source;
  const secret=JSON.parse(await readFile(source,'utf8')),origin=new URL(secret.origin);
  origin.port=String(profile==='ops'?ports.ops:ports.user);secret.origin=origin.origin;
  const dir=resolve(state.dir,'port-offset-'+offset);await mkdir(dir,{recursive:true});
  const target=resolve(dir,profile+'.json');await writeFile(target,JSON.stringify(secret),{mode:0o600});return target;
 };
 try{
  const {hashPassword,token}=await import('../finweave-backend/src/runtime/crypto.ts');
  const seededPw=await hashPassword('StrongPass!2026');
  await pool.query("INSERT INTO fw_auth.identities(id,email,name,password,state) VALUES($1,'real.owner@example.com','Nguyen Van A',$2,'active') ON CONFLICT (email) DO NOTHING",[token(),seededPw]);
 }finally{await pool.end();}
 let modelManifest=null;
 try{const path=resolve(root,'.local/model-toolchain/finweave-model-manifest.json'),manifest=JSON.parse(await readFile(path,'utf8'));const service=await fetch('http://127.0.0.1:11434/api/version',{signal:AbortSignal.timeout(2000)});if(service.ok&&(await service.json()).version===manifest.runtimeVersion)modelManifest=path;}catch{}
 for(const profile of ['user','ops','ingestion','market','forecast','agent','retention'])launch(profile,['src/runtime/main.ts'],backend,{FW_MODE:'synthetic-local',FW_PROFILE:profile,FW_SECRET_FILE:await secretFor(profile),...(profile==='agent'&&modelManifest?{FW_MODEL_MANIFEST:modelManifest}:{})});
 await ready(`http://127.0.0.1:${ports.user}/health`);await ready(`http://127.0.0.1:${ports.ops}/health`);
 launch('web',['node_modules/vite/bin/vite.js','--host'],web,{VITE_DATA_MODE:'backend',FINWEAVE_VITE_CACHE:'.local/vite-app',...viteEnv});
 launch('web',['node_modules/vite/bin/vite.js','--host','127.0.0.1'],web,{VITE_DATA_MODE:'backend',FINWEAVE_VITE_CACHE:'.local/vite-app',...viteEnv});
 launch('admin',['node_modules/vite/bin/vite.js','--config','vite.admin.config.ts'],web,{VITE_ADMIN_DATA_MODE:'backend',FINWEAVE_VITE_CACHE:'.local/vite-app',...viteEnv});
 await ready(`http://127.0.0.1:${ports.web}`);await ready(`http://127.0.0.1:${ports.admin}`);
 console.log(`FinWeave local: http://127.0.0.1:${ports.web}`);console.log(`Admin: http://127.0.0.1:${ports.admin}`);console.log('AI: '+(env.GEMINI_API_KEY?'Gemini key loaded from .env':'no Gemini key; rule-based answers only'));
 console.log('Synthetic-local only. Existing data is preserved. Press Ctrl+C to stop services started here.');console.log('Private logs: '+logs);
 console.log(modelManifest?'Agent: local model requested; worker verifies artifact pins before inference.':'Agent: deterministic Engine; no approved local model service connected.');
 if(process.argv.includes('--smoke')){console.log('PASS local backend, user and admin readiness');await stop();}
 else{anchorTimer=setInterval(()=>{if(stopping||anchoring)return;anchoring=true;void cli(['scripts/local-runtime.ts','anchor']).catch(()=>{}).finally(()=>{anchoring=false;});},2500);anchorTimer.unref();await new Promise((ok,fail)=>{
  process.once('SIGINT',()=>stop().then(ok));process.once('SIGTERM',()=>stop().then(ok));
  for(const child of children)child.once('exit',()=>{if(!stopping)fail(Error('LOCAL_SERVICE_EXITED'));});
 });
}}catch(error){console.error(error.code==='EADDRINUSE'?'A required local port is occupied. Preserve the other runtime; stop it before launching this app.':'Local startup failed. Inspect private logs: '+logs);process.exitCode=1;await stop();}
