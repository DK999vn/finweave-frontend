// OCR text is untrusted data. Financial fields, rather than a bank allowlist, drive extraction.
export interface ScreenshotRow {
 index:number; amount:string; kind:'income'|'expense'|'unknown'; date:string; time:string;
 description:string; reference:string; bankAccount:string; bank:string; warnings:string[];
}
export const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
const normalize=(s:string)=>s.normalize('NFC').replace(/[−–—﹣]/g,'-').replace(/＋/g,'+').replace(/\u00a0/g,' ')
 .replace(/\b(?:sd|s0|s6)\s*du(?=\s|tk)/gi,'So du ')
 .replace(/(TK)([a-z]{2,24})(?=\s*[:#]?\s*[\d*])/gi,'$1 $2')
 .replace(/th[d0]i\s*gian/gi,'Thoi gian').replace(/t[ad]i\s+kho[ad]n/gi,'Tai khoan')
 .replace(/n[eéèê]i\s*dung/gi,'Noi dung').replace(/th[oö]ng\s*b[d0]o/gi,'Thong bao')
 .replace(/bi[eé]'?n\s+d[eé]ng/gi,'bien dong')
 .replace(/\b([1Il])([oO]):([oO]{2})(?=\s*-\s*\d{2}\/\d{2}\/\d{4})/g,'10:00')
 .replace(/([\dx*])[1Il](?=(?:GD|SD|ND|DEN|TU)\s*:)/gi,'$1\n')
 .replace(/(VND)[1Il](?=(?:GD|SD|ND|DEN|TU)\s*:)/gi,'$1\n')
 .replace(/\|/g,'\n');
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const addDays=(iso:string,days:number)=>new Date(Date.parse(iso+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const amountLabel='(?:so\\s*tien(?:\\s*(?:gd|cd|giao dich|thanh toan))?|gia tri(?: giao dich)?|giao dich|transaction amount|amount|phat sinh|ps|gd)';
const balanceTail=/(?:s[oö0d]\s*(?:d[uư]|dd)?(?:\s*(?:cuoi|kha dung|hien tai|con lai|vi))?|sd\s*(?:du\s*)?vi|sd\s*dur?\s*v[ilr]|available\s*balance|balance|sdc?|sdkd|t[oö0d]ng\s*(?:thu|chi|cong)|total(?:\s*(?:in|out))?)\s*[:=.]?\s*$/;
const credit=/(?:\bghi\s*co\b|\bcredit(?:ed)?\b|\bnhan(?: duoc)?\b|\btien\s*vao\b|\bcong\s*tien\b|\bcash\s*in\b)/;
const debit=/(?:\bghi\s*no\b|\bdebit(?:ed)?\b|\btru\s*tien\b|\btien\s*ra\b|\bda\s*(?:chi|thanh toan|chuyen)\b|\bwithdraw(?:al|n)?\b|\bcash\s*out\b)/;
const fieldEnd=/(?:ma\s*(?:giao dich|tham chieu)|so\s*tham chieu|ref(?:erence)?(?=\s|:|$)|transaction\s*(?:id|reference)|so\s*du|balance|noi\s*dung|\bnd\s*:|description|tai\s*khoan|\btk\b|ngan\s*hang|bank\s*:|ngay\s*giao dich|thoi\s*gian)/;
const refLabel=/(?:ma\s*(?:giao dich|tham chieu|gd)|so\s*tham chieu|\bref(?:erence)?\b|transaction\s*(?:id|reference)|trans\s*id|trace(?:\s*id)?)\s*[:#.]?\s*/i;
// Aliases only improve display names. An unseen bank uses the same extraction path.
const bankAliases:[string,RegExp][]=[
 ['VCB',/\b(?:vcb|vietcombank)\b/],['BIDV',/\bbidv\b/],['VietinBank',/\b(?:vietinbank|vietin bank|ctg)\b/],
 ['MB',/\b(?:mbbank|mb bank|mb)\b/],['Techcombank',/\b(?:techcombank|tcb)\b/],['ACB',/\bacb\b/],
 ['VPBank',/\b(?:vpbank|vp bank)\b/],['TPBank',/\b(?:tpbank|tp bank)\b/],['Sacombank',/\bsacombank\b/],
 ['Agribank',/\bagribank\b/],['HDBank',/\bhdbank\b/],['SHB',/\bshb\b/],['VIB',/\bvib\b/],['MSB',/\bmsb\b/],
 ['OCB',/\bocb\b/],['SeABank',/\bseabank\b/],['Eximbank',/\beximbank\b/],['LPBank',/\b(?:lpbank|lienvietpostbank)\b/],
 ['Bac A Bank',/\bbac\s*a\s*bank\b/],['Nam A Bank',/\bnam\s*a\s*bank\b/],['Shinhan',/\bshinhan\b/],
 ['HSBC',/\bhsbc\b/],['Standard Chartered',/\bstandard\s*chartered\b/],['UOB',/\buob\b/],
 ['ZaloPay',/\b(?:zalopay|vizalopay|vi\s*zalopay)\b/],['MoMo',/\bmomo\b/],['VNPay',/\bvnpay\b/],['ShopeePay',/\bshopeepay\b/],
];
export function parseVnd(raw:string):string|null {
 let s=raw.trim();
 if(/\s/.test(s)){if(!/^\d{1,3}(?: \d{3})+$/.test(s))return null;s=s.replace(/ /g,'');}
 if(/^\d{1,3}(?:[.,]\d{3})+[.,]00$/.test(s))s=s.slice(0,-3);
 else if(/^\d+[.,]00$/.test(s))s=s.slice(0,-3);
 if(!/^\d+$/.test(s)&&!/^\d{1,3}(?:,\d{3})+$/.test(s)&&!/^\d{1,3}(?:\.\d{3})+$/.test(s))return null;
 s=s.replace(/[.,]/g,'').replace(/^0+(?=\d)/,'');return /^[1-9]\d{0,17}$/.test(s)?s:null;
}
interface MoneyCandidate {start:number;end:number;amount:string;sign:string;currency:string;context:string;repaired?:boolean;rawMatch:string}
function moneyCandidates(text:string):MoneyCandidate[] {
 const normalized=fold(text),items:MoneyCandidate[]=[];
 const add=(m:RegExpMatchArray,sign:string,raw:string,currency:string)=>{
  const start=m.index!,before=normalized.slice(Math.max(0,start-100),start);
  if(balanceTail.test(before)||/(?:\bphi(?: giao dich| chuyen tien)?|fee)\s*[:=]?\s*$/.test(before))return;
  if(/\bsd\s*:\s*(?:\S+\s+)?$/i.test(before.slice(-30)))return;
  const curFold=fold(currency);
  if(curFold==='d'&&!sign&&!/[.,]/.test(raw)&&raw.length<4)return;
  const explicit=new RegExp(amountLabel+'\\s*[:=]?\\s*$').test(before)||credit.test(before.slice(-40))||debit.test(before.slice(-40));
  if(!sign&&!explicit)return;
  if(start>0&&/[\d.,+\-]/.test(text[start-1]))return;
  items.push({start,end:start+m[0].length,amount:parseVnd(raw.replace(/[Oo]/g,'0'))??'',sign,currency:curFold,context:before.slice(-80),repaired:/[Oo]/.test(raw),rawMatch:m[0]});
 };
 const currencyMoney=/(?<![\p{L}\d.,])([+\-]?)\s*(\d[\dOo., ]{0,45}?)\s*(VND|VNĐ|USD|EUR|GBP|JPY|₫|đ|d)(?![\p{L}\d])/giu;
 for(const m of text.matchAll(currencyMoney))add(m,m[1],m[2],m[3]);
 const noCurrency=new RegExp('(?:'+amountLabel+'|ghi\\s*(?:co|no)|credited|debited)\\s*[:=]?\\s*([+\\-]?)\\s*(\\d[\\d., ]{0,45})(?=\\n|$)','gim');
 for(const m of normalized.matchAll(noCurrency)){
  if(items.some(item=>item.start>=m.index!&&item.start<m.index!+m[0].length))continue;
  const offset=m[0].search(/[+\-]?\s*\d/),start=m.index!+offset;
  items.push({start,end:m.index!+m[0].length,amount:parseVnd(m[2])??'',sign:m[1],currency:'',context:normalized.slice(Math.max(0,start-80),start),rawMatch:m[0].slice(offset)});
 }
 return items.sort((a,b)=>a.start-b.start);
}
function splitNotifications(text:string):string[] {
 const money=moneyCandidates(text),lines=text.split('\n'),starts:number[]=[];let offset=0;
 for(const line of lines){
  const n=fold(line),greeting=/\bxin\s*(?:thong bao|chao)\b|\bthong bao (?:bien dong|giao dich)\b|^(?:hom nay|hom qua|today|yesterday)\s*[•·-]?\s*\d{2}:\d{2}/.test(n);
  const account=/^(?:so\s*du\s*)?(?:tk|tai\s*khoan(?:\s*thanh toan)?|account|a\/c|acct)\b/.test(n)&&!/thu huong|nguoi nhan|recipient|beneficiary|tai khoan nhan/.test(n);
  const dated=/^(?:(?:thoi\s*(?:gian|diem)|ngay)(?:\s*giao dich)?\s*:|\d{2}[/.\-]\d{2}[/.\-]\d{4}\s*[•·]?\s*\d{2}:)/.test(n);
  if(greeting||account||dated){const previous=starts.at(-1);if(previous===undefined||money.some(item=>item.start>=previous&&item.start<offset)){
   const priorHasDate=previous!==undefined&&/\b\d{2,4}[/.\-]\d{2}[/.\-]\d{2,4}\b/.test(text.slice(previous,offset));
   if(!dated||greeting||account||priorHasDate&&money.some(item=>item.start>=offset))starts.push(offset);
  }}
  offset+=line.length+1;
 }
 if(starts.length<2)return [text];starts[0]=0;
 return starts.map((start,n)=>text.slice(start,starts[n+1]??text.length).trim()).filter(Boolean);
}
function field(text:string,pattern:RegExp):string {
 const m=pattern.exec(fold(text));if(!m)return '';
 const tail=text.slice(m.index+m[0].length).replace(/^\s*[:=]\s*/,'');
 const next=fieldEnd.exec(fold(tail));return tail.slice(0,next?.index??tail.length).trim();
}
function accountFrom(text:string):{value:string;ambiguous:boolean} {
 const normalized=fold(text),values:string[]=[];
 const pattern=/(?:\b(?:tai\s*khoan(?:\s*thanh toan)?|account(?:\s*number)?|a\/c|acct|tk))\s*(?:(?:nguon|trich no|cua ban)\s*)?[:#]?\s*(?:[a-z][a-z0-9-]{1,24}\s+)?([\d*x•][\d*x• .]{3,30})/gi;
 for(const m of normalized.matchAll(pattern)){
  if(/(?:nguoi nhan|thu huong|recipient|beneficiary|den|\bto)\s*$/.test(normalized.slice(Math.max(0,m.index!-25),m.index!)))continue;
  const value=m[1].replace(/[ .-]/g,'');if(/^[\d*x•]{4,24}$/.test(value)&&/\d{3}/.test(value))values.push(value);
 }
 const unique=[...new Set(values)];return {value:unique.length===1?unique[0]:'',ambiguous:unique.length>1};
}
function sourceBank(text:string,money:MoneyCandidate[]):string {
 const prefix=text.slice(0,money[0]?.start??text.length).split('\n').filter(line=>!/nguoi nhan|thu huong|beneficiary|recipient|\bto bank/.test(fold(line))).join('\n'),n=fold(prefix);
 const explicit=/(?:ngan\s*hang|\bbank)\s*:\s*([^\n:]{2,32})/.exec(n);
 if(explicit){const name=prefix.slice(explicit.index+explicit[0].length-explicit[1].length,explicit.index+explicit[0].length).trim().slice(0,32);return bankAliases.find(([,pattern])=>pattern.test(fold(name)))?.[0]??name;}
 const alias=bankAliases.find(([,pattern])=>pattern.test(n));if(alias)return alias[0];
 const title=prefix.split('\n').find(line=>/\b[a-z][a-z0-9]*bank\b/i.test(line));
 return title?.match(/\b[a-z][a-z0-9]*bank\b/i)?.[0].slice(0,32)??'';
}
function referenceFrom(text:string):{reference:string;remainder:string;overflow:boolean} {
 const region=field(text,refLabel);if(!region)return {reference:'',remainder:'',overflow:false};
 const value=region.replace(/([A-Za-z0-9#._/-])\n(?=[a-z0-9][A-Za-z0-9#._/-]*\d)/g,'$1').replace(/\n/g,' ').trim();
 const token=value.match(/^[A-Za-z0-9#._/-]+/)?.[0]??'';
 const humanSuffix=token.search(/\.(?=[A-Z][a-z]{2,}$|[A-Z]{2,}$)/);
 const reference=humanSuffix>=0?token.slice(0,humanSuffix):token;
 return {reference:reference.slice(0,80).replace(/[.,;-]+$/,''),remainder:value.slice(reference.length).replace(/^[.\s]+/,''),overflow:reference.length>80};
}

interface HistoryBlock {lines:string[];sectionDate:string|null;sectionYear:string|null;beforeFirstHeader:boolean}
const isStandaloneDateHeader=(line:string):string|null=>{
 const n=fold(line).trim();
 if(/\b\d{2}:\d{2}\b/.test(n))return null;
 const m=n.match(/^(?:(?:hom nay|hom qua|today|yesterday)\s*[-•·]?\s*)?(\d{2})[/.\-](\d{2})[/.\-](\d{4})(?:\s*[-•·]\s*.*)?$/);
 if(!m)return null;
 const iso=`${m[3]}-${m[2]}-${m[1]}`;
 return validDate(iso)?iso:null;
};
const isHeaderChrome=(line:string):boolean=>{
 const n=fold(line).trim();
 if(!n)return true;
 if(/^\d{1,2}:\d{2}(?:\s+.*)?$/.test(n)&&!/^\d{2}\/\d{2}\/\d{4}/.test(n)&&n.length<24)return true;
 if(/^\d{4}(?:\s+\d{3,4}){1,4}(?:\s*[v▾▼])?$/.test(n))return true;
 if(/^(?:lich\s*s[uưd]|thong\s*tin\s*tai|q?\s*tim\s*(?:kiem|giao\s*dich)|loc\s*theo|\d+\s*giao\s*dich|thang\s*\d{1,2}\/\d{4}|tong\s*(?:thu|chi)|hien\s*so\s*du|lay\s*sao\s*ke|sao\s*ke)/.test(n))return true;
 if(/(?:uu\s*dai.*hoa\s*don|thanh\s*toan\s*ngay|nhap\s*ma.*giam|nuoczl|16\/11\s*-\s*20\/11|12h-13h|t[a5]t\s*c[a5]\s+nhan\s*tien|dien\s*tho[a5q]i.*hoa\s*don.*n[ae]p\s*tien|d[ao]n\s*t[eo]\s*100[.,]?000)/.test(n))return true;
 return false;
};
const isItemNoiseLine=(line:string):boolean=>{
 const n=fold(line).trim();
 return !n||/^(?:sd\s*:|so\s*du|sd\s*(?:du\s*)?vi|sd\s*dur?\s*v[ilr]|vi\s*zalopay|vizalopay|thanh\s*cong|0|[oq0]\s*[oq0]?\/?|trang\s*chu.*lich.*(?:vietqr|ma\s*thanh\s*toan)|ma\s*thanh\s*toan.*tai\s*khoan)$/.test(n);
};
const stripOcrLineArtifacts=(line:string):string=>line
 .replace(/\bSD\s*:\s*(?:[\d.,Oo]+\s*)?(?:VND|VNĐ|₫|đ)?/gi,'')
 .replace(/\bS[oö0d]\s*(?:d[uư]|dd|dur?)\s*(?:v[ií]|vi|vr|vl|lfvi)?\s*:?.*$/gi,'')
 .replace(/\b(?:Vi\s*Zalopay|ViZalopay|Th[aå]nh\s*c[oö]ng)\b/gi,'')
 .replace(/\bD[ao]n\s*t[eo]\s*100[.,]?000[dđ]?\b/gi,'')
 .replace(/\b(?:[01]\d|2[0-3])[:.]?[0-5]\d(?::[0-5]\d)?\s*-\s*\d{2}\/\d{2}\/\d{4}\b/g,'')
 .replace(/\bTrang\s*Ch[uü]\s+L[iị]ch(?:\s+S[uư])?.*$/gi,'')
 .replace(/\s{2,}/g,' ')
 .trim();

function cleanHistoryDescription(lines:string[],amountTokens:string[]):string {
 let joined=lines.map(stripOcrLineArtifacts).filter(Boolean).join(' ');
 for(const tok of amountTokens)if(tok)joined=joined.replace(tok,' ');
 joined=joined
  .replace(/^[„"'`•·.,\s]+/,'')
  .replace(/^(?:Q\s+)?T[il1]m\s+ki[eéèêế]m\b\s*/i,'')
  .replace(/\bT[dớoöi]{1,3}:\s*/g,'Tới: ')
  .replace(/\bNh[aåä]n\s*ti[eé]n(?:\s*t[uưừ])?\s*/gi,'Nhận tiền từ ')
  .replace(/\bChuy[eé]n\s*ti[eé]n\/thanh\s*to[aå]n\s*d[eé]n\s*/gi,'Chuyển tiền/thanh toán đến ')
  .replace(/\bTRA\s*TWOC\b/gi,'TRẢ TRƯỚC')
  .replace(/\s*[„"'`•·.,]+$/,'')
  .replace(/\s+/g,' ')
  .trim();
 return (joined||'Biến động số dư từ ảnh').slice(0,500);
}

/** OCB: số tiền ở cuối (hoặc đầu) dòng tên, chữ VND nằm ở một trong hai dòng dưới. Gắn VND ngay sau số tiền để nhận là tiền. */
function attachDetachedCurrency(lines:string[]):string[] {
 const vndLine=(l:string|undefined)=>!!l&&/(?:^|\s)VN[DĐ](?:\s|$)/i.test(l);
 return lines.map((l,i)=>vndLine(lines[i+1])||vndLine(lines[i+2])?l.replace(/(^|\s)([+\-]\s?\d{1,3}(?:[.,]\d{3})+)(?=\s*$|\s{2,})/,'$1$2 VND'):l);
}
/** Ngày "dd/mm" không có năm (MoMo): năm lấy từ tiêu đề "Tháng mm/yyyy", hoặc từ khoảng ngày của lượt nhập; không có thì để trống. */
function yearlessDate(dd:string,mm:string,year:string|null,context?:{startDate:string;endDate:string}):string {
 let y=year;
 if(!y&&context&&validDate(context.endDate)){y=context.endDate.slice(0,4);if(`${y}-${mm}-${dd}`>context.endDate)y=String(Number(y)-1);}
 const iso=y?`${y}-${mm}-${dd}`:'';
 return iso&&validDate(iso)?iso:'';
}

function tryParseHistoryList(text:string,context?:{startDate:string;endDate:string}):ScreenshotRow[]|null {
 const lines=attachDetachedCurrency(text.split('\n').map(l=>l.trim()).filter(Boolean));
 const signedLines=lines.filter(l=>{
  const mc=moneyCandidates(l).filter(c=>c.amount&&(c.sign==='+'||c.sign==='-'));
  return mc.length===1;
 });
 if(signedLines.length<2)return null;
 // Never split single receipts that contain repeated "Amount:" / "So tien:" fields back-to-back.
 if(signedLines.every(l=>new RegExp('^\\s*'+amountLabel+'\\s*[:=]','i').test(fold(l))))return null;
 if(signedLines.some(l=>new RegExp('^\\s*'+amountLabel+'\\s*[:=]','i').test(fold(l)))&&lines.filter(l=>isStandaloneDateHeader(l)||/\b\d{2}:\d{2}\s*-\s*\d{2}\/\d{2}\/\d{4}\b/.test(l)).length===0)return null;

 const nAll=fold(text);
 let headerBank=bankAliases.find(([,pat])=>pat.test(nAll))?.[0]??'';
 if(!headerBank&&/\b(?:3\s*thang\s*gan\s*nhat|la[vy]\s*sao\s*ke)\b/.test(nAll))headerBank='TPBank';
 let headerAccount='';
 for(const line of lines.slice(0,8)){
  const acctMatch=line.match(/^\s*(\d{4}(?:\s+\d{3,4}){1,4})(?:\s*[v▾▼])?\s*$/i);
  if(acctMatch){headerAccount=acctMatch[1].replace(/\s+/g,'');break;}
  const explicitAcct=accountFrom(line).value;
  if(explicitAcct){headerAccount=explicitAcct;break;}
 }
 if(!headerBank&&/\bchuyen\s*tien\s*qr\b/.test(nAll)&&headerAccount.length===11)headerBank='TPBank';

 const blocks:HistoryBlock[]=[];
 let currentSectionDate:string|null=null;
 let currentYear:string|null=null;
 let firstSectionDate:string|null=null;
 let current:HistoryBlock|null=null;
 let pendingTitle:string|null=null;
 let started=false;

 for(let idx=0;idx<lines.length;idx++){
  const line=lines[idx];
  const monthHeader=fold(line).trim().match(/^(?:\S{3,6}\s+)?(0?[1-9]|1[0-2])\/(20\d{2})$/);
  if(monthHeader){currentYear=monthHeader[2];pendingTitle=null;continue;}
  const headerDate=isStandaloneDateHeader(line);
  if(headerDate){
   currentSectionDate=headerDate;
   if(!firstSectionDate)firstSectionDate=headerDate;
   pendingTitle=null;
   continue;
  }
  const mc=moneyCandidates(line).filter(c=>c.amount&&(c.sign==='+'||c.sign==='-'));
  if(mc.length===1){
   started=true;
   const withoutAmt=stripOcrLineArtifacts(line.replace(mc[0].rawMatch,'')).replace(/^[„"'`•·.,\s]+|[„"'`•·.,\s]+$/g,'');
   const itemLines:string[]=[];
   if(!withoutAmt&&pendingTitle){itemLines.push(pendingTitle);pendingTitle=null;}
   else if(pendingTitle&&!current){itemLines.push(pendingTitle);pendingTitle=null;}
   itemLines.push(line);
   current={lines:itemLines,sectionDate:currentSectionDate,sectionYear:currentYear,beforeFirstHeader:firstSectionDate===null};
   blocks.push(current);
   pendingTitle=null;
   continue;
  }
  if(!started){
   if(!isHeaderChrome(line))pendingTitle=line;
   continue;
  }
  if(current){
   if(isItemNoiseLine(line)){
    // Next non-noise line after a transaction footer could be a wrapped title for the next row.
    const nextLine=lines[idx+1];
    const nextMc=nextLine?moneyCandidates(nextLine).filter(c=>c.amount&&(c.sign==='+'||c.sign==='-')):[];
    if(!nextMc.length&&nextLine&&!isStandaloneDateHeader(nextLine)&&!isItemNoiseLine(nextLine)&&!isHeaderChrome(nextLine)){
     const afterNext=lines[idx+2];
     const afterMc=afterNext?moneyCandidates(afterNext).filter(c=>c.amount&&(c.sign==='+'||c.sign==='-')):[];
     if(afterMc.length===1&&!stripOcrLineArtifacts(afterNext.replace(afterMc[0].rawMatch,'')).replace(/[„"'`•·.,\s]/g,'')){
      pendingTitle=nextLine;idx++;continue;
     }
    }
    continue;
   }
   current.lines.push(line);
  }
 }
 if(blocks.length<2)return null;

 const inferredTopDate=firstSectionDate
  ?(context?.endDate&&validDate(context.endDate)&&context.endDate>firstSectionDate&&context.endDate<=addDays(firstSectionDate,7)?context.endDate:addDays(firstSectionDate,1))
  :'';

 return blocks.slice(0,20).map((b,index)=>{
  const blockText=b.lines.join('\n');
  const n=fold(blockText);
  const mc=moneyCandidates(blockText).filter(c=>c.amount&&(c.sign==='+'||c.sign==='-'));
  const candidate=mc[0];
  const warnings:string[]=[];
  const amount=candidate?.amount??'';
  if(candidate?.repaired)warnings.push('Số tiền có ký tự OCR giống chữ O đã được chuẩn hóa; cần đối chiếu với ảnh.');
  if(!amount)warnings.push('Chưa đọc được một số tiền giao dịch VND nguyên, dương.');
  const kind:ScreenshotRow['kind']=candidate?.sign==='+'?'income':candidate?.sign==='-'?'expense':'unknown';
  if(kind==='unknown')warnings.push('Chưa xác định được tiền vào/ra.');

  const dtMatch=blockText.match(/\b([01]\d|2[0-3])[:.]?([0-5]\d)(?::([0-5]\d))?\s*-\s*(\d{2})\/(\d{2})\/(\d{4})\b/);
  const inlineDates=[...n.matchAll(/\b(?:(\d{4})[/.\-](\d{2})[/.\-](\d{2})|(\d{2})[/.\-](\d{2})[/.\-](\d{4}))\b/g)].map(m=>m[1]?`${m[1]}-${m[2]}-${m[3]}`:`${m[6]}-${m[5]}-${m[4]}`).filter(validDate);
  const dm=dtMatch?null:blockText.match(/\b([01]\d|2[0-3]):([0-5]\d)\s*-\s*(\d{2})\/(\d{2})(?![\/\d])/);
  const dmDate=dm?yearlessDate(dm[3],dm[4],b.sectionYear,context):'';
  const date=(dtMatch&&validDate(`${dtMatch[6]}-${dtMatch[5]}-${dtMatch[4]}`)?`${dtMatch[6]}-${dtMatch[5]}-${dtMatch[4]}`:inlineDates[0])??(dmDate||undefined)??b.sectionDate??(b.beforeFirstHeader?inferredTopDate:'');
  if(!date)warnings.push('Ngày giao dịch thiếu, không hợp lệ hoặc có nhiều ngày.');

  const timeMatch=blockText.match(/\b([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/);
  const time=dtMatch?(dtMatch[3]?`${dtMatch[1]}:${dtMatch[2]}:${dtMatch[3]}`:`${dtMatch[1]}:${dtMatch[2]}`):(timeMatch?timeMatch[0]:'');
  const ref=referenceFrom(blockText);
  const acct=accountFrom(blockText);
  const bankAccount=acct.value||headerAccount;
  const bank=headerBank||(bankAliases.find(([,pat])=>pat.test(n))?.[0]??'');
  const description=cleanHistoryDescription(b.lines,mc.map(c=>c.rawMatch));
  if(/that bai|khong thanh cong|failed|huy giao dich|cancelled/.test(n))warnings.push('BLOCKED: Ảnh ghi nhận giao dịch thất bại hoặc bị hủy.');
  if(/dang xu ly|cho xu ly|pending|hoan tien|refund/.test(n))warnings.push('Trạng thái hoặc hoàn tiền cần kiểm tra riêng.');
  return {index,amount,kind,date,time,description,reference:ref.reference,bankAccount,bank,warnings};
 });
}

function extractReceiptYearHint(input: string, context?: { startDate: string; endDate: string }): string {
 const counts = new Map<string, number>();
 for (const m of input.matchAll(/\b\d{2}[/.\-]\d{2}[/.\-](20[23]\d)\b/g)) {
  counts.set(m[1], (counts.get(m[1]) ?? 0) + 2);
 }
 for (const m of input.matchAll(/\b(?:ngay|ky\s*hieu|hd|gd|20\d{2})[^\n]{0,20}\b(20[23]\d)\b/gi)) {
  counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
 }
 if (counts.size > 0) {
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
 }
 if (context?.endDate && /^\d{4}-\d{2}-\d{2}$/.test(context.endDate)) return context.endDate.slice(0, 4);
 return '';
}

function repairReceiptDates(input:string, yearHint = ''):string {
 let out = input
  .replace(/\b(\d{2})\/(\d)\s+(\d)\/(\d{4})\b/g,'$1/$2$3/$4')
  .replace(/\b(\d{2})\/(\d)\s*[lIt]{1,2}[t\/]?(\d{4})\b/g,'$1/$21/$3')
  .replace(/\b(\d{2})\/(\d{2})[1lIt](\d{4})\b/g,'$1/$2/$3')
  .replace(/\b(\d{2})[1lIt](\d{2})\/(\d{4})\b/g,'$1/$2/$3')
  .replace(/\b(\d{2})[/.\-](\d{2})[/.\-](2[oO]\d{2})\b/g, (_m, d, mo, y) => `${d}/${mo}/${y.replace(/[oO]/g, '0')}`)
  .replace(/\b(\d{2})[/.\-](\d{2})[/.\-](\d{2})\b/g, '$1/$2/20$3');
 if (yearHint) {
  out = out
   .replace(/\b(\d{2})[/.\-](\d{2})[/.\-](?:2[0oO][23][a-zA-Z]|[23]\d{2}|\d{5})\b/g, `$1/$2/${yearHint}`);
 }
 return out;
}

const RETAIL_OCR_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Lavie\s*\+\s*Ki(?:6rn|em|ềm)\s+N(?:ddc|udc|ước)\s+kho[aåáảãạăắằẳẵặâấầẩẫậ]ng\s+chai\s+5L/giu, 'Lavie+Kiềm Nước khoáng chai 5L'],
  [/Vietcoco\s+N(?:udc|ddc|ước)\s+d(?:ita|ừa|ua)\s+t(?:utai|ươi|uoi)\s+h[oöộơờởỡợ]p\s+330ml/giu, 'Vietcoco Nước dừa tươi hộp 330ml'],
  [/FJM\s+Tr[aåàá]\s+th[aåá]i/giu, 'FJM Trà thái'],
  [/COOL\s+AIR\s+KCS\s+b(?:oc|ạc|ac)\s+h(?:d|à|a)\s+khuynh\s+di(?:ep|ệp)/giu, 'COOL AIR KCS bạc hà khuynh diệp'],
  [/FJM\s+Tr[aåàá]\s+b(?:i|í)\s+dao\s+su(?:ang|ơng)\s+s[aåá]o\s+h(?:qt|ạt|at)\s+chia/giu, 'FJM Trà bí đao sương sáo hạt chia'],
  [/(?<![\p{L}\d])(?:B[aáå]nh\s+)?quy\s+nh[aåâ]n\s+socola(?![\p{L}\d])/giu, 'Bánh quy nhân socola'],
  [/(?<![\p{L}\d])Ki6rn(?![\p{L}\d])/giu, 'Kiềm'],
  [/(?<![\p{L}\d])(?:Nddc|Nudc)(?![\p{L}\d])/giu, 'Nước'],
  [/(?<![\p{L}\d])khoång(?![\p{L}\d])/giu, 'khoáng'],
  [/(?<![\p{L}\d])dita(?![\p{L}\d])/giu, 'dừa'],
  [/(?<![\p{L}\d])tutai(?![\p{L}\d])/giu, 'tươi'],
  [/(?<![\p{L}\d])höp(?![\p{L}\d])/giu, 'hộp'],
  [/(?<![\p{L}\d])Trå(?![\p{L}\d])/gu, 'Trà'],
  [/(?<![\p{L}\d])trå(?![\p{L}\d])/gu, 'trà'],
  [/(?<![\p{L}\d])thåi(?![\p{L}\d])/giu, 'thái'],
  [/(?<![\p{L}\d])boc\s+hd(?![\p{L}\d])/giu, 'bạc hà'],
  [/(?<![\p{L}\d])khuynh\s+diep(?![\p{L}\d])/giu, 'khuynh diệp'],
  [/(?<![\p{L}\d])bi\s+dao(?![\p{L}\d])/giu, 'bí đao'],
  [/(?<![\p{L}\d])suang\s+såo(?![\p{L}\d])/giu, 'sương sáo'],
  [/(?<![\p{L}\d])hqt\s+chia(?![\p{L}\d])/giu, 'hạt chia'],
  [/(?<![\p{L}\d])nhån(?![\p{L}\d])/giu, 'nhân'],
];

export function cleanRetailItemName(raw:string):string {
 let cleaned=raw
  .replace(/_/g,' ')
  .replace(/\b\d+(?:\.\d{2})?\s*(?:CHA|HOP|CH|H|G|KG|CAI|GOI)\b.*$/i,'')
  .replace(/\b\d{1,3}(?:[.,]\d{3})+\b.*$/,'')
  .replace(/\bT\s*\d+\b/gi,'')
  .replace(/\s+\d{3,6}$/,'')
  .replace(/\s+/g,' ')
  .trim();
 for(const [pattern,replacement]of RETAIL_OCR_REPLACEMENTS){
  cleaned=cleaned.replace(pattern,replacement);
 }
 return cleaned.replace(/\s+\d{3,6}$/,'').replace(/\s+/g,' ').trim();
}

function tryParseRetailReceipt(text:string,context?:{startDate:string;endDate:string}):ScreenshotRow[]|null {
 const yearHint=extractReceiptYearHint(text,context);
 const repaired=repairReceiptDates(text,yearHint);
 const n=fold(repaired);
 const cues=[
  /\b(?:sieu\s*t(?:hi|ill|h1)|fujimart|winmart|coopmart|co\.opmart|aeon|bach\s*hoa\s*xanh|circle\s*k|gs25|highlands|phuc\s*long)\b/,
  /\b(?:phieu\s*tinh\s*tien|hoa\s*don(?:\s*gtgt|\s*ban\s*le)?|bien\s*lai)\b/,
  /\b(?:t[68do0]ng\s*c[+oea][^\n]{0,6}ng|tong\s*thanh\s*toan|tong\s*tien)\b/,
  /\bti[eio]n\s*kh[a5]ch\s*tr[a5]\b/,
  /\b(?:hang\s*h[o06]a|dvt|thu\s*ngan|ky\s*hi[#e]u\s*h[do0])\b/,
 ];
 const cueHits=cues.filter(re=>re.test(n)).length;
 if(cueHits<2)return null;

 const lines=repaired.split('\n').map(l=>l.trim()).filter(Boolean);
 let merchant='Hóa đơn bán lẻ';
 if(/fuji\s*mart|sieu\s*t(?:hi|ill|h1)\s*fuji\s*mart/.test(n))merchant='Siêu thị FujiMart';
 else if(/winmart/.test(n))merchant='Siêu thị WinMart';
 else if(/coopmart|co\.opmart/.test(n))merchant='Siêu thị Co.opmart';
 else if(/aeon/.test(n))merchant='Siêu thị AEON';
 else if(/bach\s*hoa\s*xanh/.test(n))merchant='Bách Hóa Xanh';
 else if(/circle\s*k/.test(n))merchant='Circle K';
 else {
  const firstAlpha=lines.find(l=>l.length>=4&&l.length<=60&&/[A-Za-z]/.test(l)&&!/phieu|hoa don/i.test(fold(l)));
  if(firstAlpha)merchant=firstAlpha.replace(/\s+/g,' ');
 }

 const totalAmounts:string[]=[];
 for(let idx=0;idx<lines.length;idx++){
  const nf=fold(lines[idx]);
  const isTotalLine=/\b(?:t[68do0]ng\s*c[+oea\u00e0-\u00ff]{1,4}ng|tong\s*thanh\s*toan|tong\s*tien|ti[eio]n\s*kh[a5]ch\s*tr[a5])\b/.test(nf)||/^\+?\s*(?:vnpay|momo|zalopay|tien\s*mat|chuyen\s*khoan|card|the)\s*:/.test(nf);
  if(!isTotalLine)continue;
  const searchSlice=[lines[idx],lines[idx+1]??''].join(' ');
  for(const m of searchSlice.matchAll(/\b(\d{1,3}(?:\s*[.,]\s*\d{3})+|\d{4,12})\b/g)){
   const cleaned=m[1].replace(/\s+/g,'').replace(/[Oo]/g,'0');
   const parsed=parseVnd(cleaned);
   if(parsed&&BigInt(parsed)>=1000n)totalAmounts.push(parsed);
  }
 }
 const uniqueTotals=[...new Set(totalAmounts)];
 const amount=uniqueTotals[0]??'';

 const warnings:string[]=[];
 if(!amount)warnings.push('Chưa đọc được tổng tiền thanh toán trên hóa đơn.');

 const labeledDates:string[]=[],allDates:string[]=[];
 for(const line of lines){
  const nf=fold(line);
  const isInvoiceDate=/ngay\s*h[o06a]\s*d[o0]n|ngay\s*gd/.test(nf);
  for(const m of line.matchAll(/\b(\d{2})[/.\-](\d{2})[/.\-](\d{4})\b/g)){
   const iso=`${m[3]}-${m[2]}-${m[1]}`;
   if(!validDate(iso))continue;
   allDates.push(iso);
   if(isInvoiceDate)labeledDates.push(iso);
  }
 }
 const uniqueLabeled=[...new Set(labeledDates)],uniqueAll=[...new Set(allDates)];
 let date='';
 if(context&&validDate(context.startDate)&&validDate(context.endDate)){
  const labeledInRange=uniqueLabeled.filter(d=>d>=context.startDate&&d<=context.endDate);
  const inRange=uniqueAll.filter(d=>d>=context.startDate&&d<=context.endDate);
  if(labeledInRange.length===1)date=labeledInRange[0];
  else if(inRange.length===1)date=inRange[0];
  else if(labeledInRange.length)date=labeledInRange[0];
  else if(inRange.length)date=inRange[0];
  else if(yearHint){
   const yearFixed=[...uniqueLabeled,...uniqueAll].map(d=>`${yearHint}${d.slice(4)}`).filter(d=>validDate(d)&&d>=context.startDate&&d<=context.endDate);
   if(yearFixed.length)date=yearFixed[0];
  }
 }
 if(!date&&uniqueLabeled.length===1)date=uniqueLabeled[0];
 if(!date&&uniqueAll.length===1)date=uniqueAll[0];
 if(!date&&uniqueAll.length>1){
  const recent=uniqueAll.filter(d=>d>='2024-01-01');
  if(recent.length===1)date=recent[0];
 }
 if(!date)warnings.push('Ngày hóa đơn thiếu hoặc chưa xác nhận được.');

 let time='';
 for(const line of lines){
  if(/ngay|gio|\d{2}\/\d{2}\/\d{4}/.test(fold(line))){
   const tm=line.match(/\b([01]\d|2[0-3]):([0-5]\d)\b/);
   if(tm){time=`${tm[1]}:${tm[2]}`;break;}
  }
 }

 const gdMatch=repaired.match(/\bS[oố0]\s*(?:GD|HD)\s*[:.]?\s*([A-Z0-9-]{6,40})/i);
 const kyHieuMatch=repaired.match(/\bK[yý]\s*hi[#eệöê]u\s*H[DĐO0]\s*[:.]?\s*([A-Z0-9-]{4,24})/i);
 const reference=(gdMatch?.[1]??kyHieuMatch?.[1]??'').slice(0,80);

 const tender=/vnpay/.test(n)?'VnPay':/momo/.test(n)?'MoMo':/zalopay/.test(n)?'ZaloPay':/tien\s*mat/.test(n)?'Tiền mặt':'';
 const itemNames:string[]=[];
 for(const line of lines){
  const m=line.match(/^\d{5,7}\s+(.+)$/);
  if(!m)continue;
  const cleaned=cleanRetailItemName(m[1]);
  if(cleaned.length>=3)itemNames.push(cleaned);
 }
 if(!itemNames.length){
  for(const li of parseReceiptLineItems(text,amount?Number(amount):undefined)){
   if(li.itemName)itemNames.push(li.itemName);
  }
 }

 const descParts=[merchant+(tender?` (${tender})`:'')];
 if(itemNames.length)descParts.push(`${itemNames.length} món: ${itemNames.slice(0,6).join(', ')}`);
 else descParts.push('Hóa đơn mua sắm siêu thị');
 const description=descParts.join(' · ').slice(0,500);

 return [{index:0,amount,kind:'expense',date,time,description,reference,bankAccount:'',bank:'',warnings}];
}

export function parseScreenshot(input:string,context?:{startDate:string;endDate:string}):ScreenshotRow[] {
 const text=normalize(input).replace(/\r/g,'').trim(),blocks=splitNotifications(text);
 if(blocks.length===1){
  const historyRows=tryParseHistoryList(text,context);
  if(historyRows)return historyRows;
  const receiptRows=tryParseRetailReceipt(text,context);
  if(receiptRows)return receiptRows;
 }
 const fullDates=[...text.matchAll(/\b(\d{2})[/.\-](\d{2})[/.\-](\d{4})\b/g)].map(m=>`${m[3]}-${m[2]}-${m[1]}`).filter(validDate);
 return blocks.slice(0,20).map((block,index)=>{
  const n=fold(block),money=moneyCandidates(block),warnings:string[]=[],candidate=money.length===1?money[0]:undefined;
  const amount=candidate?.amount??'';
  if(candidate?.repaired)warnings.push('Số tiền có ký tự OCR giống chữ O đã được chuẩn hóa; cần đối chiếu với ảnh.');
  if(!amount)warnings.push('Chưa đọc được một số tiền giao dịch VND nguyên, dương.');
  if(money.length>1)warnings.push('Có nhiều số tiền giao dịch trong cùng phần ảnh; cần kiểm tra tách dòng.');
  if(!candidate?.currency)warnings.push('Chưa xác nhận được đơn vị VND trên dòng số tiền.');
  else if(!['vnd','d','₫'].includes(candidate.currency))warnings.push('Chỉ ghi nhận VND; ngoại tệ cần xử lý riêng.');
  let kind:ScreenshotRow['kind']='unknown';
  if(candidate){if(candidate.sign==='+')kind='income';else if(candidate.sign==='-')kind='expense';else{
   const incoming=credit.test(candidate.context),outgoing=debit.test(candidate.context);if(incoming!==outgoing)kind=incoming?'income':'expense';
  }}
  if(kind==='unknown')warnings.push('Chưa xác định được tiền vào/ra từ dấu hoặc thông tin ghi Có/ghi Nợ.');
  const dates:string[]=[],datePattern=/\b(?:(\d{4})[/.\-](\d{2})[/.\-](\d{2})|(\d{2})[/.\-](\d{2})[/.\-](\d{4}))\b/g;
  for(const m of n.matchAll(datePattern))dates.push(m[1]?`${m[1]}-${m[2]}-${m[3]}`:`${m[6]}-${m[5]}-${m[4]}`);
  if(!dates.length){const short=[...n.matchAll(/\b(\d{2})[/.\-](\d{2})[/.\-](\d{2})(?!\d)\b/g)];for(const m of short){const matching=new Set(fullDates.filter(d=>d.slice(2)===`${m[3]}-${m[2]}-${m[1]}`));if(context&&validDate(context.startDate)&&validDate(context.endDate)){const first=Number(context.startDate.slice(0,4)),last=Number(context.endDate.slice(0,4));if(last-first<=200)for(let y=first;y<=last;y++){const candidate=String(y).padStart(4,'0')+'-'+m[2]+'-'+m[1];if(String(y).slice(-2)===m[3]&&validDate(candidate)&&candidate>=context.startDate&&candidate<=context.endDate)matching.add(candidate);}}if(matching.size===1)dates.push([...matching][0]);}}
  const unique=[...new Set(dates)],date=unique.length===1&&validDate(unique[0])?unique[0]:'';
  if(!date)warnings.push('Ngày giao dịch thiếu, không hợp lệ hoặc có nhiều ngày.');
  const datedLines=block.split('\n').filter(line=>/\b\d{2,4}[/.\-]\d{2}[/.\-]\d{2,4}\b/.test(line)&&/\b\d{2}:\d{2}/.test(line));
  const datedLine=datedLines.find(line=>/thoi gian|thoi diem|ngay giao dich/.test(fold(line)))??datedLines[0]??'';
  const times=[...datedLine.matchAll(/\b([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/g)];
  const timePattern='([01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?';
  const labeledTime=n.match(new RegExp('(?:thoi gian|thoi diem|\\btime|\\bluc)\\s*:?\\s*('+timePattern+')'))?.[1];
  const notificationTime=n.match(new RegExp('(?:hom nay|hom qua|today|yesterday)\\s*[•·-]?\\s*('+timePattern+')'))?.[1];
  const transactionTime=candidate?n.slice(candidate.start,candidate.end+100).match(new RegExp('\\b'+timePattern+'\\b'))?.[0]:undefined;
  const time=times.at(-1)?.[0]??labeledTime??notificationTime??transactionTime??'';
  const account=accountFrom(block),bankAccount=account.value;
  if(account.ambiguous)warnings.push('Có nhiều tài khoản chưa rõ vai trò; hãy kiểm tra tài khoản được chọn.');
  const ref=referenceFrom(block),reference=ref.reference;
  if(reference&&!/^[A-Za-z0-9#._/-]{3,80}$/.test(reference)||ref.overflow)warnings.push('Mã giao dịch cần kiểm tra.');
  const content=field(block,/(?:noi\s*dung(?:\s*giao\s*dich)?|\bnd\b|description|narrative|remarks|message)\s*[:=]?\s*/i);
  const description=(content||ref.remainder||'Biến động số dư từ ảnh').replace(/\s+/g,' ').slice(0,500);
  if(/that bai|khong thanh cong|failed|huy giao dich|cancelled/.test(n))warnings.push('BLOCKED: Ảnh ghi nhận giao dịch thất bại hoặc bị hủy.');
  if(/dang xu ly|cho xu ly|pending|hoan tien|refund|noi bo/.test(n))warnings.push('Trạng thái, hoàn tiền hoặc chuyển nội bộ cần kiểm tra riêng.');
  if(/(?:\bphi|fee)\s*:\s*[1-9]/.test(n))warnings.push('Ảnh có phí riêng cần kiểm tra trước khi ghi.');
  if(blocks.length>20)warnings.push('Ảnh vượt 20 giao dịch. Hãy chia ảnh nhỏ hơn.');
  return {index,amount,kind,date,time,description,reference,bankAccount,bank:sourceBank(block,money),warnings};
 });
}

export interface ParsedReceiptLineItem {
 lineNo:number;
 skuCode:string;
 itemName:string;
 normalizedItem:string;
 category:string;
 needTier:'needs'|'wants'|'unexpected';
 quantity:number;
 unitPriceVnd:number;
 lineTotalVnd:number;
 confidenceScore:number;
}

function classifyReceiptLineItem(itemName:string):{category:string;needTier:'needs'|'wants'|'unexpected'} {
 const f=fold(itemName);
 if(/\b(?:nuoc rua chen|sunlight|giay ve sinh|khan giay|bot giat|nuoc giat|omo|comfort|xa phong|hop nhua|ban chai|tui rac|choi|moc ao|bong lau)\b/.test(f)){
  return {category:'Mua sắm',needTier:'needs'};
 }
 if(/\b(?:thuoc|khau trang|dau goi|sua tam|kem danh rang|vitamin|bong bang|sat khuan|nuoc suc mieng)\b/.test(f)){
  return {category:'Sức khỏe',needTier:'needs'};
 }
 if(/\b(?:tra\s*thai|tra\s*bi\s*dao|tra\s*sua|banh\s*quy|socola|keo|cool\s*air|snack|ca\s*phe|coffee|nuoc\s*ngot|sting|coca|pepsi|bia|kem)\b/.test(f)){
  return {category:'Ăn uống',needTier:'wants'};
 }
 return {category:'Ăn uống',needTier:'needs'};
}

const METADATA_LINE_RE=/^(?:ngay|gio|tong\s*cong|tong\s*thanh\s*toan|tong\s*tien|tien\s*khach|tien\s*thoi|thanh\s*toan|phuong\s*thuc|so\s*gd|so\s*hd|ky\s*hieu|thu\s*ngan|sieu\s*thi|cua\s*hang|dia\s*chi|hotline|mst|ma\s*sku|ten\s*hang)\b/;
const parseMoneyToken=(raw:string):number=>{
 const m=raw.match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,9})/);
 return m?Number(m[1].replace(/[.,]/g,'')):0;
};

/**
 * Extracts structured SKU/bullet/pipe line items with per-item category & Need/Want tier
 * from retail/supermarket OCR text without altering ScreenshotRow contract shape.
 */
export function parseReceiptLineItems(rawText:string,totalAmountVnd?:number):ParsedReceiptLineItem[] {
 const rawLines=repairReceiptDates(String(rawText??'')).replace(/\r/g,'').split('\n').map(l=>l.trim()).filter(Boolean);
 if(!rawLines.length)return [];
 const n=fold(rawLines.join('\n'));
 const cues=[
  /\b(?:sieu\s*t(?:hi|ill|h1)|fuji\s*mart|winmart|coopmart|co\.opmart|aeon|bach\s*hoa\s*xanh|circle\s*k|gs25|highlands|phuc\s*long)\b/,
  /\b(?:phieu\s*tinh\s*tien|hoa\s*don(?:\s*gtgt|\s*ban\s*le)?|bien\s*lai)\b/,
  /\b(?:t[68do0]ng\s*c[+oea][^\n]{0,6}ng|tong\s*thanh\s*toan|tong\s*tien)\b/,
 ];
 const drafts:{lineNo:number;skuCode:string;itemName:string;normalizedItem:string;category:string;needTier:'needs'|'wants'|'unexpected';quantity:number;unitPriceVnd:number;lineTotalVnd:number;hasExplicitPrice:boolean}[]=[];

 for(let i=0;i<rawLines.length;i++){
  const line=rawLines[i];
  // 1) Pipe-separated Gemini Vision row: `- SKU | Tên | SL | Đơn giá | Thành tiền` or `Tên | Thành tiền`
  if(line.includes('|')){
   const cols=line.replace(/^[-*•]\s*/,'').split('|').map(c=>c.trim()).filter(Boolean);
   if(cols.length>=2&&!/^(?:ma\s*sku|sku|ten\s*hang|ten\s*mon|stt)\b/i.test(fold(cols[0]))){
    const hasSku=/^\d{4,8}$/.test(cols[0]);
    const skuCode=hasSku?cols[0]:`GEM-${drafts.length+1}`;
    const rawName=hasSku?(cols[1]??''):cols[0];
    const itemName=cleanRetailItemName(rawName);
    if(itemName.length>=2&&!METADATA_LINE_RE.test(fold(itemName))){
     const nums=cols.slice(hasSku?2:1).map(c=>{
      const money=parseMoneyToken(c);
      if(money>=500)return {kind:'money' as const,val:money};
      const qm=c.replace(/^(?:sl|so\s*luong)\s*[:=]?\s*/i,'').match(/^(\d+(?:[.,]\d+)?)\b/);
      if(qm){const q=Number(qm[1].replace(',','.'));if(q>0&&q<=999)return {kind:'qty' as const,val:q};}
      return null;
     }).filter((x):x is NonNullable<typeof x>=>Boolean(x));
     const monies=nums.filter(x=>x.kind==='money').map(x=>x.val);
     const qtys=nums.filter(x=>x.kind==='qty').map(x=>x.val);
     const quantity=qtys[0]??1;
     const lineTotalVnd=monies.length>=1?monies[monies.length-1]:0;
     const unitPriceVnd=monies.length>=2?monies[0]:Math.round(lineTotalVnd/Math.max(1,quantity));
     const {category,needTier}=classifyReceiptLineItem(itemName);
     drafts.push({lineNo:drafts.length+1,skuCode,itemName,normalizedItem:fold(itemName).replace(/[^a-z0-9+]+/g,' ').trim(),category,needTier,quantity,unitPriceVnd,lineTotalVnd,hasExplicitPrice:lineTotalVnd>=500});
     continue;
    }
   }
  }
  // 2) Standard 5-7 digit SKU row
  const skuM=line.match(/^(\d{5,7})\s+(.+)$/);
  // 3) Bullet / numbered Gemini Vision row (`- Lavie+Kiềm 5L x1 22.000` or `1. Bánh quy 24.000`)
  const bulletM=!skuM?line.match(/^(?:[-*•]|(?:\d{1,2}[.)]))\s+(?:(\d{5,7})\s+)?(.+)$/):null;
  if(!skuM&&!bulletM)continue;
  const skuCode=skuM?skuM[1]:(bulletM?.[1]??`ITEM-${drafts.length+1}`);
  const rest=skuM?skuM[2]:(bulletM?.[2]??'');
  const itemName=cleanRetailItemName(rest);
  if(itemName.length<2||METADATA_LINE_RE.test(fold(itemName)))continue;
  if(!skuM&&cues.filter(re=>re.test(n)).length<1)continue;

  const {category,needTier}=classifyReceiptLineItem(itemName);
  const normalizedItem=fold(itemName).replace(/[^a-z0-9+]+/g,' ').trim();
  let quantity=1,unitPriceVnd=0,lineTotalVnd=0,hasExplicitPrice=false;
  const sameLinePrices=[...rest.matchAll(/\b(\d{1,3}(?:[.,]\d{3})+)\b/g)].map(pm=>Number(pm[1].replace(/[.,]/g,''))).filter(v=>Number.isFinite(v)&&v>=500);
  const qtyInline=rest.match(/\b(\d+(?:[.,]\d+)?)\s*(?:[xX*]|\s+(?:CHA|HOP|CH|H|G|KG|CAI|GOI)\b)/i);
  if(qtyInline){const q=Number(qtyInline[1].replace(',','.'));if(Number.isFinite(q)&&q>0&&q<=999)quantity=q;}
  if(sameLinePrices.length>=2){
   unitPriceVnd=sameLinePrices[0];lineTotalVnd=sameLinePrices[sameLinePrices.length-1];hasExplicitPrice=true;
  }else if(sameLinePrices.length===1){
   lineTotalVnd=sameLinePrices[0];unitPriceVnd=Math.round(lineTotalVnd/Math.max(1,quantity));hasExplicitPrice=true;
  }else{
   const nextLine=rawLines[i+1]??'';
   if(nextLine&&!/^\d{5,7}\s+/.test(nextLine)&&!/t[68do0]ng/i.test(fold(nextLine))){
    const nextDetail=nextLine.match(/^\s*(?:(\d+(?:[.,]\d+)?)\s*[xX*]?\s+)?(\d{1,3}(?:[.,]\d{3})+)(?:\s+(\d{1,3}(?:[.,]\d{3})+))?\s*$/);
    if(nextDetail){
     if(nextDetail[1]){const q=Number(nextDetail[1].replace(',','.'));if(Number.isFinite(q)&&q>0&&q<=999)quantity=q;}
     const p1=Number(nextDetail[2].replace(/[.,]/g,'')),p2=nextDetail[3]?Number(nextDetail[3].replace(/[.,]/g,'')):0;
     if(p2>=500){unitPriceVnd=p1;lineTotalVnd=p2;hasExplicitPrice=true;}
     else if(p1>=500){unitPriceVnd=p1;lineTotalVnd=Math.round(p1*quantity);hasExplicitPrice=true;}
    }
   }
  }
  drafts.push({lineNo:drafts.length+1,skuCode,itemName,normalizedItem,category,needTier,quantity,unitPriceVnd,lineTotalVnd,hasExplicitPrice});
 }

 if(!drafts.length)return [];
 const total=Number(totalAmountVnd??0);
 const missing=drafts.filter(d=>!d.hasExplicitPrice);
 if(missing.length>0&&Number.isFinite(total)&&total>0){
  const explicitSum=drafts.reduce((s,d)=>s+(d.hasExplicitPrice?d.lineTotalVnd:0),0);
  const remainder=Math.max(0,Math.round(total-explicitSum));
  const each=Math.floor(remainder/missing.length);
  let distributed=0;
  missing.forEach((item,i)=>{
   const share=i===missing.length-1?remainder-distributed:each;
   distributed+=share;
   item.lineTotalVnd=share;
   item.unitPriceVnd=Math.round(share/Math.max(1,item.quantity));
  });
 }else if(Number.isFinite(total)&&total>0&&drafts.length>0){
  const diff=Math.round(total)-drafts.reduce((s,d)=>s+d.lineTotalVnd,0);
  if(diff!==0&&Math.abs(diff)<=5000){
   const last=drafts[drafts.length-1];
   if(last.lineTotalVnd+diff>0)last.lineTotalVnd+=diff;
  }
 }
 return drafts.map(({hasExplicitPrice,...rest})=>({...rest,confidenceScore:hasExplicitPrice?0.92:0.72}));
}
