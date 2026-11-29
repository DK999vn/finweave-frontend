import { Pool } from 'pg';
import { sendEmail } from './mail.ts';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { loadConfig } from './config.ts';
import { buildApp } from './app.ts';
import { token } from './crypto.ts';
import { Worker } from './worker.ts';
import { expireAuthArtifacts } from './retention.ts';
import { AsyncPipeline } from './async-pipeline.ts';
import { ForecastWorker } from './forecast-worker.ts';
import { AgentWorker } from './agent-worker.ts';
import { configuredProvider } from './agent-provider.ts';
import { readiness } from './readiness.ts';
// Last-resort crash boundary: Node's default error inspection can print pg clients,
// connection URLs or dependency messages. Supervisor sees only an opaque code.
process.on('uncaughtException',()=>{console.error('{"safeCode":"PROCESS_CRASH"}');process.exit(1);});
process.on('unhandledRejection',()=>{console.error('{"safeCode":"PROCESS_FAILURE"}');process.exit(1);});
// Lỗi cấu hình là mã ổn định (VD DATA_ENCRYPTION_KEY_REQUIRED): in đúng mã rồi dừng (78 = EX_CONFIG).
// Lỗi khác có thể chứa đường dẫn hay giá trị, nên chỉ in mã chung.
const config=await loadConfig().catch((e:unknown)=>{const message=e instanceof Error?e.message:'';console.error(JSON.stringify({safeCode:/^[A-Z0-9_]{3,64}$/.test(message)?message:'CONFIG_INVALID'}));process.exit(78);}),pool=new Pool({connectionString:config.databaseUrl,max:config.profile==='user'?20:4,connectionTimeoutMillis:5000});
pool.on('error',()=>console.error('{"safeCode":"DATABASE_CONNECTION_LOST"}'));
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
const mailDir=resolve(dirname(process.env.FW_SECRET_FILE!), 'mail');await mkdir(mailDir,{recursive:true});
const resendKey=process.env.RESEND_API_KEY?.trim();
const resendFrom=process.env.RESEND_FROM_EMAIL?.trim();
const mailProvider=process.env.MAIL_PROVIDER?.trim()||'resend';
if(!['resend','gmail'].includes(mailProvider))throw Error('MAIL_PROVIDER_INVALID');
const mailOrigin=process.env.MAIL_PUBLIC_ORIGIN?.trim()||config.origin;
const lokiUrl=process.env.GRAFANA_CLOUD_LOKI_URL?.trim();
const promUrl=process.env.GRAFANA_CLOUD_PROM_URL?.trim();
const lokiUser=process.env.GRAFANA_CLOUD_USER?.trim();
const lokiKey=process.env.GRAFANA_CLOUD_API_KEY?.trim();
function shipToGrafanaLoki(payload:Record<string,unknown>){
  if(!lokiUser||!lokiKey)return;
  const auth=Buffer.from(`${lokiUser}:${lokiKey}`).toString('base64');
  const ns=String(BigInt(Date.now())*1000000n);
  if(lokiUrl){
    const logBody=lokiUrl.includes('/otlp/')
      ? {
          resourceLogs:[{
            resource:{
              attributes:[
                {key:'service.name',value:{stringValue:'finweave'}},
                {key:'app',value:{stringValue:'finweave'}},
                {key:'profile',value:{stringValue:config.profile}},
                {key:'mode',value:{stringValue:config.mode||'production'}},
              ],
            },
            scopeLogs:[{
              logRecords:[{
                timeUnixNano:ns,
                severityText:'INFO',
                body:{stringValue:JSON.stringify(payload)},
              }],
            }],
          }],
        }
      : {streams:[{stream:{app:'finweave',profile:config.profile,mode:config.mode||'production'},values:[[ns,JSON.stringify(payload)]]}]};
    void fetch(lokiUrl,{
      method:'POST',
      headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/json'},
      body:JSON.stringify(logBody),
      signal:AbortSignal.timeout(5000),
    }).catch(()=>{});
  }
  if(promUrl&&promUrl.includes('/otlp/')){
    const metricBody={
      resourceMetrics:[{
        resource:{
          attributes:[
            {key:'service.name',value:{stringValue:'finweave'}},
            {key:'app',value:{stringValue:'finweave'}},
            {key:'profile',value:{stringValue:config.profile}},
          ],
        },
        scopeMetrics:[{
          metrics:[
            {
              name:'finweave_up',
              gauge:{dataPoints:[{asInt:'1',timeUnixNano:ns}]},
            },
            {
              name:'finweave_memory_rss_bytes',
              gauge:{dataPoints:[{asInt:String(process.memoryUsage().rss),timeUnixNano:ns}]},
            },
          ],
        }],
      }],
    };
    void fetch(promUrl,{
      method:'POST',
      headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/json'},
      body:JSON.stringify(metricBody),
      signal:AbortSignal.timeout(5000),
    }).catch(()=>{});
  }
}
const app=await buildApp(config,pool,{async send(mail){
  if(config.mode==='synthetic-local'){
    const payload = {...mail, createdAt: new Date().toISOString()};
    await writeFile(resolve(mailDir,token()+'.json'),JSON.stringify(payload),{flag:'wx'});
    await writeFile(resolve(mailDir,'latest-otp.json'),JSON.stringify(payload));
    return;
  }
  await sendEmail(mail,{
    provider:mailProvider as 'resend'|'gmail',apiKey:resendKey,from:resendFrom,origin:mailOrigin,
    gmail:{user:process.env.GMAIL_USER,appPassword:process.env.GMAIL_APP_PASSWORD},
  });
}},event=>{console.log(JSON.stringify(event));shipToGrafanaLoki({...event,ts:new Date().toISOString()});});
const authProfile=config.profile as 'user'|'ops';
await expireAuthArtifacts(pool,authProfile);
const expiry=setInterval(()=>{void expireAuthArtifacts(pool,authProfile).catch(()=>{});},60000);expiry.unref();
let closing=false;
let inlineAgentTimer: ReturnType<typeof setInterval> | undefined;
let inlineWorkerTimer: ReturnType<typeof setInterval> | undefined;
if(config.profile==='user'&&(config.mode==='production'||process.env.FW_INLINE_WORKERS==='1')){
  const inlineAgent=new AgentWorker(pool,undefined,await configuredProvider(process.env.FW_MODEL_MANIFEST));
  const inlineForecast=new ForecastWorker(pool);
  const inlineIngestion=new AsyncPipeline(pool,'ingestion');
  const inlineMarket=config.mode==='production'?null:new AsyncPipeline(pool,'market');
  let agentBusy=false;
  inlineAgentTimer=setInterval(()=>{
    if(agentBusy||closing)return;
    agentBusy=true;
    void (async()=>{
      try{
        while(!closing&&await inlineAgent.runOnce().catch(()=>false)){}
      }finally{
        agentBusy=false;
      }
    })();
  },250);
  inlineAgentTimer.unref();
  let workerBusy=false;
  inlineWorkerTimer=setInterval(()=>{
    if(workerBusy||closing)return;
    workerBusy=true;
    void (async()=>{
      try{
        await inlineForecast.runOnce().catch(()=>{});
        await inlineIngestion.runOnce().catch(()=>{});
        if(inlineMarket)await inlineMarket.runOnce().catch(()=>{});
      }finally{
        workerBusy=false;
      }
    })();
  },2500);
  inlineWorkerTimer.unref();
}
const origin=new URL(config.origin);
const bindHost=process.env.FW_BIND_HOST||(config.mode==='production'||!['127.0.0.1','localhost'].includes(origin.hostname)?'0.0.0.0':'127.0.0.1');
const bindPort=Number(origin.port||process.env.PORT||(config.profile==='ops'?4311:4310));
await app.listen({host:bindHost,port:bindPort});
console.log(`${config.profile} API (${config.mode}) at http://${bindHost}:${bindPort} (origin ${config.origin})`);
async function close(){if(closing)return;closing=true;clearInterval(expiry);if(inlineAgentTimer)clearInterval(inlineAgentTimer);if(inlineWorkerTimer)clearInterval(inlineWorkerTimer);await app.close();await pool.end();}
process.once('SIGINT',()=>void close());process.once('SIGTERM',()=>void close());
