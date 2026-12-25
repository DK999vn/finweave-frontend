import {useView} from '../app/view';
import {action} from '../app/actions';
import {useForecast} from '../app/forecast-context';
import {forecastBaseline} from '../domain/forecast';
import {useState,useMemo,useRef,useEffect} from 'react';
import {Controller,useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {z} from 'zod';
import {Button,Modal,Evidence} from './ui';
import {useApp,MoneyValue} from '../app/context';
import {previewAction, simulatePlanningDraft} from '../services/presentation';
import {ApiError, dataMode} from '../services/api';
import {syncBackendMerchantLearn} from '../services/privacy-api';
import {addLearnedMerchantAlias} from '../domain/data-governance';
import {extractCounterparty, loadTagRules, upsertTagRule} from '../domain/tag-rules';
import type {Command,Store} from '../domain/model';
import {overdraftWarning} from '../domain/balance-warning';
import {fieldIssues} from '../domain/form-rules';
import {parseQuantity} from '../domain/quantity-input';
import {fmtDate} from '../domain/selectors';
import {maskMoneyInText} from '../domain/privacy-mask';
import {MoneyInput} from './MoneyInput';
import {PlanningPreview} from './PlanningResults';

export type Field={key:string;label:string;/** Nhãn đổi theo lựa chọn khác trong form. */labelFor?:(v:Record<string,string>)=>string;/** Ngày muộn nhất được chọn (ô ngày). */max?:string;type?:'text'|'money'|'quantity'|'date'|'select'|'textarea';options?:{value:string;label:string}[];optionsFor?:(v:Record<string,string>)=>{value:string;label:string}[];required?:boolean;hint?:string;initial?:string;/** Giá trị đi theo ô khác cho tới khi người dùng tự sửa ô này. */follow?:(v:Record<string,string>)=>string|undefined;when?:(v:Record<string,string>)=>boolean};
export type ActionSpec={title:string;kind:string;fields:Field[];data?:Record<string,string>;description?:string;onDone?:(command?:Command,store?:Store)=>void;/** Không cần nhập gì: mở ra là tính và hiện ngay bước xem trước. */skipForm?:boolean};
export function ActionForm({spec,onClose}:{spec:ActionSpec;onClose:()=>void}){
 const {store,perform,masked,refetch,period}=useApp();const {setAction}=useView();const {settings:forecastSettings}=useForecast();
 const busyLock=useRef(false),previewFocus=useRef<HTMLDivElement>(null);
 const [step,setStep]=useState<'form'|'preview'>('form'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false),[learnRule,setLearnRule]=useState(false);
 const [overdraft,setOverdraft]=useState('');
 const [command,setCommand]=useState<Command>(),[proposal,setProposal]=useState<Store>(),[previewBase,setPreviewBase]=useState<Store>();
 const [result,setResult]=useState<Awaited<ReturnType<typeof previewAction>>>();
 const planning=['plan','goal','simulate','allocate','goalAction','planArchive','planLink'].includes(spec.kind);
 const schema=useMemo(()=>z.object(Object.fromEntries(spec.fields.map(f=>[f.key,z.string()]))).superRefine((data,ctx)=>{
  for(const issue of fieldIssues(spec.fields,data))ctx.addIssue({code:'custom',path:[issue.key],message:issue.message});
 }),[spec]);
 const {register,control,handleSubmit,watch,setValue,setError:setFieldError,formState:{errors,dirtyFields}}=useForm<Record<string,string>>({resolver:zodResolver(schema),defaultValues:Object.fromEntries(spec.fields.map(f=>[f.key,f.initial||'']))});
 const values=watch();
 useEffect(()=>{for(const field of spec.fields){if(!field.optionsFor||field.when&&!field.when(values))continue;const opts=field.optionsFor(values);if(!opts.some(o=>o.value===values[field.key]))setValue(field.key,opts[0]?.value??'');}},[values.kind,values.account,spec,setValue]);
 useEffect(()=>{for(const field of spec.fields){if(!field.follow||dirtyFields[field.key])continue;const next=field.follow(values);if(next!==undefined&&next!==values[field.key])setValue(field.key,next);}},[JSON.stringify(values),spec,setValue]);
 const review=async(data:Record<string,string>)=>{
  if(!store||busyLock.current)return;
  busyLock.current=true;setBusy(true);setError('');setUncertain(false);
  try{
   const normalized={...spec.data,...data};
   for(const field of spec.fields)if(field.type==='quantity'&&normalized[field.key])normalized[field.key]=parseQuantity(normalized[field.key])??normalized[field.key];
   if(spec.kind==='event'&&normalized.kind==='transfer')normalized.category='Chuyển tiền';
   if(spec.kind==='event'&&normalized.kind==='investment')normalized.category='Đầu tư';
   if(spec.kind==='plan'){
    if(normalized.recurrence==='once'){normalized.end=normalized.date;normalized.day=normalized.date.slice(-2);}
    if(normalized.kind==='investment')normalized.category='Đầu tư';
    normalized.reason||='Lưu kế hoạch';
   }
   if(spec.kind==='goal'){
    normalized.reason||='Lưu mục tiêu';
    if(normalized.criterion==='independence'){
     const expense=Number(forecastSettings.expense??forecastBaseline(store).expense);
     if(expense<=0)throw Error('Nhập mức chi tiêu trong Giả định trước khi đặt mục tiêu độc lập tài chính.');
     normalized.target=Math.round(expense*12*Number(normalized.expenseMultiple||25)).toFixed(0);normalized.targetBasis='today';
    }
   }
   if(spec.kind==='goalAction'&&normalized.action==='achieved'){
    normalized.assessedExpense=String(forecastSettings.expense??Math.round(forecastBaseline(store).expense));
    normalized.assessedDebt=forecastSettings.debt??'';
   }
   const c:Command={kind:spec.kind,data:normalized,key:spec.kind==='import'&&spec.data?.batch?spec.data.batch:crypto.randomUUID(),version:store.version};
   const proposed=simulatePlanningDraft(store,c);
   const r=await previewAction(c,store,period);
   setCommand(c);setProposal(proposed);setPreviewBase(store);setResult(r);setOverdraft(overdraftWarning(store,c));setStep('preview');
   requestAnimationFrame(()=>{previewFocus.current?.focus();previewFocus.current?.closest('.dialog-content')?.scrollTo({top:0});});
  }catch(e){
   const issues=(e as {fieldErrors?:{path?:unknown[];field?:string;message?:string}[]}).fieldErrors||[];
   let first='';
   for(const issue of issues){const path=issue.path?.map(String)||issue.field?.split('.')||[];const field=spec.fields.find(f=>path.includes(f.key));if(field){setFieldError(field.key,{type:'server',message:issue.message?.includes('VND nguyên')?issue.message:'Kiểm tra '+field.label.toLowerCase()+'.'});first||=field.key;}}
   if(first)requestAnimationFrame(()=>document.getElementById('field-'+first)?.focus());
   setError((e as Error).message);
  }finally{setBusy(false);busyLock.current=false;}
 };
 const confirm=async()=>{
  if(!command||busyLock.current)return;
  busyLock.current=true;setBusy(true);setError('');
  try{
   const saved=await perform(command);
   if(learnRule&&spec.kind==='category'&&spec.data?.id&&store){
    const ev=store.events.find(x=>x.id===spec.data?.id);
    const cat=String(values.category||'').trim();
    if(ev&&cat){
     const rawPattern=extractCounterparty(ev.description)||ev.description.replace(/^\[#[^\]]+\]\s*/g,'').slice(0,32).toUpperCase().trim();
     const canonicalName=ev.description.replace(/^\[#[^\]]+\]\s*/g,'').split(/\s*[-–|]\s*/)[0].trim()||rawPattern;
     if(rawPattern){
      upsertTagRule(loadTagRules(),{pattern:rawPattern,category:cat,customTag:'',kind:ev.kind==='income'?'income':'expense'});
      if(dataMode==='backend'){await syncBackendMerchantLearn({rawPattern,canonicalName,defaultCategory:cat}).catch(()=>addLearnedMerchantAlias(rawPattern,canonicalName,cat));}
      else{addLearnedMerchantAlias(rawPattern,canonicalName,cat);}
     }
    }
   }
   spec.onDone?.(command,saved);onClose();
  }
  catch(e){setUncertain(e instanceof ApiError&&(e.status===0||e.status>=500));setError((e as Error).message);}
  finally{setBusy(false);busyLock.current=false;}
 };
 const recover=async()=>{
  if(!store||busyLock.current)return;
  busyLock.current=true;setBusy(true);
  try{await perform({kind:'fault',data:{mode:'none'},version:store.version,key:crypto.randomUUID()});setError('');}
  catch(e){setError((e as Error).message);}
  finally{busyLock.current=false;setBusy(false);}
 };
 useEffect(()=>{if(spec.skipForm&&step==='form'&&!error&&!masked&&store)void review({});},[spec,step,error,masked,Boolean(store)]);
 const recompute=async()=>{setBusy(true);await refetch();setBusy(false);setError('');setStep('form');};
 const back=()=>{setStep('form');setError('');requestAnimationFrame(()=>document.getElementById('field-'+spec.fields[0]?.key)?.focus());};
 return <Modal open className={planning?'planning-dialog':''} lockClose={busy} onClose={onClose} title={maskMoneyInText(spec.title,masked)} description={spec.description!==undefined?maskMoneyInText(spec.description,masked):'Điền thông tin, xem trước số dư thay đổi thế nào rồi mới xác nhận. Bấm Hủy thì không có gì được lưu.'}>
  {planning&&<div className="planning-form-steps"><span>{step==='form'?<strong>1. Nhập thông tin</strong>:'1. Nhập thông tin'}</span><span>{step==='preview'?<strong>2. Xem dự tính</strong>:'2. Xem dự tính'}</span><span>3. Lưu</span></div>}
  {masked?<div className="notice">Đang ẩn thông tin tài chính. Đóng hộp thoại và bật hiển thị để nhập hoặc xem dự tính.</div>:spec.kind==='cashCount'&&store&&!store.accounts.some(a=>a.kind==='cash'&&!a.archived)?<div className="stack"><p className="notice warning">Chưa có tài khoản tiền mặt. Hãy tạo tài khoản Tiền mặt trước khi ghi thu, chi hoặc kiểm đếm.</p><Button variant="primary" onClick={()=>{const next=action(store,'account');next.fields=next.fields.map(f=>f.key==='kind'?{...f,initial:'cash'}:f.key==='name'?{...f,initial:'Tiền mặt'}:f);setAction(next);}}>Tạo tài khoản tiền mặt</Button></div>:spec.skipForm&&step==='form'?<div className="stack">{error?<><p className="notice error" role="alert">{error}</p><div className="dialog-footer"><Button onClick={onClose}>Đóng</Button><Button variant="primary" disabled={busy} onClick={()=>void recompute()}>Thử lại</Button></div></>:<p role="status">Đang tính…</p>}</div>:step==='form'?<form onSubmit={handleSubmit(review)} noValidate>
   <div className="form-grid">{spec.fields.filter(f=>!f.when||f.when(values)).map(f=>{
    const accessibility={'aria-invalid':!!errors[f.key],'aria-describedby':errors[f.key]?'error-'+f.key:f.hint?'hint-'+f.key:undefined};
    return <div className={`field ${f.type==='textarea'?'wide':''}`} key={f.key}>
     <label htmlFor={'field-'+f.key}>{f.labelFor?.(values)??f.label}{f.required?' *':''}</label>
     {f.type==='money'?<Controller control={control} name={f.key} render={({field})=><MoneyInput id={'field-'+f.key} name={field.name} inputRef={field.ref} onBlur={field.onBlur} disabled={busy} value={field.value} onValueChange={field.onChange} {...accessibility}/>}/>:f.type==='select'?<select disabled={busy} id={'field-'+f.key} {...register(f.key)} {...accessibility}>{(f.optionsFor?.(values)??f.options)?.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}</select>:f.type==='textarea'?<textarea disabled={busy} id={'field-'+f.key} {...register(f.key)} rows={3} {...accessibility}/>:<input disabled={busy} id={'field-'+f.key} {...register(f.key)} type={f.type==='date'?'date':'text'} max={f.max} inputMode={f.type==='quantity'?'decimal':undefined} {...accessibility}/>}
     {f.hint&&<span id={'hint-'+f.key} className="meta muted">{f.hint}</span>}{errors[f.key]&&<span id={'error-'+f.key} className="error">{errors[f.key]?.message as string}</span>}
    </div>;
   })}</div>
   {spec.kind==='category'&&<label className="row" style={{gap:8,marginTop:12}}><input type="checkbox" checked={learnRule} onChange={e=>setLearnRule(e.target.checked)} disabled={busy}/><span className="small">Nhớ quy tắc AI tự động phân loại cho thương hiệu này lần sau</span></label>}
   {planning&&<p className="planning-help" style={{marginTop:20}}>{spec.kind==='goal'?'Chọn lịch góp để xem khả năng đạt mục tiêu, số tiền còn thiếu và mức góp cần thiết.':spec.kind==='simulate'?'Kịch bản này sử dụng tiền đang có trong tài khoản. Để dự tính các khoản góp từ thu nhập tương lai, hãy điều chỉnh lịch góp của mục tiêu.':'Bước tiếp theo sẽ hiển thị lịch thực hiện, số dư dự tính và cảnh báo nếu tài khoản không đủ tiền.'}</p>}
   {error&&<div className="notice error" role="alert" style={{marginTop:16}}><p>{error}</p>{store?.fault!=='none'&&<Button type="button" disabled={busy} onClick={recover}>Khôi phục & giữ thông tin</Button>}</div>}
   <div className="dialog-footer"><Button type="button" disabled={busy} onClick={onClose}>Hủy</Button><Button variant="primary" disabled={busy} type="submit">{busy?'Đang tính…':planning?'Xem dự tính':'Xem tác động'}</Button></div>
  </form>:<div className="planning-review" ref={previewFocus} tabIndex={-1}>
   {planning&&previewBase&&proposal&&command?<><p className="planning-preview-label">Xem lại dự tính trước khi lưu.</p><PlanningPreview before={previewBase} after={proposal} command={command}/></>:<>
    <Evidence>Đây là bản xem trước, chưa có gì được lưu.</Evidence>
    {overdraft&&<p role="status" className="notice warning" style={{marginTop:12}}>{overdraft}</p>}
    {result?.note&&<p role="status" className={/có thể trùng|cảnh báo/i.test(result.note)?'notice warning':'notice info'}>{result.note}</p>}
    <div className="table-wrap" style={{marginTop:16}}><table><caption className="sr-only">Tác động trước và sau xác nhận, VND</caption><thead><tr><th>Chỉ tiêu (VND)</th><th className="num">Trước</th><th className="num">Sau</th></tr></thead><tbody>{(['cash','assets','income','net'] as const).map((k,i)=><tr key={k}><td>{['Tiền hiện có','Tổng tài sản','Thu nhập','Chi tiêu'][i]}</td><td className="num"><MoneyValue value={result?.before[k]??null}/></td><td className="num"><MoneyValue value={result?.after[k]??null}/></td></tr>)}</tbody></table></div>
    {store&&<p className="small muted" style={{marginTop:8}}>{dataMode==='backend'?`Thu nhập và Chi tiêu cộng từ ${fmtDate(store.tracking)} (ngày bắt đầu theo dõi) đến hôm nay.`:'Thu nhập và Chi tiêu tính trong kỳ đang xem.'}</p>}
   </>}
   {error&&<div className="notice error" role="alert"><p>{error}</p>{uncertain?<><p>Bấm Thử lại để kiểm tra. Nếu lần trước đã lưu rồi thì không ghi thêm lần nữa.</p><Button disabled={busy} onClick={confirm}>Thử lại</Button></>:<Button disabled={busy} onClick={()=>void recompute()}>Cập nhật dữ liệu & tính lại</Button>}</div>}
   <div className="dialog-footer">{!spec.skipForm&&<Button onClick={back} disabled={busy||uncertain}>Điều chỉnh</Button>}<Button onClick={onClose} disabled={busy}>Hủy</Button><Button variant="primary" disabled={busy} onClick={confirm}>{busy?'Đang lưu…':spec.kind==='goal'?'Lưu mục tiêu':spec.kind==='plan'?'Lưu kế hoạch':spec.kind==='simulate'?'Lưu kịch bản':'Xác nhận'}</Button></div>
  </div>}
 </Modal>;
}
