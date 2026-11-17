import {quoteInput} from '../../finweave-web/src/services/quote-input.ts';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {mkdir,writeFile} from 'node:fs/promises';
import {startCluster} from './runtime-cluster.ts';
import {buildApp} from '../src/runtime/app.ts';
import {contract,revision,validator} from '../src/runtime/contracts.ts';
import {token} from '../src/runtime/crypto.ts';
const cluster=await startCluster('screenshots-test-'+Date.now()),pool=new Pool({connectionString:cluster.configs.user.databaseUrl,max:4});
const notice=(amount='-10,000',ref='TEST-001',number='1234567890')=>`BIDV xin thong bao toi Quy khach\nThoi gian giao dich: 14:58 03/11/2026\nTai khoan thanh toan: ${number}\nSo tien GD: ${amount} VND\nSo du cuoi: 999,000 VND\nNoi dung giao dich: Giao dich thu nghiem\nMa giao dich: ${ref}`;
let text=notice()+'\n'+notice('+10,000','TEST-002'),ocrCalls=0,auth:any,workspace:string|null=null,version=0;
let failNextMail=true;
const mails:any[]=[],groups:string[]=[],app=await buildApp(cluster.configs.user,pool,{async send(m){if(failNextMail){failNextMail=false;throw Error('TEST_MAIL_FAILURE');}mails.push(m);} },()=>{},{async recognizeScreenshot(){ocrCalls++;return {text,engine:'test-ocr',language:'en-US'};}});
app.addHook('onError',async(_req,_res,e)=>{if(!(e as any).status)console.error(e.message);});
const check=(s:string)=>{groups.push(s);console.log('PASS '+s);};
const path=(op:string)=>Object.entries(contract.paths).find(([,p]:any)=>p.post.operationId===op)![0];
function request(op:string,input:any,w=workspace){return {contractVersion:'2.0.0',requestId:token(),operationId:op,workspaceId:w,input,mutation:contract.components.schemas[op+'Request'].properties.mutation.type==='null'?null:{idempotencyKey:token(),expectedWorkspaceVersion:w?version:null,expectedObjectVersions:{},previewToken:null}};}
async function send(req:any,owner=auth){const res=await app.inject({method:'POST',url:path(req.operationId),payload:req,headers:{'content-type':'application/json','x-fw-contract-revision':revision,'x-fw-client':'web',origin:cluster.configs.user.origin,...owner}});const body:any=res.json();assert(!!validator(res.statusCode===200?req.operationId+'Reply':'Error')(body as unknown),JSON.stringify(body));if(res.statusCode===200&&body.workspaceVersion!==null)version=Math.max(version,body.workspaceVersion);return {status:res.statusCode,body,headers:res.headers};}
async function call(op:string,input:any,w=workspace){return send(request(op,input,w));}
let png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(32)]).toString('base64');
const scan=async(accountId:string)=>{const res=await call('scanScreenshot',{accountId,mimeType:'image/png',imageBase64:png});assert.equal(res.status,200,JSON.stringify(res.body));return res.body.data;};
const input=(s:any,mode='auto')=>({scanId:s.id,mode,rows:s.rows.map(({warnings,...r}:any)=>({...r,category:'Chưa phân loại'}))});
async function addAccount(name:string,openingDate='2026-01-01'){const values={name,kind:'bank',opening:{value:'100000',currency:'VND'},openingDate},p=await call('previewMutation',{operationId:'createAccount',input:values,expectedWorkspaceVersion:version,expectedObjectVersions:{}}),r=request('createAccount',values);r.mutation!.previewToken=p.body.data.previewToken;const created=await send(r);assert.equal(created.status,200);return created.body.data.affectedIds[0];}
let passed=false;
try{
 const unauthorized=await call('scanScreenshot',{accountId:'none',mimeType:'image/png',imageBase64:png},'nonexistent');assert.equal(unauthorized.status,401);assert.equal(ocrCalls,0);check('unauthenticated request never reaches OCR');
 const password='Screenshot test password 2026!';
 const missing=await call('signIn',{email:'missing@owner.test',password,installationPublicKey:null},null);assert.equal(missing.status,401);assert.equal(missing.body.code,'INVALID_CREDENTIALS');assert.equal(mails.length,0);check('unknown email stays out of the OTP flow');
 const registration=request('registerIdentity',{email:'screenshots@owner.test',name:'Screenshot Test',password,passwordConfirmation:password,syntheticAcknowledgement:true,installationPublicKey:null},null);
 assert.equal((await send(registration)).status,503);
 let start=await send(registration);assert.equal(start.status,200);assert.equal(mails.length,1);check('mail failure is visible and the same registration request retries delivery');
 const wrong=await call('signIn',{email:'screenshots@owner.test',password:'incorrect password',installationPublicKey:null},null);assert.equal(wrong.status,401);assert.equal(mails.length,1);
 start=await call('signIn',{email:'screenshots@owner.test',password,installationPublicKey:null},null);assert.equal(start.status,200);assert.equal(mails.length,2);check('pending registration resumes through a real emailed OTP after a valid login');
 const verified=await call('verifyIdentityChallenge',{challengeId:start.body.data.challengeId,code:mails.at(-1).code},null);
 const cookies=verified.headers['set-cookie'] as string[];auth={cookie:cookies.map(x=>x.split(';')[0]).join('; '),'x-fw-csrf':cookies[1].split(';')[0].split('=')[1]};
 const ws=await call('createWorkspace',{trackingStart:'2026-01-01',currency:'VND',timezone:'Asia/Ho_Chi_Minh'},null);assert.equal(ws.status,200);workspace=ws.body.data.id;version=ws.body.data.version;
 const accountInput={name:'Test BIDV',kind:'bank',opening:{value:'100000',currency:'VND'},openingDate:'2026-01-01'};
 const preview=await call('previewMutation',{operationId:'createAccount',input:accountInput,expectedWorkspaceVersion:version,expectedObjectVersions:{}});
 const create=request('createAccount',accountInput);create.mutation!.previewToken=preview.body.data.previewToken;const account=(await send(create)).body.data.affectedIds[0];
 const before=version,s=await scan(account);assert.equal(version,before);assert.equal(s.rows.length,2);check('scan produces two independent rows with no financial effects');
 const save=request('saveScreenshot',input(s)),first=await send(save);assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(first.body.data.saved.length,2);
 let balance=await call('getAccount',{id:account});assert.equal(balance.body.data.balance.value.value,'100000');check('two opposite movements post atomically and preserve net balance');
 const replay=await send(save);assert.deepEqual(replay.body.data,first.body.data);const duplicate=await call('saveScreenshot',input(s));assert.equal(duplicate.body.data.duplicates.length,2);check('identical request and new request for same scan never double-post');
 const s2=await scan(account);assert.equal((await call('saveScreenshot',input(s2))).body.data.duplicates.length,2);check('overlapping/new screenshot with same references is deduplicated');
 const event=await call('getTransaction',{id:first.body.data.saved[0].eventId});assert.equal(event.body.data.evidenceIds.length,1);const evidence=await call('getEvidence',{id:event.body.data.evidenceIds[0]});assert.equal(evidence.status,200);assert.equal(evidence.body.data.content.normalizedFields.time,'14:58');check('saved transaction retains OCR evidence, timestamp, account and image digest');
 const changed=input(s);changed.rows[0].amount='20000';const newReq=await call('saveScreenshot',changed);assert.equal(newReq.status,409);check('automatic mode refuses edited financial fields');
 text=notice('-5,000','TEST-003')+'\n'+notice('-7,000','TEST-004');const atomic=await scan(account),bad=input(atomic,'reviewed');bad.rows[1].date='2099-01-01';const countBefore=Number((await cluster.admin.query("SELECT count(*) FROM fw_finance.event_heads WHERE payload->>'kind'<>'opening'")).rows[0].count);assert.equal((await call('saveScreenshot',bad)).status,400);assert.equal(Number((await cluster.admin.query("SELECT count(*) FROM fw_finance.event_heads WHERE payload->>'kind'<>'opening'")).rows[0].count),countBefore);check('one invalid row rolls back the whole selected batch');
 text=notice('8,000','TEST-005');const unsigned=await scan(account);assert(unsigned.rows[0].warnings.length);assert.equal((await call('saveScreenshot',input(unsigned))).status,400);const corrected=input(unsigned,'reviewed');corrected.rows[0].kind='expense';assert.equal((await call('saveScreenshot',corrected)).status,200);check('unsigned amount waits for review and can be corrected explicitly');
 text=notice('-6,000','TEST-006','9999999999');const mismatch=await scan(account);assert.equal((await call('saveScreenshot',input(mismatch))).status,409);check('different bank account cannot be silently mapped to the same local account');
 const secondInput={...accountInput,name:'Second test bank'},secondPreview=await call('previewMutation',{operationId:'createAccount',input:secondInput,expectedWorkspaceVersion:version,expectedObjectVersions:{}}),secondRequest=request('createAccount',secondInput);secondRequest.mutation!.previewToken=secondPreview.body.data.previewToken;const secondAccount=(await send(secondRequest)).body.data.affectedIds[0];
 text=notice('-6,000','TEST-008');const reverseMismatch=await scan(secondAccount);assert.equal((await call('saveScreenshot',input(reverseMismatch))).status,409);check('one source bank account cannot be bound to two different local accounts');
 text=notice('-6,000','TEST-007')+'\nGiao dich that bai';const failed=await scan(account);assert.equal((await call('saveScreenshot',input(failed,'reviewed'))).status,409);check('failed transaction is blocked even after manual review');
 const missingCsrf=request('saveScreenshot',input(s));assert.equal((await send(missingCsrf,{cookie:auth.cookie})).status,403);check('saving requires the owner session and CSRF protection');
 const stale=request('saveScreenshot',input(s));stale.mutation!.expectedWorkspaceVersion=0;assert.equal((await send(stale)).status,409);check('stale saves cannot overwrite concurrent financial changes');
 const expired=await scan(account);await cluster.admin.query('ALTER TABLE fw_business.import_previews DISABLE TRIGGER immutable');try{await cluster.admin.query("UPDATE fw_business.import_previews SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[expired.id]);}finally{await cluster.admin.query('ALTER TABLE fw_business.import_previews ENABLE TRIGGER immutable');}assert.equal((await call('saveScreenshot',input(expired))).status,409);check('expired scan cannot create a transaction');
 text='Số dư TK VCB 1234567890 +12,000 VND lúc 03-11-2026 14:58:03. Số dư 10,000 VND. Ref VCB-TEST-001.Thu nghiem';const vcb=await scan(secondAccount);assert.equal(vcb.rows[0].bank,'VCB');assert.equal((await call('saveScreenshot',input(vcb))).status,200);check('same account digits in different banks are separate; VCB layout saves automatically');
 const maskedAccount=await addAccount('Bank selected for masked notification');
 text='29/10/2026\nThong bao bien dong so du\nTK 68xxx106|GD: -400,000VND 29/10/26\n10:49 |SD: 0VND|ND: Chuyen thu nghiem\nThong bao bien dong so du\nTK 68xxx106|GD: +400,000VND 29/10/26\n10:48 |SD: 400,000VND|ND: Nhan thu nghiem';
 const masked=await scan(maskedAccount);assert.equal(masked.rows.length,2);assert(masked.rows.every((r:any)=>r.warnings.length===0));assert.equal((await call('saveScreenshot',input(masked))).body.data.saved.length,2);check('masked accounts, shared date header and missing reference can auto-save to the selected account');
 const maskedRepeat=await scan(maskedAccount);assert.equal((await call('saveScreenshot',input(maskedRepeat))).body.data.duplicates.length,2);check('same image without reference is deduplicated by image and extracted transaction identity');
 png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(32,2)]).toString('base64');const similar=await scan(maskedAccount),similarAuto=await call('saveScreenshot',input(similar));assert.equal(similarAuto.status,409);assert.equal(similarAuto.body.code,'SCREENSHOT_POSSIBLE_DUPLICATE');assert.equal((await call('saveScreenshot',input(similar,'reviewed'))).status,409);check('a different image with similar reference-less transactions requires an explicit duplicate decision');
 assert.equal((await call('saveScreenshot',{...input(similar,'reviewed'),confirmSimilar:true})).body.data.saved.length,2);check('reviewer can explicitly confirm that similar transactions are distinct without weakening automatic mode');
 const unseenAccount=await addAccount('Unseen bank');text='Bank: FutureBank\nAccount: 5556667770\nCredited: 35,000 VND\n2026-11-03 13:14:15\nReference: FUTURE-001';const unseen=await scan(unseenAccount);assert.equal(unseen.rows[0].warnings.length,0);assert.equal((await call('saveScreenshot',input(unseen))).status,200);check('a bank absent from the alias dictionary uses the same automatic save path');
 const cardAccount=await addAccount('Date card bank');text='17:06\n12/10/2026 • 04:33\nThời gian: 12/10/2026 04:33\nTài khoản: 8877665544\nGiao dịch: -10,011 VND\nSố dư hiện tại: 0 VND\nNội dung: Thanh toan thu nghiem';const card=await scan(cardAccount);assert.equal(card.rows[0].time,'04:33');assert.equal((await call('saveScreenshot',input(card))).status,200);check('date-card layout records movement rather than ending balance and ignores phone status time');
 const lateAccount=await addAccount('Late opening date','2026-11-17');
 text=Array.from({length:7},(_,index)=>notice('+1,000','LATE-'+index,'5566778899').replace('03/11/2026',index<4?'17/11/2026':'13/11/2026')).join('\n');
 const lateScan=await scan(lateAccount),lateInput=input(lateScan,'reviewed');
 const beforeLate=Number((await cluster.admin.query('SELECT count(*) FROM fw_finance.event_heads')).rows[0].count);
 const rejected=await call('saveScreenshot',lateInput);assert.equal(rejected.status,400);assert(rejected.body.message.includes('2026-11-17'));
 assert.equal(Number((await cluster.admin.query('SELECT count(*) FROM fw_finance.event_heads')).rows[0].count),beforeLate);
 const validRows=lateInput.rows.filter((row:any)=>row.date>='2026-11-17');const savedValid=await call('saveScreenshot',{...lateInput,rows:validRows});assert.equal(savedValid.status,200);assert.equal(savedValid.body.data.saved.length,4);
 check('seven-row batch explains pre-opening dates without partial writes; selecting four valid rows succeeds');
 {
 const input={existingId:null,kind:'gold',catalogId:'manual-gold-9999',quantity:'6',date:'2026-11-17',cost:'88080000',profileConfirmed:true};
 let p=await call('previewHolding',input);assert.equal(p.status,200,JSON.stringify(p.body));
 let r=await call('confirmHolding',{...input,token:p.body.data.token,digest:p.body.data.digest});assert.equal(r.status,200,JSON.stringify(r.body));const id=r.body.data.id;
 const row=(await cluster.admin.query('SELECT * FROM fw_finance.holdings WHERE workspace_id=$1 AND id=$2',[workspace,id])).rows[0];
 const next={...input,existingId:id,catalogId:'gold-pnj-ring'};
 let req=request('previewHolding',next);req.mutation!.expectedObjectVersions={[id]:row.version};p=await send(req);assert.equal(p.status,200,JSON.stringify(p.body));
 req=request('confirmHolding',{...next,token:p.body.data.token,digest:p.body.data.digest});req.mutation!.expectedObjectVersions={[id]:row.version};r=await send(req);assert.equal(r.status,200,JSON.stringify(r.body));
 const after=(await cluster.admin.query('SELECT * FROM fw_finance.holdings WHERE workspace_id=$1 AND id=$2',[workspace,id])).rows[0];assert.equal(after.payload.cost.value,'88080000');assert.equal(after.payload.catalogId,'gold-pnj-ring');
 const moves=(await cluster.admin.query('SELECT quantity FROM fw_finance.holding_movements WHERE workspace_id=$1 AND holding_id=$2',[workspace,id])).rows;assert.equal(moves.length,1);assert.equal(Number(moves[0].quantity),6);
 const qi=quoteInput({id,price:'14460000',currency:'VND',unit:'chi',date:'2026-07-22',at:'2026-07-22T10:59:00+07:00',compatible:'true'},'2026-11-17T18:00:00+07:00');
 p=await call('previewMutation',{operationId:'recordPriceQuote',input:qi,expectedWorkspaceVersion:version,expectedObjectVersions:{[id]:after.version}});assert.equal(p.status,200,JSON.stringify(p.body));req=request('recordPriceQuote',qi);req.mutation!.expectedObjectVersions={[id]:after.version};req.mutation!.previewToken=p.body.data.previewToken;r=await send(req);assert.equal(r.status,200,JSON.stringify(r.body));
 const snapshot=await call('getPresentationSnapshot',{});assert.equal(snapshot.status,200,JSON.stringify(snapshot.body));const view=snapshot.body.data.data.holdings.find((h:any)=>h.id===id);assert.equal(view.catalogId,'gold-pnj-ring');assert.equal(view.quotes[0].price,'14460000');
 const holding=await call('getHolding',{id});assert.equal(holding.status,200,JSON.stringify(holding.body));
 const originalFetch=globalThis.fetch;globalThis.fetch=async(url,init)=>String(url).startsWith('https://edge-cf-api.pnj.io/')?new Response(JSON.stringify({updateDate:'17/11/2026 09:46:33',data:[{masp:'N24K',giamua:13240,giaban:13660}]}),{headers:{'Content-Type':'application/json'}}):originalFetch(url,init);
 try{
 const official=quoteInput({id,price:'13240000',currency:'VND',unit:'chi',date:'2026-11-17',at:'2026-11-17T02:46:33.000Z',sourceId:'pnj-official-00',compatible:'true'},'2026-11-17T18:00:00+07:00');
 const hv=holding.body.data.version;
 const tampered=await call('previewMutation',{operationId:'recordPriceQuote',input:{...official,price:{...official.price,value:'8540000'}},expectedWorkspaceVersion:version,expectedObjectVersions:{[id]:hv}});assert.equal(tampered.status,422,JSON.stringify(tampered.body));
 p=await call('previewMutation',{operationId:'recordPriceQuote',input:official,expectedWorkspaceVersion:version,expectedObjectVersions:{[id]:hv}});assert.equal(p.status,200,JSON.stringify(p.body));req=request('recordPriceQuote',official);req.mutation!.expectedObjectVersions={[id]:hv};req.mutation!.previewToken=p.body.data.previewToken;r=await send(req);assert.equal(r.status,200,JSON.stringify(r.body));
 const valued=await call('getHolding',{id});assert.equal(valued.status,200,JSON.stringify(valued.body));assert.equal(valued.body.data.valuation.value.value,'79440000');
 }finally{globalThis.fetch=originalFetch;}
 {
 const currentHolding=await call('getHolding',{id});const changed={...next,catalogId:'gold-btmc-ring'};
 req=request('previewHolding',changed);req.mutation!.expectedObjectVersions={[id]:currentHolding.body.data.version};p=await send(req);assert.equal(p.status,200,JSON.stringify(p.body));req=request('confirmHolding',{...changed,token:p.body.data.token,digest:p.body.data.digest});req.mutation!.expectedObjectVersions={[id]:currentHolding.body.data.version};r=await send(req);assert.equal(r.status,200,JSON.stringify(r.body));
 const originalFetch=globalThis.fetch;globalThis.fetch=async(url,init)=>String(url)==='https://btmc.vn/Home/BGiaVang'?new Response('<tr><td>NHẪN TRÒN TRƠN BẢO TÍN MINH CHÂU</td><td><b>999.9</b></td><td><b>13350</b></td><td><b>13750</b></td></tr>Cập nhật lúc 17/11/2026 11:08'):String(url).startsWith('https://api-finfo.vndirect.com.vn/')?new Response(JSON.stringify({data:[{code:'FPT',date:'2026-11-17',time:'11:30:06',close:49.4,pctChange:0,floor:'HOSE'}]}),{headers:{'Content-Type':'application/json'}}):originalFetch(url,init);
 try{
 const hv=(await call('getHolding',{id})).body.data.version;const official=quoteInput({id,price:'13350000',currency:'VND',unit:'chi',date:'2026-11-17',at:'2026-11-17T04:08:00.000Z',sourceId:'btmc-official',compatible:'true'},'2026-11-17T18:00:00+07:00');p=await call('previewMutation',{operationId:'recordPriceQuote',input:official,expectedWorkspaceVersion:version,expectedObjectVersions:{[id]:hv}});assert.equal(p.status,200,JSON.stringify(p.body));req=request('recordPriceQuote',official);req.mutation!.expectedObjectVersions={[id]:hv};req.mutation!.previewToken=p.body.data.previewToken;r=await send(req);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal((await call('getHolding',{id})).body.data.valuation.value.value,'80100000');
 const stockInput={existingId:null,kind:'stock',catalogId:'manual-stock',quantity:'100',date:'2026-11-17',cost:'100000',profileConfirmed:true};p=await call('previewHolding',stockInput);assert.equal(p.status,200,JSON.stringify(p.body));r=await call('confirmHolding',{...stockInput,token:p.body.data.token,digest:p.body.data.digest});assert.equal(r.status,200,JSON.stringify(r.body));const stockId=r.body.data.id;let stockVersion=(await call('getHolding',{id:stockId})).body.data.version;
 const matchedStock={...stockInput,existingId:stockId,catalogId:'stock-fpt'};req=request('previewHolding',matchedStock);req.mutation!.expectedObjectVersions={[stockId]:stockVersion};p=await send(req);assert.equal(p.status,200,JSON.stringify(p.body));req=request('confirmHolding',{...matchedStock,token:p.body.data.token,digest:p.body.data.digest});req.mutation!.expectedObjectVersions={[stockId]:stockVersion};r=await send(req);assert.equal(r.status,200,JSON.stringify(r.body));stockVersion=(await call('getHolding',{id:stockId})).body.data.version;
 const stockQuote=quoteInput({id:stockId,price:'49400',currency:'VND',unit:'share',date:'2026-11-17',at:'2026-11-17T04:30:06.000Z',sourceId:'vndirect-official',compatible:'true'},'2026-11-17T18:00:00+07:00');p=await call('previewMutation',{operationId:'recordPriceQuote',input:stockQuote,expectedWorkspaceVersion:version,expectedObjectVersions:{[stockId]:stockVersion}});assert.equal(p.status,200,JSON.stringify(p.body));req=request('recordPriceQuote',stockQuote);req.mutation!.expectedObjectVersions={[stockId]:stockVersion};req.mutation!.previewToken=p.body.data.previewToken;r=await send(req);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal((await call('getHolding',{id:stockId})).body.data.valuation.value.value,'4940000');
 }finally{globalThis.fetch=originalFetch;}
 }
 check('gold profiles preserve cost and quantity; PNJ, BTMC and VNDIRECT prices are verified and persisted');
 }
 passed=true;
 console.log('PASS '+groups.length+' screenshot integration groups');
}finally{
 await app.close();await pool.end();await cluster.stop();
 const dir='../docs/execution/evidence/screenshots-2026-11-03';await mkdir(dir,{recursive:true});await writeFile(dir+'/'+Date.now()+'.json',JSON.stringify({groups,scope:'synthetic HTTP/PostgreSQL; OCR injected; real OCR verified separately',passed},null,2));
}
