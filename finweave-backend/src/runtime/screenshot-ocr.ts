import { aiProviderKey } from './openrouter-bridge.ts';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fail } from './errors.ts';
import { postGeminiChat } from './gemini-chain.ts';
import {parseScreenshot} from './screenshot-parser.ts';
const run=promisify(execFile);let active=0;
export interface OcrResult {text:string;language:string;engine:string;warnings?:string[]}
export function selectOcrText(texts:string[]):{text:string;warnings:string[]} {
 const ctx={startDate:'2020-01-01',endDate:'2030-12-31'};
 const candidates=[...new Set(texts)].map(text=>{
  const rows=parseScreenshot(text,ctx),complete=rows.filter(r=>r.amount&&r.kind!=='unknown'&&r.date);
  const descBonus=rows.filter(r=>r.description&&r.description!=='Biến động số dư từ ảnh'&&!/^\d{4}\s*-/.test(r.description)).length*5;
  return {text,rows,complete,score:complete.length*100+descBonus-rows.reduce((s,r)=>s+r.warnings.length*2,0)};
 }).sort((a,b)=>b.score-a.score||b.text.length-a.text.length);
 const best=candidates[0],warnings:string[]=[];
 for(const other of candidates.slice(1)){if(!best.complete.length||!other.complete.length)continue;
  const sameRow=(r:typeof best.complete[number],p:typeof best.complete[number])=>r.amount===p.amount&&r.kind===p.kind&&r.date===p.date&&(!r.bankAccount||!p.bankAccount||r.bankAccount===p.bankAccount);
  let cursor=0;
  const isOrderedSubset=best.complete.length>other.complete.length&&other.complete.every(p=>{while(cursor<best.complete.length){if(sameRow(best.complete[cursor++],p))return true;}return false;});
  if(isOrderedSubset)continue;
  if(best.complete.length!==other.complete.length||best.complete.some((r,n)=>{const p=other.complete[n];return p&&!sameRow(r,p);}))warnings.push('Các lượt đọc ảnh không thống nhất về thông tin giao dịch; cần kiểm tra trước khi lưu.');
 }
 return {text:best?.text??'',warnings:[...new Set(warnings)]};
}
export function decodeScreenshot(base64:string,mimeType:string) {
 if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64))fail('SCREENSHOT_INVALID');
 const bytes=Buffer.from(base64,'base64');
 if(bytes.length<32||bytes.length>160*1024)fail('SCREENSHOT_INVALID');
 if(mimeType==='image/png'?!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):mimeType!=='image/jpeg'||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)fail('SCREENSHOT_INVALID');
 return bytes;
}
function detectImageMime(bytes:Buffer): 'image/png'|'image/jpeg' {
 return bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':'image/jpeg';
}
async function recognizeWithGeminiVision(bytes:Buffer):Promise<OcrResult|null> {
 const key=aiProviderKey();
 if(!key)return null;
 const mimeType=detectImageMime(bytes);
 try{
  const hit=await postGeminiChat({
   key,
   kind:'chat',
   task:'ocr',
   attemptTimeoutMs:12000,
   deadline:Date.now()+22000,
   body:()=>({
    contents:[{parts:[
     {text:'Trích xuất nguyên văn toàn bộ chữ trên ảnh này (có thể là ảnh chụp màn hình ngân hàng/ví điện tử hoặc hóa đơn siêu thị/cửa hàng có thể bị xoay ngang). Nếu là hóa đơn bán lẻ, hãy ghi rõ:\nTên siêu thị/cửa hàng\nNgày hóa đơn: DD/MM/YYYY · Giờ: HH:MM\nTổng cộng: <số tiền> VND · Thanh toán: <phương thức> · Số GD: <mã>\nSau đó liệt kê TỪNG mặt hàng theo đúng định dạng mỗi món một dòng: `- <Mã SKU nếu có> | <Tên món hàng> | <Số lượng> | <Đơn giá VND> | <Thành tiền VND>` (đảm bảo tổng Thành tiền các món khớp Tổng cộng). Nếu là lịch sử giao dịch ngân hàng/ví, giữ mỗi giao dịch trên các dòng rõ ràng với dấu +/- số tiền VND, ngày giờ, tài khoản và nội dung. Không thêm giải thích.'},
     {inlineData:{mimeType,data:bytes.toString('base64')}},
    ]}],
    generationConfig:{temperature:0.1,maxOutputTokens:2048},
   }),
  });
  if(!hit)return null;
  const json:any=await hit.res.json();
  const text=String(json?.candidates?.[0]?.content?.parts?.[0]?.text||'').trim().slice(0,30000);
  if(!text)return null;
  return {text,engine:'gemini-vision',language:'vi'};
 }catch{return null;}
}
const hasGeminiVisionKey = () => Boolean(aiProviderKey());
export function hasCorruptedVietnameseOcr(text: string): boolean {
 return /[åäöøæÅÄÖØÆ]|(?<![\p{L}\d])(?:Nddc|Nudc|Ki6rn|tutai|suang|hqt|nhån|khoång|Trå|höp)(?![\p{L}\d])/iu.test(text);
}
export async function recognizeScreenshot(bytes:Buffer):Promise<OcrResult> {
 if(active>=2)fail('SERVICE_UNAVAILABLE',503);active++;
 let dir:string|undefined;
 try {
  dir=await mkdtemp(join(tmpdir(),'finweave-ocr-'));const path=join(dir,'image');await writeFile(path,bytes,{flag:'wx'});
  if(process.platform==='win32'){
   let winComplete:OcrResult|null=null;
   try {
   const result=await run('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',fileURLToPath(new URL('../../scripts/recognize-screenshot.ps1',import.meta.url)),'-ImagePath',path],{windowsHide:true,timeout:35000,maxBuffer:128*1024,encoding:'utf8'});
   const value=JSON.parse(result.stdout.replace(/^\uFEFF/,''));
   if(typeof value.text!=='string'||value.text.length>30000||typeof value.language!=='string'||value.engine!=='windows-ocr')fail('OCR_UNAVAILABLE',503);
   const alternatives=Array.isArray(value.alternatives)?value.alternatives:[];
   if(alternatives.length>2||alternatives.some((t:unknown)=>typeof t!=='string'||t.length>30000))fail('OCR_UNAVAILABLE',503);
   const selected=selectOcrText([value.text,...alternatives]);
   const rows=parseScreenshot(selected.text);
   const complete=rows.some(r=>r.amount&&r.date&&r.kind!=='unknown');
   const corrupted=hasCorruptedVietnameseOcr(selected.text)||rows.some(r=>hasCorruptedVietnameseOcr(r.description));
   if(complete){
    winComplete={...selected,engine:value.engine,language:value.language};
    if(!corrupted||!hasGeminiVisionKey())return winComplete;
   }
   }catch{}
   const vision=await recognizeWithGeminiVision(bytes);
   if(vision&&parseScreenshot(vision.text).some(r=>r.amount&&r.date&&r.kind!=='unknown'))return vision;
   if(winComplete)return winComplete;
   if(vision)return vision;
   return fail('OCR_UNAVAILABLE',503);
  }
  const attempts:string[]=[];
  await Promise.all(['6','4'].map(async psm=>{
   try{
    const {stdout}=await run('tesseract',[path,'stdout','-l','vie+eng','--psm',psm],{timeout:12000,maxBuffer:256*1024,encoding:'utf8'});
    if(stdout&&stdout.trim())attempts.push(stdout.trim().slice(0,30000));
   }catch{
    try{
     const {stdout}=await run('tesseract',[path,'stdout','-l','eng','--psm',psm],{timeout:12000,maxBuffer:256*1024,encoding:'utf8'});
     if(stdout&&stdout.trim())attempts.push(stdout.trim().slice(0,30000));
    }catch{}
   }
  }));
  let tessComplete:OcrResult|null=null;
  if(attempts.length){
   const selected=selectOcrText(attempts);
   const rows=parseScreenshot(selected.text);
   const complete=rows.some(r=>r.amount&&r.date&&r.kind!=='unknown');
   const corrupted=hasCorruptedVietnameseOcr(selected.text)||rows.some(r=>hasCorruptedVietnameseOcr(r.description));
   if(complete){
    tessComplete={...selected,engine:'tesseract-ocr',language:'vie+eng'};
    if(!corrupted||!hasGeminiVisionKey())return tessComplete;
   }
  }
  const vision=await recognizeWithGeminiVision(bytes);
  if(vision&&parseScreenshot(vision.text).some(r=>r.amount&&r.date&&r.kind!=='unknown'))return vision;
  if(tessComplete)return tessComplete;
  if(vision)return vision;
  return fail('OCR_UNAVAILABLE',503);
 }catch{return fail('OCR_UNAVAILABLE',503);}finally{active--;if(dir)await rm(dir,{recursive:true,force:true});}
}
