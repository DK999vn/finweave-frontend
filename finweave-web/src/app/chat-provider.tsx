import type {Detail} from './view';
import {originContext} from '../services/assistant-context';
import type {AssistantOrigin} from '../services/assistant-context';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {useInfiniteQuery,useQueryClient} from '@tanstack/react-query';
import {useApp} from './context';
import {services,queryOptions,ApiError,dataMode} from '../services/api';
import {activeWorkspace} from '../services/real-transport';
import {capturedAIContext,aiMutation,aiErrorMessages} from '../services/assistant';
import type {AiAgentResponse} from '../services/ai-agent';
import {deleteAgentConversation,listAgentConversations,loadAgentConversationMessages,renameAgentConversation} from '../services/ai-conversations';
import type {DTO} from '../contracts/schemas';
export type ChatMessage={id:string;prompt:string;text:string;context:string;nav:string;url:string;time:string;version:number;result?:{mode?:string;id:string;tool:string;metrics:{label:string;value:string|null;classification:string}[];evidence:string[];answer?:DTO<'AIResult'>['answer']};error?:string;agent?:AiAgentResponse};
type LocalTurnEntry={afterId:string|null;message:ChatMessage};
const isBackendMode=dataMode==='backend';
const isAutomated=typeof navigator!=='undefined'&&Boolean(navigator.webdriver);
const activeConvStorageKey=(wsKey:string)=>`fw.ai.activeConv.${wsKey}`;
const localTurnsStorageKey=(wsKey:string)=>`fw.ai.localTurns.${wsKey}`;
function readSessionActiveConv(wsKey:string):string|null{try{return typeof sessionStorage!=='undefined'?sessionStorage.getItem(activeConvStorageKey(wsKey)):null;}catch{return null;}}
function writeSessionActiveConv(wsKey:string,id:string|null){try{if(typeof sessionStorage==='undefined')return;if(id)sessionStorage.setItem(activeConvStorageKey(wsKey),id);else sessionStorage.removeItem(activeConvStorageKey(wsKey));}catch{}}
function readSessionLocalTurns(wsKey:string):LocalTurnEntry[]{if(isBackendMode||isAutomated)return[];try{const raw=typeof sessionStorage!=='undefined'?sessionStorage.getItem(localTurnsStorageKey(wsKey)):null;if(!raw)return[];const parsed=JSON.parse(raw);return Array.isArray(parsed)?parsed:[];}catch{return[];}}
function writeSessionLocalTurns(wsKey:string,turns:LocalTurnEntry[]){if(isBackendMode||isAutomated)return;try{if(typeof sessionStorage!=='undefined')sessionStorage.setItem(localTurnsStorageKey(wsKey),JSON.stringify(turns.slice(-25)));}catch{}}
function legacyMessage(m:DTO<'Message'>):ChatMessage {const c=m.context;const url=new URL(c.route,'http://local');const period={start:c.query.period.start,end:c.query.period.endExclusive,label:c.query.period.start+' → '+c.query.period.endExclusive,scope:c.query.accountIds};const toolNames={reports:'getSpendingReport',portfolio:'getPortfolio',plans:'getPlanForecast',goals:'getGoalProgress',simulation:'getSimulation',insights:'getInsights'};return {id:m.id,prompt:m.text,text:m.result?.text||'',context:JSON.stringify({nav:url.pathname,filters:url.search,period,selected:c.selected?c.selected.type+':'+c.selected.id:null}),nav:url.pathname,url:url.search,time:c.capturedAt,version:c.workspaceVersion,...(m.result?{result:{mode:m.result.mode,id:m.result.id,tool:toolNames[m.result.tool],metrics:m.result.metrics.map(metric=>({label:metric.label||'Chỉ tiêu',value:metric.value?.value??null,classification:metric.classification})),evidence:m.result.evidenceIds,answer:m.result.answer}}:{}),...((m.state==='failed'||m.state==='cancelled')?{error:aiErrorMessages[m.errorCode||'']||'Đã hủy phản hồi. Không có kết quả mới.'}:{})};}
const ChatContext=createContext<any>(null);
export function ChatProvider({children}:{children:ReactNode}) {
 const {store,period,location,generation}=useApp();const client=useQueryClient();const wsKey=(isBackendMode?activeWorkspace():null)||'W-DEMO';
 const [active,setActive]=useState<string|null>(()=>isBackendMode?readSessionActiveConv(wsKey):null),[pending,setPending]=useState<ChatMessage|null>(null),[draft,setDraft]=useState(''),[panel,setPanel]=useState(false),[localErrors,setLocalErrors]=useState<ChatMessage[]>([]),[localTurns,setLocalTurns]=useState<LocalTurnEntry[]>(()=>readSessionLocalTurns(wsKey)),[agentAttachments,setAgentAttachments]=useState<Record<string,AiAgentResponse>>({});const[editingDraftId,setEditingDraftId]=useState<string|null>(null);const[cancelError,setCancelError]=useState('');const[completedResponseId,setCompletedResponseId]=useState<string|null>(null);const cancelRequested=useRef(false);const attempts=useRef(new Map<string,{id?:string;context?:DTO<'AIContext'>;createOptions:ReturnType<typeof aiMutation>;sendOptions:ReturnType<typeof aiMutation>}>());const epoch=useRef(0),busy=useRef(false),serverPending=useRef<DTO<'Message'>|null>(null);
 const previousOrigin=useRef<AssistantOrigin|null>(null);const [pinnedOrigin,setPinnedOrigin]=useState<AssistantOrigin|null>(null);
 useEffect(()=>{if(!location.pathname.startsWith('/ai'))previousOrigin.current={route:location.pathname+location.search,period:structuredClone(period)};},[location.pathname,location.search,period.start,period.end,period.scope.join(',')]);
 const baseOrigin=pinnedOrigin??(!location.pathname.startsWith('/ai')?{route:location.pathname+location.search,period}:previousOrigin.current??{route:'/dashboard'+location.search,period});
 const origin:AssistantOrigin={...baseOrigin,period:structuredClone(period)};
 const context=originContext(origin);
 const query=useInfiniteQuery({
  queryKey:['fw','1.1.0',wsKey,'conversation',active],
  enabled:!!active&&(isBackendMode||!!store),
  initialPageParam:null as string|null,
  queryFn:async({signal,pageParam})=>{
   if(isBackendMode){
    const rows=await loadAgentConversationMessages(active!,wsKey,signal);
    const items:ChatMessage[]=rows.map(r=>({id:r.id,prompt:r.prompt,text:r.text,context,nav:'/ai',url:'',time:r.createdAt||store?.clock||new Date().toISOString(),version:store?.version??1,...(r.response?{agent:r.response}:{})}));
    return {items,hasProcessing:false,nextCursor:null as string|null};
   }
   const page=(await services.listMessages({conversationId:active!,page:{cursor:pageParam,pageSize:10}},queryOptions(signal))).data;
   return {items:page.items.filter(m=>m.state!=='processing').map(legacyMessage),hasProcessing:page.items.some(m=>m.state==='processing'),nextCursor:page.nextCursor};
  },
  getNextPageParam:last=>last.nextCursor,
  refetchInterval:q=>!isBackendMode&&q.state.data?.pages.some(page=>page.hasProcessing)?250:false,
 });
 const conversations=useInfiniteQuery({
  queryKey:['fw','1.1.0',wsKey,'conversations'],
  enabled:!!store&&(panel||/^\/ai(?:\/|$)/i.test(location.pathname)),
  initialPageParam:null as string|null,
  queryFn:async({signal,pageParam})=>{
   if(isBackendMode){
    const rows=await listAgentConversations(wsKey,signal);
    return {items:rows,nextCursor:null as string|null};
   }
   return (await services.listConversations({page:{cursor:pageParam,pageSize:10}},queryOptions(signal))).data;
  },
  getNextPageParam:last=>last.nextCursor,
 });
 useEffect(()=>{if(store&&location.pathname==='/ai/history')void conversations.refetch();},[location.pathname,Boolean(store),wsKey]);
 useEffect(()=>{if(isBackendMode){const restored=readSessionActiveConv(wsKey);setActive(restored);setLocalTurns([]);}else{setActive(null);setLocalTurns(readSessionLocalTurns(wsKey));}},[wsKey]);
 useEffect(()=>{setPinnedOrigin(null);previousOrigin.current=null;epoch.current++;cancelRequested.current=false;setCancelError('');attempts.current.clear();busy.current=false;serverPending.current=null;if(!isBackendMode){setActive(null);setLocalTurns([]);}setEditingDraftId(null);setPending(null);setDraft('');setPanel(false);setLocalErrors([]);setAgentAttachments({});setCompletedResponseId(null);},[generation]);useEffect(()=>()=>{epoch.current++;},[]);
 const clearSelection=()=>{const url=new URL(origin.route,'http://local');url.searchParams.delete('selected');setPinnedOrigin({route:url.pathname+url.search,period:structuredClone(period)});};
 const finishLocalCancel=()=>{cancelRequested.current=false;busy.current=false;serverPending.current=null;setPending(null);setCancelError('');};
 const finishCancel=async(message:DTO<'Message'>)=>{const cancellationEpoch=epoch.current;try{await services.cancelAssistantMessage({id:message.id},aiMutation(store?.version||0));if(cancellationEpoch!==epoch.current)return;cancelRequested.current=false;serverPending.current=null;busy.current=false;setPending(null);setCancelError('');await client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversation']});}catch(e){if(cancellationEpoch!==epoch.current)return;if(e instanceof ApiError&&e.code==='ACTION_NOT_ALLOWED'){const current=await services.getAssistantMessage({id:message.id},queryOptions());if(current.data.state==='completed'){finishLocalCancel();setCancelError('Phản hồi đã hoàn tất trước khi hủy. Kết quả được giữ trong lịch sử.');await client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversation']});return;}}setCancelError('Chưa xác nhận hủy. '+(e as Error).message+' Thử hủy lại hoặc kiểm tra lịch sử.');}};
 const send=async(text:string):Promise<string|null>=>{if(!store||busy.current||!text.trim())return null;busy.current=true;cancelRequested.current=false;setCancelError('');const token=++epoch.current;const base:ChatMessage={id:'LOCAL_'+crypto.randomUUID(),prompt:text.trim().slice(0,500),text:'',context,nav:new URL(origin.route,'http://local').pathname,url:new URL(origin.route,'http://local').search,time:store.clock,version:store.version};const capturedPeriod=structuredClone(origin.period),route=origin.route;setPending(base);
  const attemptKey=JSON.stringify({prompt:base.prompt,context,version:store.version});let attempt=attempts.current.get(attemptKey);if(!attempt){attempt={createOptions:aiMutation(store.version),sendOptions:aiMutation(store.version)};attempts.current.set(attemptKey,attempt);}try{let id=attempt.id||active;if(!id){id=(await services.createConversation({title:base.prompt.slice(0,80)},attempt.createOptions)).data.id;attempt.id=id;if(token!==epoch.current){if(cancelRequested.current)finishLocalCancel();return null;}setActive(id);}const captured=attempt.context||await capturedAIContext(route,capturedPeriod,store.version);attempt.context=captured;if(token!==epoch.current){if(cancelRequested.current)finishLocalCancel();return null;}let message=(await services.sendAssistantMessage({conversationId:id,text:base.prompt,context:captured},attempt.sendOptions)).data;if(token!==epoch.current){if(cancelRequested.current){serverPending.current=message;await finishCancel(message);}return null;}serverPending.current=message;setDraft('');setPending(legacyMessage(message));const deadline=Date.now()+10000;while(message.state==='processing'){if(Date.now()>deadline)throw Error('Phản hồi đang xử lý. Mở lịch sử để kiểm tra; chưa có kết quả mới.');await new Promise(resolve=>setTimeout(resolve,200));if(token!==epoch.current)return null;message=(await services.getAssistantMessage({id:message.id},queryOptions())).data;}if(token===epoch.current&&message.state==='completed')setCompletedResponseId(message.id);await client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversation']});await client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversations']});attempts.current.delete(attemptKey);if(token!==epoch.current)return null;let history=client.getQueryData<{pages:{items:ChatMessage[];nextCursor:string|null}[]}>(['fw','1.1.0',wsKey,'conversation',id]);while(history?.pages.at(-1)?.nextCursor&&!history.pages.some(page=>page.items.some(m=>m.id===message.id))){const next=await query.fetchNextPage();if(token!==epoch.current)return null;history=next.data;}return message.id;
  }catch(e){if(token!==epoch.current&&cancelRequested.current){cancelRequested.current=false;busy.current=false;setPending(null);setDraft(base.prompt);setLocalErrors(previous=>[...previous,{...base,error:'Chưa xác nhận hủy hoặc kết quả request. Kiểm tra lịch sử; thử lại cùng yêu cầu để đối chiếu.'}]);return base.id;}if(token===epoch.current){setLocalErrors(previous=>[...previous,{...base,error:e instanceof ApiError?(aiErrorMessages[e.code]||(e as Error).message):(e as Error).message}]);setDraft(base.prompt);return base.id;}return null;}
  finally{if(token===epoch.current){busy.current=false;serverPending.current=null;setPending(null);}}
 };
 const cancel=async()=>{epoch.current++;cancelRequested.current=true;busy.current=true;setCancelError('');const message=serverPending.current;if(message)await finishCancel(message);};
 const ensureConversation=async(title:string)=>{if(active)return active;if(busy.current)throw Error('Trợ lý đang trả lời. Vui lòng chờ.');const token=epoch.current;const id=(await services.createConversation({title:title.slice(0,80)},aiMutation(store?.version||0))).data.id;if(token!==epoch.current)throw Error('Phiên hội thoại đã thay đổi.');setActive(id);await client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversations']});return id;};
 const attachAgent=(messageId:string,response:AiAgentResponse)=>{if(!messageId)return;setAgentAttachments(prev=>({...prev,[messageId]:response}));};
 const serverMsgs=(query.data?.pages.flatMap(page=>page.items)||[]).map(m=>{const agent=agentAttachments[m.id];return agent?{...m,agent}:m;});
 const addLocalTurn=(prompt:string,response:AiAgentResponse)=>{if(!store)return;const id='AGENT_'+crypto.randomUUID();const afterId=serverMsgs.at(-1)?.id??null;const msg:ChatMessage={id,prompt:prompt.trim().slice(0,500),text:response.narrative,context,nav:new URL(origin.route,'http://local').pathname,url:new URL(origin.route,'http://local').search,time:store.clock,version:store.version,agent:response};setLocalTurns(prev=>{const next=[...prev,{afterId,message:msg}];writeSessionLocalTurns(wsKey,next);return next;});setAgentAttachments(prev=>({...prev,[id]:response}));if(isBackendMode&&response.conversationId){setActive(response.conversationId);writeSessionActiveConv(wsKey,response.conversationId);void client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversations']});}return id;};
 const mergedServerWithLocal:ChatMessage[]=[];
 const normPrompt=(s:string)=>s.trim().slice(0,500);
 const visibleLocalTurns=isBackendMode&&serverMsgs.length>0?localTurns.filter(lt=>!serverMsgs.some(s=>normPrompt(s.prompt)===normPrompt(lt.message.prompt)&&(s.agent?.turnId===lt.message.agent?.turnId||s.text===lt.message.text))):localTurns;
 const appendedNullTurns=visibleLocalTurns.filter(t=>!t.afterId||!serverMsgs.some(s=>s.id===t.afterId));
 for(const s of serverMsgs){mergedServerWithLocal.push(s);for(const lt of visibleLocalTurns)if(lt.afterId===s.id)mergedServerWithLocal.push({...lt.message,agent:agentAttachments[lt.message.id]??lt.message.agent});}
 for(const lt of appendedNullTurns)mergedServerWithLocal.push({...lt.message,agent:agentAttachments[lt.message.id]??lt.message.agent});
 const newConversation=()=>{if(busy.current)return;setActive(null);writeSessionActiveConv(wsKey,null);writeSessionLocalTurns(wsKey,[]);setEditingDraftId(null);setDraft('');setLocalErrors([]);setLocalTurns([]);setAgentAttachments({});};
 const selectConversation=(id:string)=>{if(busy.current)return;setActive(id);writeSessionActiveConv(wsKey,id);setEditingDraftId(null);setLocalErrors([]);setLocalTurns([]);setAgentAttachments({});};
 const renameConversation=async(id:string,title:string)=>{if(isBackendMode){await renameAgentConversation(id,title,wsKey);await client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversations']});}};
 const deleteConversation=async(id:string)=>{if(isBackendMode){await deleteAgentConversation(id,wsKey);if(active===id){setActive(null);writeSessionActiveConv(wsKey,null);setLocalTurns([]);}await client.invalidateQueries({queryKey:['fw','1.1.0',wsKey,'conversations']});}};
 const messages=[...mergedServerWithLocal,...localErrors.map(m=>agentAttachments[m.id]?{...m,agent:agentAttachments[m.id]}:m)];const ask=(prompt:string,selected?:Detail)=>{const captured=structuredClone(origin);if(selected){const url=new URL(captured.route,'http://local');url.searchParams.set('selected',selected.type+':'+selected.id);captured.route=url.pathname+url.search;}setPinnedOrigin(captured);setPanel(true);setDraft(prompt);};
 return <ChatContext.Provider value={{origin,clearSelection,editingDraftId,setEditingDraftId,activeConversationId:active,ensureConversation,messages,agentAttachments,attachAgent,addLocalTurn,pending,completedResponseId,cancelError,draft,setDraft,panel,setPanel,send,cancel,ask,context,newConversation,selectConversation,renameConversation,deleteConversation,conversations:conversations.data?.pages.flatMap(page=>page.items)||[],historyLoading:query.isPending&&!!active,historyError:query.error||conversations.error,refetchHistory:()=>Promise.allSettled([query.refetch(),conversations.refetch()]),hasMoreMessages:!!query.hasNextPage,hasMoreConversations:!!conversations.hasNextPage,historyFetching:query.isFetchingNextPage||conversations.isFetchingNextPage,loadMoreMessages:()=>query.fetchNextPage(),loadMoreConversations:()=>conversations.fetchNextPage()}}>{children}</ChatContext.Provider>;
}
export const useChat=()=>useContext(ChatContext) as {origin:AssistantOrigin;clearSelection:()=>void;editingDraftId:string|null;setEditingDraftId:(id:string|null)=>void;activeConversationId:string|null;ensureConversation:(title:string)=>Promise<string>;messages:ChatMessage[];agentAttachments:Record<string,AiAgentResponse>;attachAgent:(messageId:string,response:AiAgentResponse)=>void;addLocalTurn:(prompt:string,response:AiAgentResponse)=>string|undefined;pending:ChatMessage|null;completedResponseId:string|null;cancelError:string;draft:string;setDraft:(s:string)=>void;panel:boolean;setPanel:(x:boolean)=>void;send:(s:string)=>Promise<string|null>;cancel:()=>void;ask:(s:string,selected?:Detail)=>void;context:string;newConversation:()=>void;selectConversation:(id:string)=>void;renameConversation:(id:string,title:string)=>Promise<void>;deleteConversation:(id:string)=>Promise<void>;conversations:{id:string;title:string;updatedAt?:string}[];historyLoading:boolean;historyError:Error|null;refetchHistory:()=>void;hasMoreMessages:boolean;hasMoreConversations:boolean;historyFetching:boolean;loadMoreMessages:()=>void;loadMoreConversations:()=>void};
