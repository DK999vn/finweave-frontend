import { Pool } from 'pg';
import { sendEmail } from './mail.ts';
import { sendWebhook } from './mail-webhook.ts';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { loadConfig,listenAddress } from './config.ts';
import { buildApp } from './app.ts';
import { token } from './crypto.ts';
import { Worker } from './worker.ts';
import { AsyncPipeline } from './async-pipeline.ts';
import { ForecastWorker } from './forecast-worker.ts';
import { AgentWorker } from './agent-worker.ts';
import { configuredProvider } from './agent-provider.ts';
import { readiness } from './readiness.ts';
import type { InlineWorkerRunners } from './internal-tick.ts';
import { writeStdoutJson } from './logger.ts';
import { prepareSecretFile } from './mounted-config.ts';
import { installOpenRouterBridge } from './openrouter-bridge.ts';
// Last-resort crash boundary: Node's default error inspection can print pg clients,
// connection URLs or dependency messages. Supervisor sees only an opaque code,
// plus a cause code when it is a stable identifier (pg SQLSTATE, Node errno, our own UPPER_CASE codes).
const crashCause=(e:unknown)=>{const c=(e as {code?:unknown})?.code,m=e instanceof Error?e.message:'';return typeof c==='string'&&/^[A-Z0-9_]{2,40}$/.test(c)?c:/^[A-Z0-9_]{3,64}$/.test(m)?m:'UNKNOWN';};
process.on('uncaughtException',(e)=>{console.error(JSON.stringify({safeCode:'PROCESS_CRASH',cause:crashCause(e)}));process.exit(1);});
process.on('unhandledRejection',(e)=>{console.error(JSON.stringify({safeCode:'PROCESS_FAILURE',cause:crashCause(e)}));process.exit(1);});
// Lỗi cấu hình là mã ổn định (VD DATA_ENCRYPTION_KEY_REQUIRED): in đúng mã rồi dừng (78 = EX_CONFIG).
// Lỗi khác có thể chứa đường dẫn hay giá trị, nên chỉ in mã chung.
// P1-09: secret gắn dạng symlink hoặc trong thư mục chỉ đọc (Cloud Run) thì chép sang /tmp 0400 trước khi đọc cấu hình.
const secretMount=await prepareSecretFile().catch((e:unknown)=>{const message=e instanceof Error?e.message:'';console.error(JSON.stringify({safeCode:/^[A-Z0-9_]{3,64}$/.test(message)?message:'SECRET_FILE_INVALID'}));process.exit(78);});
if(secretMount.action==='copied')console.log(JSON.stringify({secretMount:'copied_to_tmp',reasons:secretMount.reasons}));
const config=await loadConfig().catch((e:unknown)=>{const message=e instanceof Error?e.message:'';console.error(JSON.stringify({safeCode:/^[A-Z0-9_]{3,64}$/.test(message)?message:'CONFIG_INVALID'}));process.exit(78);}),pool=new Pool({connectionString:config.databaseUrl,max:config.profile==='user'?20:4,connectionTimeoutMillis:5000});
pool.on('error',()=>console.error('{"safeCode":"DATABASE_CONNECTION_LOST"}'));
// Có OPENROUTER_API_KEY thì mọi lời gọi Gemini đi qua OpenRouter (xem openrouter-bridge.ts).
if(installOpenRouterBridge())console.log(JSON.stringify({aiProvider:'openrouter'}));
try {await readiness(pool,config);}catch(e){await pool.end();throw e;}
if(config.mode==='production'&&config.profile==='market')throw Error('SYNTHETIC_MARKET_WORKER_DISABLED: real collector runs in the user service');
if(!['user','ops'].includes(config.profile)) {
  const worker=new Worker(pool,config.profile);let stopped=false;
  const pipeline=['ingestion','market'].includes(config.profile)?new AsyncPipeline(pool,config.profile as 'ingestion'|'market'):null;
  const forecast=config.profile==='forecast'?new ForecastWorker(pool):null;
  const agent=config.profile==='agent'?new AgentWorker(pool,undefined,await configuredProvider(process.env.FW_MODEL_MANIFEST)):null;
  let nextTick=0;
  process.once('SIGINT',()=>{stopped=true;});process.once('SIGTERM',()=>{stopped=true;});
  console.log(`${config.profile} synthetic-local worker ready`);
  try {while(!stopped){
    if(config.profile==='retention')await pool.query('SELECT fw_control.purge_runtime_payloads()');
    if(pipeline)await pool.query('SELECT fw_ops.apply_controls($1)',[config.profile]);
    if(config.profile==='market'&&Date.now()>=nextTick){await pipeline!.tick();nextTick=Date.now()+60000;}
    if(pipeline)await pipeline.runOnce();else if(forecast)await forecast.runOnce().catch(()=>{});else if(agent)await agent.runOnce().catch(()=>{});else await worker.runOnce(async ticket=>{
    if(!ticket.domain_id.startsWith('synthetic_probe_'))throw Error('DOMAIN_ADAPTER_NOT_REGISTERED');
    return {kind:'synthetic_probe',profile:config.profile,generation:ticket.generation};
  });if(!stopped)await new Promise(r=>setTimeout(r,1000));}}finally{await pool.end();}
  process.exit(0);
}
const state=(await pool.query('SELECT * FROM fw_control.state')).rows[0];
if(state.locked||state.epoch!==config.recoveryEpoch){await pool.end();throw Error('STARTUP_RECOVERY_FENCE');}
// Thư mục mail/ chỉ dùng ở synthetic-local (ghi OTP ra file); production không tạo thư mục cạnh secret.
const mailDir=resolve(dirname(process.env.FW_SECRET_FILE!), 'mail');if(config.mode==='synthetic-local')await mkdir(mailDir,{recursive:true});
const resendKey=process.env.RESEND_API_KEY?.trim();
const resendFrom=process.env.RESEND_FROM_EMAIL?.trim();
const mailProvider=process.env.MAIL_PROVIDER?.trim()||'resend';
if(!['resend','gmail','webhook'].includes(mailProvider))throw Error('MAIL_PROVIDER_INVALID');
const mailOrigin=process.env.MAIL_PUBLIC_ORIGIN?.trim()||config.origin;
let inlineWorkers: InlineWorkerRunners | undefined;
if(config.profile==='user'){
  const inlineAgent=new AgentWorker(pool,undefined,await configuredProvider(process.env.FW_MODEL_MANIFEST));
  const inlineForecast=new ForecastWorker(pool);
  const inlineIngestion=new AsyncPipeline(pool,'ingestion');
  inlineWorkers={
    runAgent:()=>inlineAgent.runOnce(),
    runForecast:()=>inlineForecast.runOnce(),
    runIngestion:()=>inlineIngestion.runOnce(),
  };
}
const app=await buildApp(config,pool,{async send(mail){
  if(config.mode==='synthetic-local'){
    const payload = {...mail, createdAt: new Date().toISOString()};
    await writeFile(resolve(mailDir,token()+'.json'),JSON.stringify(payload),{flag:'wx'});
    if(!mail.notice)await writeFile(resolve(mailDir,'latest-otp.json'),JSON.stringify(payload)); // thư cảnh báo không ghi đè mã OTP mà test đọc
    return;
  }
  if(mailProvider==='webhook')return sendWebhook(mail,mailOrigin,{url:process.env.MAIL_WEBHOOK_URL,secret:process.env.MAIL_WEBHOOK_SECRET});
  await sendEmail(mail,{
    provider:mailProvider as 'resend'|'gmail',apiKey:resendKey,from:resendFrom,origin:mailOrigin,
    gmail:{user:process.env.GMAIL_USER,appPassword:process.env.GMAIL_APP_PASSWORD},
  });
}},()=>{},{inlineWorkers,onLog:entry=>{writeStdoutJson(entry as unknown as Record<string,unknown>);}});
let closing=false;
const {host:bindHost,port:bindPort}=listenAddress(config);
await app.listen({host:bindHost,port:bindPort});
console.log(`${config.profile} API (${config.mode}) at http://${bindHost}:${bindPort} (origin ${config.origin})`);
async function close(){if(closing)return;closing=true;await app.close();await pool.end();}
process.once('SIGINT',()=>void close());process.once('SIGTERM',()=>void close());
