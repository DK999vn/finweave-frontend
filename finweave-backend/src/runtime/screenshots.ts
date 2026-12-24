import type {Tx} from './uow.ts';
import type {Actor} from './identity.ts';
import type {Config} from './config.ts';
import type {Envelope} from './contracts.ts';
import {validator} from './contracts.ts';
import {authorizeWorkspace} from './workspace.ts';
import {object} from './finance-store.ts';
import {applyFinance} from './finance.ts';
import {command} from './replay.ts';
import {token,sha,jcs} from './crypto.ts';
import {fail,ApiError} from './errors.ts';
import {buildDraft,itemColumns,type ReceiptItem} from './screenshot-fields.ts';
import {decodeScreenshot,type OcrResult} from './screenshot-ocr.ts';
import {bankIdentity,accountCompatible} from './screenshot-identity.ts';
import {hasConsentPurpose} from './data-governance.ts';
export type ScreenshotRecognizer=(bytes:Buffer)=>Promise<OcrResult>;
export const SCANS_PER_DAY=20; // FR-TXN-05 mục 6
const READING_VERSION='vision-v1';
const vnToday=(now:number)=>new Date(now+7*3600000).toISOString().slice(0,10);
/** Ngày tính theo UTC như bảng fw_auth.rates, nên lượt mới mở lúc 07:00 giờ Việt Nam. */
export function scanQuotaError(now:number):ApiError {
 const error=new ApiError('QUOTA_EXCEEDED',429);
 error.message=`Bạn đã quét đủ ${SCANS_PER_DAY} ảnh hôm nay. Lượt mới mở lúc 07:00. Bạn vẫn ghi giao dịch bằng tay như bình thường.`;
 error.retryAfterSeconds=Math.max(1,86400-Math.floor(now/1000)%86400);
 return error;
}
async function scanAccess(tx:Tx,a:Actor,req:Envelope) {
 const w=await authorizeWorkspace(tx,a,req);await tx.context(a.identity.id,w.id);
 if(!(await hasConsentPurpose(tx,w.id,'ocr_receipts'))||!(await hasConsentPurpose(tx,w.id,'source_ocr')))fail('ACTION_NOT_ALLOWED');
 const account=await object(tx,w.id,'accounts',req.input.accountId);if(account.payload.archived)fail('ACTION_NOT_ALLOWED');
 return {w,account,bytes:decodeScreenshot(req.input.imageBase64,req.input.mimeType)};
}
/** Chạy trước khi gửi ảnh cho AI. */
export async function admitScan(tx:Tx,a:Actor,req:Envelope):Promise<{bytes:Buffer;cached?:OcrResult}> {
 const {w,bytes}=await scanAccess(tx,a,req);
 const seen=await tx.one("SELECT payload FROM fw_business.import_previews WHERE workspace_id=$1 AND subject_id=$2 AND payload->>'readingVersion'=$3 AND payload->'screenshot'->>'imageDigest'=$4 AND expires_at>clock_timestamp() ORDER BY expires_at DESC LIMIT 1",[w.id,a.identity.id,READING_VERSION,sha(bytes)]);
 return seen?{bytes,cached:{reading:seen.payload.reading,engine:seen.payload.screenshot.engine,language:seen.payload.screenshot.language}}:{bytes};
}
const invalid=(message:string):never=>{const error=new ApiError('VALIDATION');error.message=message;throw error;};
/** Các món người dùng đã xem. Tách thành nhiều giao dịch chỉ khi cộng lại đúng bằng số tiền của hóa đơn. */
function reviewedItems(input:any,scan:any):Omit<ReceiptItem,'sku'|'unitPrice'>[] {
 const known=new Set((scan.items??[]).map((i:any)=>i.lineNo)),items=input.items??scan.items??[];
 if(new Set(items.map((i:any)=>i.lineNo)).size!==items.length||items.some((i:any)=>!known.has(i.lineNo)))fail('SELECTION_INVALID');
 if(!input.split)return items;
 if(input.rows.length!==1||items.length<2)fail('SELECTION_INVALID');
 if(items.some((i:any)=>!i.amount))invalid('Còn món chưa có giá. Điền giá cho món đó, hoặc lưu cả hóa đơn thành một giao dịch.');
 const sum=items.reduce((s:bigint,i:any)=>s+BigInt(i.amount),0n);
 if(sum!==BigInt(input.rows[0].amount))invalid('Các món cộng lại chưa bằng tổng hóa đơn nên chưa tách được. Sửa giá món, hoặc lưu cả hóa đơn thành một giao dịch.');
 return items;
}
export async function screenshotOperation(tx:Tx,config:Config,a:Actor,req:Envelope,recognized?:OcrResult):Promise<any> {
 const i=req.input;
 if(req.operationId==='scanScreenshot'){
  if(!recognized)return fail('OCR_UNAVAILABLE',503);
  const {w,account,bytes}=await scanAccess(tx,a,req),id=token();
  const {rows,items,notes,rawText}=buildDraft(recognized.reading,vnToday(a.now));
  const output={id,accountId:account.id,engine:recognized.engine,language:recognized.language,imageDigest:sha(bytes),rawText,expiresAt:new Date(a.now+86400000).toISOString(),rows,items,notes};
  // Không lưu ảnh (FR-TXN-05 mục 5): bản nháp chỉ giữ chữ đã đọc và dấu vân tay của ảnh, tự hết hạn sau 24 giờ.
  await tx.query('INSERT INTO fw_business.import_previews VALUES($1,$2,$3,$4,$5,$6)',[w.id,id,a.identity.id,w.version,output.expiresAt,{screenshot:output,reading:recognized.reading,readingVersion:READING_VERSION}]);
  return {data:output,version:w.version};
 }
 const w=await authorizeWorkspace(tx,a,req);
 return command(tx,config,a.identity.id,req,w.version,async()=>{
  const preview=await tx.one('SELECT * FROM fw_business.import_previews WHERE workspace_id=$1 AND id=$2 AND subject_id=$3',[w.id,i.scanId,a.identity.id]),scan=preview?.payload.screenshot;
  if(!scan)fail('NOT_FOUND',404);if(Date.parse(preview!.expires_at)<=await tx.now())fail('PREVIEW_EXPIRED',409);
  if(new Set(i.rows.map((r:any)=>r.index)).size!==i.rows.length)fail('SELECTION_INVALID');
  const account=await object(tx,w.id,'accounts',scan.accountId);if(account.payload.archived)fail('ACTION_NOT_ALLOWED');
  const today=vnToday(a.now),items=reviewedItems(i,scan);
  const earliest=account.payload.openingDate>w.tracking_start?account.payload.openingDate:w.tracking_start;
  const outside=i.rows.find((row:any)=>row.date<earliest||row.date>today);
  if(outside){
   const error=new ApiError('VALIDATION',400);
   error.message=`Giao dịch ${outside.index+1} ngày ${outside.date} nằm ngoài thời gian ghi nhận của tài khoản (${earliest} đến ${today}). Bỏ chọn dòng này hoặc kiểm tra lại ngày bắt đầu và số dư đầu kỳ của tài khoản.`;
   throw error;
  }
  const saved:any[]=[],duplicates:any[]=[];let currentVersion=w.version;
  for(const row of i.rows){
   const original=scan.rows.find((r:any)=>r.index===row.index);if(!original)fail('SELECTION_INVALID');
   if(original.warnings.some((s:string)=>s.startsWith('BLOCKED:')))fail('SCREENSHOT_REVIEW_REQUIRED',409);
   if(row.bankAccount!==original.bankAccount||row.bank!==original.bank)fail('SCREENSHOT_ACCOUNT_MISMATCH',409);
   const wallets=['ZaloPay','MoMo','VNPay','ShopeePay'];
   if(i.confirmAccount!==true&&row.bank&&!wallets.includes(row.bank)&&account.payload.kind!=='bank')fail('SCREENSHOT_ACCOUNT_MISMATCH',409);
   const previous=(await tx.query("SELECT DISTINCT payload->'content'->'normalizedFields'->>'bankAccount' AS number,payload->'content'->'normalizedFields'->>'bank' AS bank FROM fw_business.evidence WHERE workspace_id=$1 AND payload->>'sourceId'='screenshot-owner' AND payload->'content'->'normalizedFields'->>'accountId'=$2 LIMIT 30",[w.id,account.id])).rows;
   // AI có thể chép nhầm tên ngân hàng hay số tài khoản, nên người dùng được xác nhận là đã chọn đúng tài khoản.
   if(i.confirmAccount!==true)for(const p of previous)if(!accountCompatible(p.number??'',row.bankAccount)||p.bank&&row.bank&&bankIdentity(p.bank)!==bankIdentity(row.bank))fail('SCREENSHOT_ACCOUNT_MISMATCH',409);
   if(i.confirmAccount!==true&&row.bankAccount&&!/[*x•]/i.test(row.bankAccount)){
    const bindings=(await tx.query("SELECT DISTINCT payload->'content'->'normalizedFields'->>'accountId' AS account_id,payload->'content'->'normalizedFields'->>'bank' AS bank FROM fw_business.evidence WHERE workspace_id=$1 AND payload->>'sourceId'='screenshot-owner' AND payload->'content'->'normalizedFields'->>'bankAccount'=$2",[w.id,row.bankAccount])).rows;
    for(const binding of bindings)if(binding.account_id!==account.id&&binding.bank&&row.bank&&bankIdentity(binding.bank)===bankIdentity(row.bank))fail('SCREENSHOT_ACCOUNT_MISMATCH',409);
   }
   const event={kind:row.kind,amount:{value:row.amount,currency:'VND'},date:row.date,accountId:account.id,description:row.description,category:row.category||'Chưa phân loại',posting:'posted',reference:row.reference||null};
   if(!validator('createEventInput')(event)||event.date>today||event.date<w.tracking_start||event.date<account.payload.openingDate)fail('VALIDATION');
   // Scan identity makes retries and a resubmission after editing harmless. Reference and business fingerprint cover overlapping images/CSV/manual sources.
   const scanFingerprint=sha(jcs({scanId:scan.id,index:row.index}));
   const imageFingerprint=sha(jcs({imageDigest:scan.imageDigest,index:row.index,amount:original.amount,kind:original.kind,date:original.date,time:original.time,reference:original.reference}));
   const fingerprint=sha(jcs({source:'screenshot-v1',bank:bankIdentity(row.bank),bankAccount:row.bankAccount,date:row.date,time:row.time,amount:row.amount,kind:row.kind,reference:row.reference,...(!row.reference?{description:row.description.normalize('NFC').replace(/\s+/g,' ').trim()}:{} )}));
   const exact=await tx.one('SELECT event_id FROM fw_business.import_dedupe WHERE workspace_id=$1 AND account_id=$2 AND fingerprint IN($3,$4) LIMIT 1',[w.id,account.id,scanFingerprint,imageFingerprint]);
   if(exact){duplicates.push({index:row.index,eventId:exact.event_id});continue;}
   const old=await tx.one('SELECT event_id FROM fw_business.import_dedupe WHERE workspace_id=$1 AND account_id=$2 AND fingerprint=$3',[w.id,account.id,fingerprint]);
   const referenceMatch=row.reference?await tx.one("SELECT id FROM fw_finance.event_heads WHERE workspace_id=$1 AND payload->>'accountId'=$2 AND payload->>'reference'=$3 ORDER BY id LIMIT 1",[w.id,account.id,row.reference]):null;
   if(referenceMatch||old&&row.reference){duplicates.push({index:row.index,eventId:old?.event_id??referenceMatch!.id});continue;}
   if(old&&!row.reference&&i.confirmSimilar!==true)fail('SCREENSHOT_POSSIBLE_DUPLICATE',409);
   const isCrossSourceCandidate=!row.reference||!row.bank;
   const savedIds=saved.map((x:any)=>x.eventId);
   const crossMatch=await tx.one(`SELECT id FROM fw_finance.event_heads WHERE workspace_id=$1 AND payload->>'accountId'=$2 AND payload->>'kind'=$3 AND payload->'amount'->>'value'=$4 AND payload->>'posting'='posted' AND NOT (id = ANY($7::text[])) AND ($6 OR COALESCE(payload->>'reference','')='') AND ABS((payload->>'date')::date - $5::date) <= (CASE WHEN ($6 OR COALESCE(payload->>'reference','')='') THEN 1 ELSE 0 END) ORDER BY id LIMIT 1`,[w.id,account.id,row.kind,row.amount,row.date,isCrossSourceCandidate,savedIds]);
   // Hóa đơn đã tách theo món không còn giao dịch nào mang số tiền tổng, nên đối chiếu thêm với bằng chứng của lần tách.
   const splitMatch=await tx.one("SELECT id FROM fw_business.evidence WHERE workspace_id=$1 AND payload->>'sourceId'='screenshot-owner' AND payload->'content'->'normalizedFields'->>'split'='true' AND payload->'content'->'normalizedFields'->>'accountId'=$2 AND payload->'content'->'normalizedFields'->>'kind'=$3 AND payload->'content'->'normalizedFields'->>'amount'=$4 AND ABS((payload->'content'->'normalizedFields'->>'date')::date-$5::date)<=1 LIMIT 1",[w.id,account.id,row.kind,row.amount,row.date]);
   if((crossMatch||splitMatch)&&i.confirmSimilar!==true)fail('SCREENSHOT_POSSIBLE_DUPLICATE',409);
   // Một giao dịch cho cả dòng, hoặc mỗi món một giao dịch. Tất cả nằm trong cùng một transaction: lỗi một món thì không ghi món nào.
   const merchant=row.description.split(' · ')[0].slice(0,80),evidenceId=token(),eventIds:string[]=[];
   const postings=i.split?items.map(item=>({...event,amount:{value:item.amount,currency:'VND'},description:`${merchant} · ${item.name}`,category:item.category,reference:row.reference?`${row.reference.slice(0,76)}-${item.lineNo}`:null})):[event];
   for(const posting of postings){
    const current=await object(tx,w.id,'accounts',account.id);
    const result=await applyFinance(tx,a,{...w,version:currentVersion},{...req,operationId:'createEvent',input:{...posting,evidenceIds:[evidenceId],screenshotId:scan.id,sourceId:'screenshot-owner',occurredTime:row.time},mutation:{...req.mutation!,expectedObjectVersions:{[account.id]:current.version}}});
    currentVersion=result.version;eventIds.push(result.data.affectedIds.find((id:string)=>id!==account.id));
   }
   const eventId=eventIds[0]!;
   await tx.query('INSERT INTO fw_business.evidence VALUES($1,$2,$3)',[w.id,evidenceId,{id:evidenceId,sourceId:'screenshot-owner',kind:'import',recordedAt:new Date(a.now).toISOString(),observedDate:row.date,reference:row.reference||null,subjectRefs:[...eventIds.map(id=>({type:'event',id})),{type:'account',id:account.id}],content:{format:'normalized_event',normalizedFields:{...row,accountId:account.id,scanId:scan.id,imageDigest:scan.imageDigest,rawText:scan.rawText,engine:scan.engine,language:scan.language,mode:i.mode,parserVersion:READING_VERSION,original,...(i.split?{split:true}:{})}}}]);
   if(!i.split)for(const item of items.filter(x=>x.amount)){
    const {normalized,needTier}=itemColumns(item),unitPrice=(scan.items as ReceiptItem[]).find(x=>x.lineNo===item.lineNo)?.unitPrice||'0';
    await tx.query('INSERT INTO fw_commerce.receipt_line_items(workspace_id,id,event_id,line_no,sku_code,item_name,normalized_item,category,need_tier,quantity,unit_price_vnd,line_total_vnd) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[w.id,token(),eventId,item.lineNo,scan.items.find((x:any)=>x.lineNo===item.lineNo).sku,item.name,normalized,item.category,needTier,item.quantity,unitPrice,item.amount]);
   }
   for(const key of [scanFingerprint,imageFingerprint,fingerprint])await tx.query('INSERT INTO fw_business.import_dedupe VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[w.id,account.id,key,eventId]);
   for(const id of eventIds)saved.push({index:row.index,eventId:id});
  }
  return {data:{scanId:scan.id,saved,duplicates},version:currentVersion};
 });
}
