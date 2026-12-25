import {readCsrfCookie} from './csrf';
import {assertResponseRevision} from './response-revision';
import type { ValidateFunction } from 'ajv';
import { revision, operations, errorCodes, loadValidators, validateError } from 'virtual:finweave-wire-validators';
import {ApiError} from './api-error';import {errorMessage} from './error-messages';import {markServerAlive} from './server-wakeup';
import {TURNSTILE_OPERATIONS,takeTurnstileHeader} from './turnstile';
export const API_REVISION=revision;
function validateWire(validate: ValidateFunction, name: string, value: unknown) {
  if (!validate(value)) {
    // Tên khuôn dữ liệu chỉ để tra lỗi, không đưa vào câu cho người dùng.
    console.warn('CONTRACT_INVALID', name, (validate.errors ?? []).map((e) => e.instancePath + ' ' + e.keyword).join('; '));
    throw new ApiError(name.endsWith('Request') ? 'Có ô nhập chưa đúng định dạng. Kiểm tra lại số tiền, số lượng và ngày rồi thử lại.' : 'Máy chủ trả về dữ liệu chưa đọc được. Tải lại trang rồi thử lại.', 'CONTRACT_INVALID', 422, false, validate.errors ?? []);
  }
}
function operationFor(operation: string) {
  const definition = Object.hasOwn(operations, operation) ? operations[operation] : undefined;
  if (!definition) throw new ApiError('Operation chưa có contract.','OPERATION_UNSUPPORTED');
  return definition;
}
export const routeFor = (operation: string) => operationFor(operation).route;
export const isMutation = (operation: string) => operationFor(operation).mutates;
let workspaceId:string|null=null,version:number|null=null,epoch=0;
const inflight=new Set<AbortController>();
const workspaceListeners=new Set<()=>void>();
let nativeCapabilities:Promise<any>|undefined;
export const activeWorkspace=()=>workspaceId;
export const activeVersion=()=>version;
export function subscribeWorkspace(listener:()=>void){workspaceListeners.add(listener);return()=>{workspaceListeners.delete(listener);};}
export function selectWorkspace(id:string|null){if(workspaceId!==id){invalidateTransport();workspaceId=id;version=null;for(const fn of workspaceListeners)fn();}}
export function invalidateTransport(){epoch++;for(const c of inflight)c.abort();inflight.clear();}
export const requestOptions=(key:string=crypto.randomUUID(),expectedVersion:number|null=version,previewToken:string|null=null,objects:Record<string,number>={})=>({idempotencyKey:key,expectedWorkspaceVersion:expectedVersion,expectedObjectVersions:objects,previewToken});
export interface RealOptions{requestId?:string;workspaceId?:string|null;mutation?:ReturnType<typeof requestOptions>|null;signal?:AbortSignal;profile?:'user'|'ops';}
export async function realCall(operation:string,input:unknown,options:RealOptions={}){
 const {route,unscoped,mutates}=operationFor(operation);
 const profile=options.profile??'user',requestId=options.requestId??crypto.randomUUID();
 const scoped=unscoped?null:workspaceId;
 const request={contractVersion:'2.0.0',requestId,operationId:operation,workspaceId:options.workspaceId===undefined?(profile==='ops'?null:scoped):options.workspaceId,input,mutation:mutates?options.mutation??requestOptions():null};
 const captured=epoch,c=new AbortController(),abort=()=>c.abort();inflight.add(c);
 if(options.signal?.aborted)c.abort();else options.signal?.addEventListener('abort',abort,{once:true});
 let timeout=false;const timer=setTimeout(()=>{timeout=true;c.abort();},['scanScreenshot','saveScreenshot'].includes(operation)?65000:mutates?45000:20000);
 try{
  const load=loadValidators[operation];
  if(!load)throw new ApiError('Operation chưa có bộ kiểm tra contract.','OPERATION_UNSUPPORTED');
  if(c.signal.aborted)throw new DOMException('Aborted','AbortError');
  const validators=await load();
  if(c.signal.aborted||captured!==epoch)throw new DOMException('Aborted','AbortError');
  validateWire(validators[operation+'Request'],operation+'Request',request);
  const native=profile==='user'&&!!(window as any).Capacitor?.isNativePlatform?.();
  let response:Response;
  if(native){const broker=(window as any).Capacitor?.Plugins?.FinWeaveOwner;if(!broker)throw new ApiError('Native owner broker chưa kết nối.','NATIVE_UNAVAILABLE');if(c.signal.aborted)throw new DOMException('Aborted','AbortError');const aborted=new Promise((_resolve,reject)=>c.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));const caps:any=await Promise.race([nativeCapabilities??=broker.getCapabilities(),aborted]);if(caps.apiRevision!==API_REVISION||caps.bridgeRevision!=='FW-NATIVE-BRIDGE-003')throw new ApiError('Native owner broker không khớp API005/native003.','UPDATE_REQUIRED');if(!caps.configured)throw new ApiError('Native endpoint chưa được cấu hình.','ENDPOINT_NOT_CONFIGURED');if(c.signal.aborted||captured!==epoch)throw new DOMException('Aborted','AbortError');const canonical=(v:any):string=>v&&typeof v==='object'?(Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'):JSON.stringify(v);const result:any=await Promise.race([broker.invoke({canonicalRequest:canonical(request)}),aborted]);response=new Response(JSON.stringify(result.body),{status:result.status,headers:result.headers});}
  else{
   const csrf=readCsrfCookie(profile==='ops'?'ops':'user');
   const base=profile==='ops'?import.meta.env.VITE_OPS_API_URL:import.meta.env.VITE_API_URL;
   response=await fetch((base??'')+route,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json','X-FW-Contract-Revision':API_REVISION,'X-FW-Client':'web',...(request.mutation&&csrf?{'X-FW-CSRF':csrf}:{}),...(TURNSTILE_OPERATIONS.has(operation)?takeTurnstileHeader():{})},body:JSON.stringify(request),signal:c.signal});
  }
  if(captured!==epoch||c.signal.aborted)throw new ApiError('Phản hồi thuộc phiên cũ đã bị loại.','CANCELLED');
  assertResponseRevision(response,API_REVISION,!!request.mutation);markServerAlive();
  let body:any;try{body=await response.json();}catch{throw new ApiError('Máy chủ trả lời không đúng nên chưa rõ đã lưu hay chưa. Tải lại dữ liệu để kiểm tra trước khi làm lại.','OUTCOME_UNKNOWN',502,true,[],null,'unknown');}
  if(body.requestId!==requestId)throw new ApiError('Request ID phản hồi không khớp.','CONTRACT_INVALID',502);
  if(!response.ok){validateWire(validateError,'Error',body);if(profile==='user'&&body.code==='UNAUTHENTICATED'&&!['signIn','registerIdentity','verifyIdentityChallenge','verifyNativeIdentityChallenge','requestPasswordReset','resetIdentityPassword','signOut'].includes(operation))window.dispatchEvent(new Event('fw:session-expired'));throw new ApiError(errorMessage(body.message,body.code),body.code,response.status,body.retryable,body.fieldErrors,body.retryAfterSeconds,body.outcome,body.resultRef??null);}
  validateWire(validators[operation+'Reply'],operation+'Reply',body);
  if(body.workspaceVersion!==null&&request.workspaceId===workspaceId)version=version===null?body.workspaceVersion:Math.max(version,body.workspaceVersion);
  return body;
 }catch(e){if(e instanceof ApiError)throw e;const code=(e as any)?.code;if(code==='NETWORK_WAIT')throw new ApiError('Không kết nối được native transport; giữ nguyên yêu cầu để đối chiếu.','OFFLINE',0,true,[],null,request.mutation?'unknown':null);if(typeof code==='string'&&(errorCodes.includes(code)||['CANCELLED','REAUTH_REQUIRED','UPDATE_REQUIRED','ENDPOINT_NOT_CONFIGURED','EPOCH_CHANGED','NATIVE_UNAVAILABLE','NETWORK_WAIT'].includes(code)))throw new ApiError(errorMessage(code),code,code==='CANCELLED'?0:code==='REAUTH_REQUIRED'?401:409,false);if(c.signal.aborted)throw new ApiError(timeout?(request.mutation?'Máy chủ phản hồi chậm nên chưa rõ đã lưu hay chưa. Bấm lại để kiểm tra, hệ thống không ghi hai lần.':'Máy chủ phản hồi chậm. Vui lòng thử lại sau ít phút.'):'Đã hủy yêu cầu.',timeout?'TIMEOUT':'CANCELLED',0,timeout,[],null,timeout?'unknown':null);throw new ApiError('Không kết nối được máy chủ. Giữ nội dung để thử lại.','OFFLINE',0,true,[],null,request.mutation?'unknown':null);}
 finally{clearTimeout(timer);inflight.delete(c);options.signal?.removeEventListener('abort',abort);}
}
export async function allPages(operation:string,input:Record<string,unknown>={},signal?:AbortSignal){let cursor:string|null=null,snapshot:number|undefined;const items:any[]=[],seen=new Set<string>();do{const r=await realCall(operation,{...input,page:{cursor,pageSize:100}},{signal});if(snapshot!==undefined&&snapshot!==r.data.snapshotVersion)throw new ApiError('Dữ liệu đã thay đổi giữa các trang; tải lại.','CURSOR_INVALID',409);snapshot=r.data.snapshotVersion;items.push(...r.data.items);cursor=r.data.nextCursor;if(cursor){if(seen.has(cursor))throw new ApiError('Cursor bị lặp.','CONTRACT_INVALID',502);seen.add(cursor);}}while(cursor);return items;}
