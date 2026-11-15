import { Pool } from 'pg';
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
const config=await loadConfig(),pool=new Pool({connectionString:config.databaseUrl,max:config.profile==='user'?12:4,connectionTimeoutMillis:5000});
pool.on('error',()=>console.error('{"safeCode":"DATABASE_CONNECTION_LOST"}'));
try {await readiness(pool,config);}catch(e){await pool.end();throw e;}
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
const resendFrom=process.env.RESEND_FROM_EMAIL?.trim()||'FinWeave Security <onboarding@resend.dev>';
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
  const payload = {...mail, createdAt: new Date().toISOString()};
  await writeFile(resolve(mailDir,token()+'.json'),JSON.stringify(payload),{flag:'wx'});
  if(config.local||config.mode==='synthetic-local'){
    await writeFile(resolve(mailDir,'latest-otp.json'),JSON.stringify(payload));
  }
  if(resendKey && mail.email){
    const subject = mail.code ? `[FinWeave] Mã xác thực OTP của bạn: ${mail.code}` : '[FinWeave] Liên kết đặt lại mật khẩu';
    const text = mail.code
      ? `Xin chào,\n\nMã xác thực đăng nhập/đăng ký FinWeave của bạn là: ${mail.code}\nMã có hiệu lực trong 5 phút (Challenge: ${mail.challengeId}).\n\nNếu không phải bạn yêu cầu, vui lòng bỏ qua email này.`
      : `Xin chào,\n\nLiên kết đặt lại mật khẩu FinWeave của bạn:\n${config.origin}/auth/reset?token=${encodeURIComponent(mail.resetToken||'')}\n\nToken khôi phục: ${mail.resetToken}\nHiệu lực: 15 phút.`;
    await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{Authorization:`Bearer ${resendKey}`,'Content-Type':'application/json'},
      body:JSON.stringify({from:resendFrom,to:[mail.email],subject,text}),
      signal:AbortSignal.timeout(8000),
    }).catch(()=>{});
  }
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
  const inlineMarket=new AsyncPipeline(pool,'market');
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
        await inlineMarket.runOnce().catch(()=>{});
      }finally{
        workerBusy=false;
      }
    })();
  },2500);
  inlineWorkerTimer.unref();
}
const origin=new URL(config.origin);
const bindHost=process.env.FW_BIND_HOST||(config.mode==='production'||!['127.0.0.1','localhost'].includes(origin.hostname)?'0.0.0.0':'127.0.0.1');
const bindPort=Number(origin.port||process.env.PORT||(origin.protocol==='https:'?4310:4310));
await app.listen({host:bindHost,port:bindPort});
console.log(`${config.profile} API (${config.mode}) at http://${bindHost}:${bindPort} (origin ${config.origin})`);
async function close(){if(closing)return;closing=true;clearInterval(expiry);if(inlineAgentTimer)clearInterval(inlineAgentTimer);if(inlineWorkerTimer)clearInterval(inlineWorkerTimer);await app.close();await pool.end();}
process.once('SIGINT',()=>void close());process.once('SIGTERM',()=>void close());
