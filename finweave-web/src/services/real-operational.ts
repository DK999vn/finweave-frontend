import {allPages,realCall,requestOptions,activeVersion} from './real-transport';
import {ApiError} from './api-error';
const holdingPreviews=new Map<string,{digest:string;version:number;objects:Record<string,number>}>();
const draftBodies=new Map<string,any>();
// Explicit view projection: retain all canonical goals/links so an edit never drops them.
function bodyToWire(body:any){const {goal,...rest}=body;const prior=body.canonical;
 const ref=prior?.goals?.[0]?.ref??'primary_goal';
 const goals=goal?[{...goal,ref},...(prior?.goals?.slice(1)??[])]:prior?.goals??[];
 const links=goal?[...(prior?.links??[]).filter((l:any)=>l.goalRef!==ref),...rest.items.filter((i:any)=>i.supportsGoal).map((i:any)=>({itemRef:i.ref,goalRef:ref}))]:prior?.links??[];
 const {canonical,...fields}=rest;return {...fields,goals,links};
}
export const draftBodySignature=(body:any)=>JSON.stringify(bodyToWire(body));
function normalizeAgentSettings(settings:any){
 const base=settings??{};
 return {...base,months:Math.min(24,Math.max(1,Number(base.months??24)||24)),debt:base.debt??'0'};
}
function syncSettingsFromBody(wireBody:any){
 const base=normalizeAgentSettings(wireBody.settings);
 let reserveMonths=0;
 try{
  const exp=BigInt(wireBody.expense??'0');
  const res=BigInt(wireBody.reserve??'0');
  if(res<=0n){
   reserveMonths=0;
  }else if(exp>0n){
   let scaled=(res*1000000n)/exp;
   const check=(m:bigint)=>(exp*BigInt(Math.ceil((Number(m)/1e6)*1e6))+999999n)/1000000n;
   while(scaled>0n&&check(scaled)>res)scaled-=1n;
   reserveMonths=Math.min(24,Number(scaled)/1e6);
  }else{
   reserveMonths=Number(base.reserveMonths??0)||0;
  }
 }catch{
  reserveMonths=Number(base.reserveMonths??0)||0;
 }
 return {...base,income:wireBody.income,expense:wireBody.expense,reserveMonths};
}
function draftToView(draft:any){draftBodies.set(draft.id,draft.body);return {...draft,body:{...draft.body,goal:draft.body.goals[0]??null,canonical:draft.body}};}
export function clearOperationalDrafts(){holdingPreviews.clear();draftBodies.clear();}
async function pollRunUntilSettled(
 invoke:(op:string,i:any)=>Promise<any>,
 initialRun:any,
 maxWaitMs:number,
 signal?:AbortSignal,
){
 let run=initialRun;
 const deadline=Date.now()+maxWaitMs;
 while(run&&['queued','reading','simulating'].includes(run.state)&&Date.now()<deadline){
  if(signal?.aborted)break;
  await new Promise(resolve=>setTimeout(resolve,450));
  run=await invoke('getAgentRun',{id:run.id});
 }
 return run;
}
export async function realOperational(operation:string,input:any,options:{key?:string;version?:number;signal?:AbortSignal}={}){
 const signal=options.signal;
 const invoke=async(op:string,i:any,token:string|null=null,objects:Record<string,number>={})=>(await realCall(op,i,{signal,mutation:requestOptions(options.key,options.version??activeVersion(),token,objects)})).data;
 if(operation==='getState'){
  const native=!!(window as any).Capacitor?.isNativePlatform?.();let appVersion='web',androidApi=0;
  if(native){const c=await (window as any).Capacitor.Plugins.FinWeaveOwner.getCapabilities();if(c.apiRevision!=='FW-API-T1-D1J2-005'||c.bridgeRevision!=='FW-NATIVE-BRIDGE-003'||typeof c.appVersion!=='string'||!Number.isInteger(c.androidApi))throw new ApiError('Native capabilities không khớp.','UPDATE_REQUIRED');appVersion=c.appVersion;androidApi=c.androidApi;}
  const [devices,receipts,priceJobs,conversations,support]=await Promise.all([allPages('listDevices',{},signal),allPages('listReceipts',{deviceId:null},signal),allPages('listRefreshJobs',{},signal),allPages('listConversations',{},signal),allPages('listSourceSupport',{appVersion,androidApi},signal)]);
  const [runs,drafts,bindings]=await Promise.all([Promise.all(conversations.map(c=>allPages('listAgentRuns',{conversationId:c.id},signal))).then(r=>r.flat()),Promise.all(conversations.map(c=>allPages('listPlanningDrafts',{conversationId:c.id},signal))).then(r=>r.flat()),Promise.all(devices.map(d=>allPages('listCollectorBindings',{deviceId:d.id},signal))).then(r=>r.flat())]);
  return {devices,receipts,priceJobs,runs,drafts:drafts.map(draftToView),bindings,support,dailyPriceSchedule:null,synthetic:devices.every(d=>d.synthetic)};
 }
 if(operation==='searchInstruments')return allPages(operation,{...input,exchange:null},signal);
 if(operation==='getGoldProfiles')return allPages(operation,{},signal);
 if(operation==='previewHolding'){const objects:Record<string,number>={};if(input.existingId){const h=await invoke('getHolding',{id:input.existingId});objects[h.id]=h.version;}const p=await invoke(operation,input,null,objects);holdingPreviews.set(p.token,{digest:p.digest,version:p.version,objects});return p;}
 if(operation==='confirmHolding'){const preview=holdingPreviews.get(input.token);if(!preview)throw new ApiError('Dự tính không còn trong phiên; xem lại.','PREVIEW_EXPIRED',409);return invoke(operation,{...input,digest:preview.digest},input.token,preview.objects);}
 if(['registerExampleDevice','testCollector'].includes(operation))throw new ApiError('Thao tác dữ liệu minh họa chỉ có ở môi trường mock. Đăng ký thiết bị qua native.','SYNTHETIC_ONLY',403);
 if(operation==='startAgentRun'){
  const normalizedInput=input.settings?{...input,settings:normalizeAgentSettings(input.settings)}:input;
  const initial=await invoke('startAgentRun',normalizedInput);
  return pollRunUntilSettled((op,i)=>invoke(op,i),initial,15000,signal);
 }
 if(operation==='answerAgentRun'){
  const {body,...rest}=input;
  const wireBody=bodyToWire(body);
  const syncedSettings=syncSettingsFromBody(wireBody);
  wireBody.settings=syncedSettings;
  let run=await invoke(operation,{...rest,answer:body.notes||'Xác nhận đề xuất đã nhập',proposalBody:wireBody,reserveConfirmed:true,settings:syncedSettings},null,{[input.id]:input.expectedVersion});
  run=await pollRunUntilSettled((op,i)=>invoke(op,i),run,15000,signal);
  if(run.draftId)return draftToView(await invoke('getPlanningDraft',{id:run.draftId}));
  if(['failed','partial','cancelled'].includes(run.state))return run;
  throw new ApiError('Agent đang xử lý; chờ kết quả từ máy chủ.','RUN_PENDING',409,true);
 }
 if(operation==='reviseDraft'){
  const {body,...rest}=input;
  const wireBody=bodyToWire(body);
  wireBody.settings=syncSettingsFromBody(wireBody);
  return draftToView(await invoke(operation,{...rest,body:wireBody},null,{[input.id]:input.expectedVersion}));
 }
 const result=await invoke(operation,input,operation==='confirmPlanningDraft'?input.token:null,input.id&&Number.isInteger(input.expectedVersion)?{[input.id]:input.expectedVersion}:{});
 return ['reviseDraftByMessage','refreshDraft','previewPlanningDraft','confirmPlanningDraft'].includes(operation)?draftToView(result):result;
}
