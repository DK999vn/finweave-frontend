import {useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useApp,MoneyValue} from '../app/context';
import {dataMode} from '../services/api';
import {isOldPrice} from '../domain/price-label';
import {marketRetry,readMarketBoard,syncMarketHoldings} from '../services/market-sync';
import type {LiveMarketSnapshot} from '../services/live-market';
import {Badge,Button} from './ui';
const queryOptions={queryKey:['market-real'],queryFn:readMarketBoard,refetchInterval:false as const,refetchOnWindowFocus:false,refetchOnReconnect:false,staleTime:Infinity,...marketRetry};
export function MarketAutoSync(){const {store}=useApp(),client=useQueryClient();const q=useQuery({...queryOptions,enabled:dataMode==='backend'&&!!store});const lock=useRef(false),profiles=store?.holdings.map(h=>h.id+':'+h.catalogId).join(',');useEffect(()=>{if(!q.data||!store||lock.current)return;lock.current=true;void syncMarketHoldings(q.data,true).then(async result=>{if(result.updated)await client.invalidateQueries({queryKey:['fw']});client.setQueryData(['market-sync-status'],{errors:result.errors,at:new Date().toISOString()});}).catch(()=>{client.setQueryData(['market-sync-status'],{errors:['Chưa đồng bộ được báo giá vào tài sản. Hệ thống sẽ thử lại ở đợt thu thập tiếp theo.'],at:new Date().toISOString()});}).finally(()=>{lock.current=false;});},[q.dataUpdatedAt,profiles,client]);return null;}
export function LiveMarketTicker(_props:{onMarketLoaded?:(m:LiveMarketSnapshot)=>void}){const {store}=useApp(),client=useQueryClient();const q=useQuery({...queryOptions,enabled:dataMode==='backend'&&!!store});const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[search,setSearch]=useState('');
 const syncStatus=useQuery<{errors:string[];at:string}>({queryKey:['market-sync-status'],queryFn:async()=>client.getQueryData<{errors:string[];at:string}>(['market-sync-status'])??{errors:[],at:''},enabled:false});
 const board=q.data;
 return <section className="card stack"><div className="row between"><div><h2>Giá vàng & cổ phiếu</h2><p className="small muted">{board?.collectedAt?'Cập nhật lúc '+new Date(board.collectedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Chưa có giá'} · Bấm Làm mới để lấy giá mới.</p></div><Button disabled={q.isFetching} onClick={()=>void q.refetch()}>{q.isFetching?'Đang lấy…':'Làm mới'}</Button></div>
 {q.error&&<p className="notice error" role="alert">{q.error.message}</p>}{board?.errors.map(e=><p key={e} className="notice warning">{e}</p>)}
 <div className="grid three">{board?.gold.map(g=><div className="card" key={g.catalogId}><h3>{g.source.replace(' · mua vào','')}</h3><p>Mua vào / chỉ: <strong><MoneyValue value={g.price}/></strong></p><p>Bán ra / chỉ: <MoneyValue value={g.sell??null}/></p><p className="small muted">{isOldPrice(g.at)&&<><Badge tone="warning">Giá cũ</Badge> </>}Nguồn ghi nhận {new Date(g.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</p><a href={g.url} target="_blank" rel="noreferrer">Bảng giá chính thức</a></div>)}</div>
 {!board?.gold.length&&<p className="small muted">Chưa có giá vàng.</p>}
 <details><summary>Giá cổ phiếu ({board?.stocks.length??0} mã từ VNDIRECT)</summary><div className="field"><label htmlFor="real-stock-search">Lọc mã cổ phiếu</label><input id="real-stock-search" value={search} onChange={e=>setSearch(e.target.value.toUpperCase())} placeholder="FPT, VCB…"/></div><div className="table-wrap"><table><thead><tr><th>Mã</th><th>Giá khớp (₫/cổ phiếu)</th><th>Thay đổi</th><th>Thời điểm nguồn</th><th>Nguồn</th></tr></thead><tbody>{board?.stocks.filter(s=>!search||s.symbol?.includes(search)).map(s=><tr key={s.symbol}><td>{s.symbol}</td><td><MoneyValue value={s.price}/></td><td>{String(s.changePct ?? '').replace('.', ',')}%</td><td>{isOldPrice(s.at)&&<><Badge tone="warning">Giá cũ</Badge> </>}{new Date(s.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</td><td><a href={s.url} target="_blank" rel="noreferrer">{s.source}</a></td></tr>)}</tbody></table></div>
 </details>
 {syncStatus.data?.errors.map(e=><p className="notice warning" role="status" key={e}>{e}</p>)}
 {!board?.stocks.length&&<p className="small muted">Chưa có giá cổ phiếu.</p>}
 <Button disabled={busy||!board} onClick={async()=>{if(!board)return;setBusy(true);try{const r=await syncMarketHoldings(board);await client.invalidateQueries({queryKey:['fw']});setMessage(r.errors.join(' ')||(r.updated?'Đã cập nhật giá cho '+r.updated+' tài sản.':'Không có giá nào mới hơn giá đã lưu.'));}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}}>{busy?'Đang cập nhật…':'Cập nhật giá vào tài sản'}</Button>{message&&<p role="status">{message}</p>}
 </section>;
}
