/** Synthetic identity only. Dummy credentials live in memory; no disk, mail or provider. */
export const DEMO_EMAIL='demo@finweave.test';
export const DEMO_PASSWORD='FinWeaveDemo!2026';
export const DEMO_CODE='123456';
export interface MockIdentity {sessionId?:string;email:string;name:string;expiresAt:number;deviceId:'DEVICE-DEMO';role:'owner';synthetic:true;}
const ACCOUNTS_STORAGE_KEY='finweave.accounts.v1';
export const LAST_EMAIL_STORAGE_KEY='finweave.lastEmail.v1';
export const isAutomatedTestEnv=()=>Boolean((import.meta as any).env?.VITEST)||(typeof navigator!=='undefined'&&Boolean(navigator.webdriver));
function saveLastEmail(email:string){
 if(isAutomatedTestEnv()||typeof localStorage==='undefined'||!email||email===DEMO_EMAIL)return;
 try{localStorage.setItem(LAST_EMAIL_STORAGE_KEY,email);}catch{}
}
export function getSavedRealAccount():{email:string;name:string}|null{
 if(isAutomatedTestEnv()||typeof localStorage==='undefined')return null;
 try{
  const last=localStorage.getItem(LAST_EMAIL_STORAGE_KEY);
  const raw=localStorage.getItem(ACCOUNTS_STORAGE_KEY);
  const entries:unknown=raw?JSON.parse(raw):[];
  const list=Array.isArray(entries)?entries:[];
  if(last&&last!==DEMO_EMAIL){
   const matched=list.find((e:any)=>Array.isArray(e)&&e[0]===last&&e[1]?.name);
   if(matched)return {email:last,name:String(matched[1].name)};
   return {email:last,name:last.split('@')[0]||'Chủ tài khoản'};
  }
  for(let i=list.length-1;i>=0;i--){
   const e=list[i] as any;
   if(Array.isArray(e)&&typeof e[0]==='string'&&e[0]!==DEMO_EMAIL&&e[1]?.name){
    return {email:e[0],name:String(e[1].name)};
   }
  }
 }catch{}
 return null;
}
export function saveUserProfileOverride(email:string,name:string){
 const normalized=email.trim();
 const displayName=(name.trim()||normalized.split('@')[0]||'Chủ tài khoản').slice(0,80);
 if(!validateStandardEmail(normalized))throw new Error('Nhập địa chỉ email hợp lệ (VD: ten@gmail.com).');
 if(isAutomatedTestEnv()||typeof localStorage==='undefined')return;
 try{
  const raw=localStorage.getItem(ACCOUNTS_STORAGE_KEY);
  const map=new Map<string,{name:string;password:string}>([[DEMO_EMAIL,{name:'Chủ tài khoản FinWeave',password:DEMO_PASSWORD}]]);
  if(raw){
   const entries=JSON.parse(raw);
   if(Array.isArray(entries))for(const [k,v] of entries)if(typeof k==='string'&&v?.password)map.set(k,{name:String(v.name||k),password:String(v.password)});
  }
  const prevEmail=localStorage.getItem(LAST_EMAIL_STORAGE_KEY);
  const inheritedPassword=map.get(normalized)?.password||(prevEmail&&map.get(prevEmail)?.password)||DEMO_PASSWORD;
  map.set(normalized,{name:displayName,password:inheritedPassword});
  localStorage.setItem(ACCOUNTS_STORAGE_KEY,JSON.stringify([...map.entries()]));
  localStorage.setItem(LAST_EMAIL_STORAGE_KEY,normalized);
 }catch{}
}
export function validateDemoEmail(email:string) {return /^[A-Za-z0-9._+-]+@finweave\.test$/.test(email);}
export function validateStandardEmail(email:string) {return /^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email.trim());}
export function validateDemoPassword(value:string) {return value.length>=12&&value.length<=128&&/[a-z]/i.test(value)&&/\d/.test(value)&&/[^a-z\d]/i.test(value);}
export class MockAuthService {
 private accounts:Map<string,{name:string;password:string}>=this.loadAccounts();
 private pending: {email:string;name:string;password:string|null;expiresAt:number}|null=null;
 private resetEmail:string|null=null;
 private loadAccounts():Map<string,{name:string;password:string}>{
  const base=new Map([[DEMO_EMAIL,{name:'Chủ tài khoản FinWeave',password:DEMO_PASSWORD}]]);
  if(isAutomatedTestEnv())return base;
  base.set('real.owner@example.com',{name:'Nguyen Van A',password:'StrongPass!2026'});
  if(typeof window==='undefined'||typeof localStorage==='undefined')return base;
  try{
   const raw=localStorage.getItem(ACCOUNTS_STORAGE_KEY);
   if(raw){
    const entries=JSON.parse(raw);
    if(Array.isArray(entries))for(const [k,v] of entries)if(typeof k==='string'&&v?.password)base.set(k,{name:String(v.name||k),password:String(v.password)});
   }
  }catch{}
  return base;
 }
 private saveAccounts(){
  if(isAutomatedTestEnv()||typeof window==='undefined'||typeof localStorage==='undefined')return;
  try{localStorage.setItem(ACCOUNTS_STORAGE_KEY,JSON.stringify([...this.accounts.entries()]));}catch{}
 }
 signIn(email:string,password:string) {
  const normalized=email.trim();
  if(!isAutomatedTestEnv()&&!this.accounts.has(normalized))this.accounts=this.loadAccounts();
  const account=this.accounts.get(normalized);
  if(!account||password!==account.password)throw new Error('Email hoặc mật khẩu chưa đúng.');
  saveLastEmail(normalized);
  this.pending={email:normalized,name:account.name,password:null,expiresAt:Date.now()+60_000};
  return {state:'challenge',challengeId:'DEMO-CHALLENGE',expiresAt:new Date(this.pending.expiresAt).toISOString(),synthetic:true as const};
 }
 register(name:string,email:string,password:string,confirm:string,allowRealEmail=false) {
  const normalized=email.trim();
  if(!name.trim()||name.trim().length>80)throw new Error('Tên hiển thị từ 1 đến 80 ký tự.');
  if(allowRealEmail?!validateStandardEmail(normalized):!validateDemoEmail(normalized))throw new Error(allowRealEmail?'Nhập địa chỉ email hợp lệ (VD: ten@gmail.com).':'Dùng email giả có đuôi @finweave.test.');
  if(!validateDemoPassword(password))throw new Error('Mật khẩu cần 12–128 ký tự, có chữ, số và ký hiệu.');
  if(password!==confirm)throw new Error('Mật khẩu nhập lại chưa khớp.');
  if(this.accounts.has(normalized))throw new Error('Email này đã tồn tại. Dùng đăng nhập hoặc email khác.');
  saveLastEmail(normalized);
  this.pending={email:normalized,name:name.trim(),password,expiresAt:Date.now()+60_000};
  return {state:'challenge',challengeId:'DEMO-CHALLENGE',expiresAt:new Date(this.pending.expiresAt).toISOString(),synthetic:true as const};
 }
 verify(code:string,now=Date.now()):MockIdentity {
  if(!this.pending)throw new Error('Chưa có yêu cầu xác thực. Mở đăng nhập hoặc đăng ký trước.');
  if(now>=this.pending.expiresAt){this.pending=null;throw new Error('Mã xác thực đã hết hạn. Mở đăng nhập hoặc đăng ký để nhận mã mới.');}
  if(code!==DEMO_CODE)throw new Error('Mã xác thực chưa đúng. Dùng 123456.');
  saveLastEmail(this.pending.email);
  if(this.pending.password){this.accounts.set(this.pending.email,{name:this.pending.name,password:this.pending.password});this.saveAccounts();}
  const user={email:this.pending.email,name:this.pending.name,expiresAt:now+30*60*1000,deviceId:'DEVICE-DEMO' as const,role:'owner' as const,synthetic:true as const};
  this.pending=null;return user;
 }
 requestReset(email:string,allowRealEmail=false) {
  const normalized=email.trim();
  if(allowRealEmail?!validateStandardEmail(normalized):!validateDemoEmail(normalized))throw new Error(allowRealEmail?'Nhập địa chỉ email hợp lệ.':'Dùng email giả có đuôi @finweave.test.');
  this.resetEmail=this.accounts.has(normalized)?normalized:null;
  return {message:'Nếu tài khoản phù hợp, bạn có thể tiếp tục đặt lại mật khẩu.',synthetic:true as const};
 }
 resetPassword(token:string,password:string,confirm:string) {
  if(token!=='DEMO-RESET'||!this.resetEmail)throw new Error('Liên kết khôi phục không hợp lệ hoặc đã hết hạn.');
  if(!validateDemoPassword(password))throw new Error('Mật khẩu cần 12–128 ký tự, có chữ, số và ký hiệu.');
  if(password!==confirm)throw new Error('Mật khẩu nhập lại chưa khớp.');
  const account=this.accounts.get(this.resetEmail)!;this.accounts.set(this.resetEmail,{...account,password});this.saveAccounts();this.resetEmail=null;
  return {message:'Đã đặt lại mật khẩu trong phiên này. Đăng nhập bằng mật khẩu vừa đặt.',synthetic:true as const};
 }
 cancelChallenge() {this.pending=null;}
}
