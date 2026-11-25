import type {Store,Event,Account,Holding} from './model';
export function fixture(scenario='F-COMPLETE'):Store{
 const accounts:Account[]=[{id:'bank',name:'Ngân hàng mẫu',kind:'bank',opening:'20000000',date:'2026-10-01',archived:false,source:'S-BANK'},{id:'wallet',name:'Ví điện tử mẫu',kind:'wallet',opening:'0',date:'2026-10-01',archived:false,source:'Tự ghi nhận'},{id:'cash',name:'Tiền mặt',kind:'cash',opening:'2000000',date:'2026-10-01',archived:false,source:'Kiểm đếm đầu kỳ'}];
 const make=(n:number,kind:Event['kind'],amount:string,account:string,category:string,description:string,to?:string,origin?:string):Event=>({id:`DEMO-0${n}`,kind,amount,account,category,description,to,origin,date:`2026-10-0${n+1}`,posting:'posted',reconciliation:kind==='refund'?'linked':'clear',source:account==='bank'?'S-BANK':'Tự ghi nhận',reference:`REF-DEMO-0${n}`,version:1,history:['v1 · ghi nhận dữ liệu mẫu']});
 const events=[make(1,'income','10000000','bank','Thu nhập','Lương tháng 10'),make(2,'transfer','2000000','bank','Chuyển tiền','Nạp ví','wallet'),make(3,'transfer','1000000','bank','Chuyển tiền','Rút tiền mặt','cash'),make(4,'expense','150000','cash','Ăn uống','Bữa trưa'),make(5,'expense','250000','wallet','Ăn uống','Cà phê và ăn tối'),make(6,'expense','600000','bank','Mua sắm','Đồ dùng gia đình'),make(7,'refund','200000','bank','Mua sắm','Hoàn một phần đơn hàng',undefined,'DEMO-06'),make(8,'expense','100000','bank','Chưa phân loại','Thanh toán cần phân loại')];
 const holdings:Holding[]=[{id:'stock',name:'DEMO-A',kind:'stock',market:'DEMO',product:'Cổ phiếu demo',purity:'',unit:'share',quantity:'100',date:'2026-10-01',source:'Tự ghi nhận',archived:false,quantities:[{quantity:'100',date:'2026-10-01',reason:'Số lượng đầu kỳ'}],quotes:[{price:'50000',currency:'VND',unit:'share',date:'2026-10-31T17:00:00+07:00',source:'S-PRICE',compatible:true}]},{id:'gold',name:'Vàng nhẫn demo',kind:'gold',market:'DEMO-VN',product:'Nhẫn',purity:'9999',unit:'chi',quantity:'5',date:'2026-10-01',source:'Tự ghi nhận',archived:false,quantities:[{quantity:'5',date:'2026-10-01',reason:'Số lượng đầu kỳ'}],quotes:[{price:'8000000',currency:'VND',unit:'chi',date:'2026-10-31T17:00:00+07:00',source:'S-PRICE',compatible:true}]}];
 let s:Store={version:1,scenario,clock:'2026-10-31T18:00:00+07:00',tracking:'2026-10-01',accounts,events:scenario==='F-BASE'?[]:events,holdings,sources:[{id:'S-BANK',name:'Sao kê ngân hàng mô phỏng',kind:'bank',connection:'connected',lastSuccess:'2026-10-31T17:00:00+07:00',lastAttempt:'2026-10-31T17:00:00+07:00',version:1},{id:'S-PRICE',name:'Giá cổ phiếu & vàng giả',kind:'price',connection:'connected',lastSuccess:'2026-10-31T17:00:00+07:00',lastAttempt:'2026-10-31T17:00:00+07:00',version:1}],reviews:[],plans:[],goals:[],simulations:[],imports:[],audit:[],counter:10,fault:'none'};
 if(scenario==='F-EMPTY'){s.accounts=[];s.events=[];s.holdings=[];s.sources=[];}
 if(scenario==='F-STALE'){for(const h of s.holdings){h.date='2026-09-30';h.quantities[0].date='2026-09-30';h.quotes[0].date='2026-10-29T17:00:00+07:00';}for(const source of s.sources){source.lastSuccess='2026-10-28T17:00:00+07:00';source.lastAttempt=source.lastSuccess;}}if(scenario==='F-MISSING'){s.holdings[1].quotes=[];s.reviews.push({id:'R-QUALITY',type:'quality',title:'Vàng chưa có giá phù hợp',holding:'gold',status:'open',history:['Giá trị đầy đủ chưa biết; không thay bằng 0.']});}
 if(scenario==='F-TRANSFER'){s.events=[make(1,'transfer','1000000','bank','Chuyển tiền','Chỉ có chân rút tiền','cash')];s.events[0].oneLeg=true;s.events[0].reconciliation='review';s.reviews=[{id:'R-TRANSFER',type:'transfer',title:'Chuyển tiền thiếu chân nhận',event:'DEMO-01',status:'open',history:['Ngân hàng đã giảm; cash chưa tăng.']}];}
 if(scenario==='F-PENDING'){s.events.push({...make(9,'expense','80000','cash','Ăn uống','Bản nháp chưa ghi sổ'),id:'DRAFT-01',date:'2026-10-10',posting:'draft'});s.events.push({...make(9,'expense','70000','bank','Chưa phân loại','Khoản pending cần kiểm tra'),id:'PENDING-01',date:'2026-10-10',posting:'pending',reconciliation:'review'});s.events.push({...make(9,'unknown','200000','bank','Chưa phân loại','Khoản nhận chưa xác định'),id:'UNKNOWN-01',date:'2026-10-10',reconciliation:'review'});s.reviews.push({id:'R-REFUND',type:'refund',event:'UNKNOWN-01',title:'Khoản nhận cần liên kết hoàn tiền',status:'open',history:['Tiền đã tăng; chưa tính thu nhập/refund.']},{id:'R-PENDING',type:'pending',event:'PENDING-01',title:'Khoản chờ quá lâu, chưa ghi sổ',status:'open',history:['Candidate70k không ảnh hưởng actual.']});}
 if(scenario!=='F-BASE'&&scenario!=='F-EMPTY'&&scenario!=='F-TRANSFER')s.reviews.push({id:'R-CATEGORY',type:'category',event:'DEMO-08',title:'Chi chưa phân loại',status:'open',history:['Posted100k vẫn tính chi. Category không đổi tiền.']});
 if(scenario==='F-MOMO-DEMO'){
  const mAccounts:Account[]=[
   {id:'bank',name:'TPBank Chính',kind:'bank',opening:'42000000',date:'2026-09-01',archived:false,source:'S-BANK'},
   {id:'wallet',name:'Ví MoMo',kind:'wallet',opening:'4500000',date:'2026-09-01',archived:false,source:'MoMo AI Sync'},
   {id:'cash',name:'Tiền mặt',kind:'cash',opening:'2500000',date:'2026-09-01',archived:false,source:'Kiểm đếm đầu kỳ'},
  ];
  const mEv=(id:string,kind:Event['kind'],amount:string,account:string,date:string,category:string,description:string,to?:string):Event=>({
   id,kind,amount,account,to,category,description,date,posting:'posted',reconciliation:'clear',
   source:account==='bank'?'S-BANK':account==='wallet'?'Ví MoMo':'Tự ghi nhận',
   reference:`MOMO-${id}`,version:1,history:[`v1 · ${date} · ${description}`],
  });
  const mEvents:Event[]=[
   mEv('MM-INC-09','income','32000000','bank','2026-09-05','Thu nhập','Lương tháng 9'),
   mEv('MM-INC-10','income','32000000','bank','2026-10-05','Thu nhập','Lương tháng 10'),
   mEv('MM-INC-11','income','32000000','bank','2026-11-05','Thu nhập','Lương tháng 11'),
   mEv('MM-VNPT-09','expense','220000','bank','2026-09-23','Hóa đơn','VNPT Internet tháng 9'),
   mEv('MM-VNPT-10','expense','220000','bank','2026-10-23','Hóa đơn','VNPT Internet tháng 10'),
   mEv('MM-VNPT-11','expense','265000','bank','2026-11-23','Hóa đơn','VNPT Internet tháng 11'),
   mEv('MM-EVN-09','expense','850000','bank','2026-09-29','Hóa đơn','EVN Điện lực tháng 9'),
   mEv('MM-EVN-10','expense','880000','bank','2026-10-29','Hóa đơn','EVN Điện lực tháng 10'),
   mEv('MM-RENT-10','expense','6500000','bank','2026-10-06','Hóa đơn','Tiền nhà tháng 10'),
   mEv('MM-RENT-11','expense','6500000','bank','2026-11-06','Hóa đơn','Tiền nhà tháng 11'),
   mEv('MM-CF-10A','expense','110000','wallet','2026-10-10','Ăn uống','Highlands Coffee sáng'),
   mEv('MM-CF-10B','expense','120000','wallet','2026-10-18','Ăn uống','Phúc Long trà sữa'),
   mEv('MM-CF-11A','expense','145000','wallet','2026-11-09','Ăn uống','Highlands Coffee làm việc'),
   mEv('MM-CF-11B','expense','165000','wallet','2026-11-20','Ăn uống','Katinat cà phê meetup'),
   mEv('MM-FOOD-W1','expense','650000','bank','2026-11-02','Ăn uống','Siêu thị WinMart tuần 1'),
   mEv('MM-FOOD-W2','expense','580000','cash','2026-11-11','Ăn uống','Đi chợ & cơm trưa tuần 2'),
   mEv('MM-FJM-01','expense','106500','wallet','2026-11-21','Ăn uống','Siêu thị FujiMart (VnPay) · 6 món: Lavie+Kiềm Nước khoáng chai 5L, Vietcoco Nước dừa tươi hộp 330ml, FJM Trà thái, COOL AIR KCS bạc hà khuynh diệp, FJM Trà bí đao sương sáo hạt chia, Bánh quy nhân socola'),
   mEv('MM-GRAB-01','expense','95000','wallet','2026-11-22','Chưa phân loại','GRAB*A-123 Chuyen xe som'),
   mEv('MM-FOOD-NOW','expense','320000','cash','2026-11-24','Ăn uống','Ăn tối cùng gia đình'),
  ];
  return {
   ...s,
   scenario:'F-MOMO-DEMO',
   clock:'2026-11-25T18:00:00+07:00',
   tracking:'2026-09-01',
   accounts:mAccounts,
   events:mEvents,
   plans:[
    {id:'MM-PLAN-RENT',name:'Tiền nhà cố định',kind:'expense',amount:'6500000',account:'bank',date:'2026-10-06',end:'2027-12-31',recurrence:'monthly',day:6,category:'Hóa đơn',archived:false,version:1,baselineCash:null,baselineAssets:null,history:['v1 · tiền nhà cố định']},
   ],
   monthlyBudgets:[
    {id:'BUDGET_2026-11',version:1,month:'2026-11',accountIds:['bank','wallet','cash'],income:'32000000',reserve:'10000000',categories:[{category:'Ăn uống',amount:'3000000'},{category:'Hóa đơn',amount:'8500000'},{category:'Mua sắm',amount:'2500000'},{category:'Đi lại',amount:'1000000'}]},
   ],
   goals:[
    {id:'MM-GOAL-HOUSE',name:'Mua nhà 2 tỷ',target:'2000000000',due:'2031-11-01',status:'active',priority:1,allocations:[{id:'MM-AL-1',account:'bank',amount:'25000000',date:'2026-11-05'}],contributionSchedule:{amount:'10000000',account:'bank',start:'2026-12-05',day:5},projection:{criterion:'savings',profile:'balanced',targetBasis:'nominal',expenseMultiple:25,liquidMonths:3,icon:'house'},history:['v1 · Mục tiêu 5 năm']},
   ],
   reviews:[{id:'R-MOMO-CAT',type:'category',event:'MM-GRAB-01',title:'GRAB*A-123 chưa phân loại',status:'open',history:['Chờ chuẩn hóa thương hiệu & phân loại']}],
   counter:50,
  };
 }
 return s;
}
export const CSV_SAMPLE='date,reference,debit,credit,description,currency\n2026-10-10,EXTRA-01,0,100000,Thu bổ sung,VND\n,EXTRA-02,50000,0,Thiếu ngày,VND\n2026-10-07,REF-DEMO-06,600000,0,Đồ dùng gia đình,VND';
