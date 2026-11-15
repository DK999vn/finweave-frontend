import {AgentConversation} from './AgentPlanning';
import {useOperational} from '../app/operational-context';
import {Mascot} from '../components/Mascot';
import {ChatMascot} from '../components/FloatingPet';
export {Mascot} from '../components/Mascot';
import {
  AiChatWelcomeCards,
  AiMessageEnhancement,
  AiStudioHeaderBar,
  AiStudioProvider,
} from '../components/AiDecisionStudio';
import {useId} from 'react';
import {useNavigate} from 'react-router';
import {Send,ShieldCheck,Square,ArrowUpRight} from 'lucide-react';
import {useApp,MoneyValue,PrivateText} from '../app/context';
import {Button,Badge,Empty} from '../components/ui';
import {Subtabs} from './Home';
import {useChat} from '../app/chat-provider';
import type {ChatMessage as Message} from '../app/chat-provider';
export {ChatProvider,useChat} from '../app/chat-provider';

const SNAPSHOT_ECHO_PREFIX = 'Kết quả đọc từ dữ liệu đã chụp.';

function normalizeChatInputForBackend(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  if (/\b(?:otp|password|bearer|api[_ -]?key|access[_ -]?token|refresh[_ -]?token)\b|-----BEGIN|https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return trimmed.replace(/\b(\d{7,12})\b/g, (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
}

interface DisplayTurn {
  key: string;
  question: string;
  answer: Message;
}

function pairConversationTurns(messages: Message[]): DisplayTurn[] {
  const turns: DisplayTurn[] = [];
  for (let i = 0; i < messages.length; i++) {
    const current = messages[i];
    const next = messages[i + 1];
    if (
      !current.result &&
      !current.error &&
      !current.text &&
      next &&
      (next.result || next.error) &&
      current.prompt &&
      !current.prompt.startsWith(SNAPSHOT_ECHO_PREFIX)
    ) {
      turns.push({ key: next.id, question: current.prompt, answer: next });
      i++;
      continue;
    }
    turns.push({ key: current.id, question: current.prompt, answer: current });
  }
  return turns;
}

export function Assistant({compact=false}:{compact?:boolean}){
  const{store,location,masked}=useApp();
  const chat=useChat();
  const op=useOperational();
  const nav=useNavigate();
  const id=useId();
  const history=!compact&&location.pathname==='/ai/history';
  const turns=pairConversationTurns(chat.messages);
  const canEnhance=!compact&&!history&&(!store?.fault||store.fault==='none');

  const sendUnified=(rawText:string)=>{
    if(masked||!!chat.pending||op.busy)return;
    const prepared=normalizeChatInputForBackend(rawText);
    if(!prepared)return;
    if(chat.editingDraftId){
      const draft=op.state?.drafts.find(d=>d.id===chat.editingDraftId);
      if(draft)void op.execute('reviseDraftByMessage',{id:draft.id,expectedVersion:draft.version,text:prepared}).then(()=>chat.setDraft('')).catch(()=>{});
    }else{
      chat.send(prepared);
    }
  };

  const evidence=(m:Message)=>{
    chat.setPanel(false);
    const q=new URLSearchParams(m.url);
    q.delete('selected');
    nav((m.result?.tool==='getPortfolio'?'/home/assets':m.result?.tool==='getPlanForecast'?'/plan':m.result?.tool==='getGoalProgress'?'/plan/goals':m.result?.tool==='getSimulation'?'/plan/simulation':'/transactions')+'?'+q);
  };

  const content=<div className={`stack chat ${compact?'compact':''}`}>
    {!compact&&<>
      <div className="page-heading">
        <div>
          <div className="eyebrow">TRỢ LÝ AI · CÓ CĂN CỨ TRƯỚC KHI TRẢ LỜI</div>
          <h1>{history?'Lịch sử giữ cả ngữ cảnh.':'Hỏi để hiểu tiền của bạn.'}</h1>
        </div>
      </div>
      <Subtabs items={[{path:'/ai',label:'Trò chuyện'},{path:'/ai/history',label:'Lịch sử hội thoại'}]}/>
    </>}
    {!compact&&!history&&<AiStudioHeaderBar/>}
    <ChatMascot active={compact||!chat.panel}/>
    <div className="row">
      <Button disabled={!!chat.pending} onClick={chat.newConversation}>Hội thoại mới</Button>
      {chat.conversations.map(c=><Button key={c.id} disabled={!!chat.pending||masked} onClick={()=>chat.selectConversation(c.id)}><PrivateText>{c.title}</PrivateText></Button>)}
      {chat.hasMoreConversations&&<Button disabled={chat.historyFetching||!!chat.pending||masked} onClick={chat.loadMoreConversations}>Tải thêm hội thoại</Button>}
    </div>
    {chat.hasMoreMessages&&<Button disabled={chat.historyFetching||!!chat.pending||masked} onClick={chat.loadMoreMessages}>Tải thêm tin nhắn</Button>}
    {chat.historyError&&<div role="alert" className="notice error">{chat.historyError.message}<Button onClick={chat.refetchHistory}>Tải lại lịch sử</Button></div>}
    {chat.historyLoading&&<p role="status">Đang tải lịch sử…</p>}
    {!turns.length&&!chat.pending&&!op.state?.runs.some(r=>r.conversationId===chat.activeConversationId)
      ? <div className="stack">
          <Empty title={history?'Chưa có lịch sử':'Một con số, nhiều điều để hiểu'}/>
          {!compact&&!history&&<AiChatWelcomeCards disabled={!!chat.pending||op.busy} onSelectPrompt={sendUnified}/>}
        </div>
      : <div className="messages">
          {turns.map(({key,question,answer:m},idx)=><article className="message" key={key}>
            <div className="user-message"><PrivateText replacement="Đã ẩn nội dung câu hỏi">{question}</PrivateText></div>
            <div className="assistant-message">
              <div className="message-mascot"><Mascot size={36} animated={false}/>Thần tài</div>
              <div className="row between">
                <Badge tone={m.error?'error':m.nav.startsWith('/plan')?'planned':''}>{m.error?'Chưa có kết quả':'Dữ liệu đã chụp · Có căn cứ'}</Badge>
                <span className="meta muted">v{m.version} · {m.time.slice(0,10)}</span>
              </div>
              {(m.context!==chat.context||m.version!==store?.version)&&<p className="small" style={{color:'var(--color-warning)'}}>Kết quả ở context/snapshot cũ. Gửi câu hỏi mới để dùng dữ liệu hiện tại.</p>}
              {m.error
                ? <div className="notice error" role="alert">{m.error}<Button onClick={()=>chat.send(question)} disabled={!!chat.pending||masked} style={{marginTop:12}}>Thử lại với context hiện tại</Button></div>
                : <>
                    <p className="small" style={{marginTop:12}}><PrivateText replacement="Đã ẩn toàn bộ lời giải thích có thể chứa số tài chính">{m.text}</PrivateText></p>
                    <div className="ai-metrics">{m.result?.metrics.map((r,i)=><div key={i}><span className="meta muted"><PrivateText replacement="Chỉ tiêu đã ẩn">{r.label}</PrivateText></span><strong><MoneyValue value={r.value}/></strong><span className="meta muted">{({actual:'Thực tế',planned:'Kế hoạch',simulated:'Mô phỏng',unknown:'Chưa biết'} as Record<string,string>)[r.classification]}</span></div>)}</div>
                    {canEnhance&&<AiMessageEnhancement messageId={m.id} prompt={question} autoRun={idx===turns.length-1}/>}
                    <details className="chart-table"><summary>ToolResult & bằng chứng</summary><p className="meta muted">{m.result?.tool} · {m.result?.id}</p><p className="meta muted">Time {m.time} · version {m.version} · period/scope lưu trong context</p><p className="small break"><PrivateText replacement="Đã ẩn bằng chứng có nội dung tài chính">{m.result?.evidence.join(' · ')||'Không có đối tượng phù hợp'}</PrivateText></p></details>
                    <Button onClick={()=>evidence(m)}>Mở căn cứ <ArrowUpRight size={16}/></Button>
                  </>}
            </div>
          </article>)}
        </div>}
    <AgentConversation/>
    {chat.cancelError&&<div className="notice error" role="alert">{chat.cancelError}</div>}
    {chat.pending&&<div className="notice info" role="status"><p>Đang đọc snapshot v{chat.pending.version} từ {chat.pending.nav}…</p><p className="meta muted">Context được giữ tại thời điểm gửi; đổi navigation không áp lại số mới vào câu trả lời này.</p><Button onClick={chat.cancel} style={{marginTop:8}}><Square size={14}/>Hủy phản hồi đang chờ</Button></div>}
    {!history&&<>
      <div className="op-actions">
        <Button type="button" disabled={masked||op.busy} onClick={()=>void op.beginAgent('goal')}>Cùng đặt mục tiêu</Button>
        <Button type="button" disabled={masked||op.busy} onClick={()=>void op.beginAgent('plan')}>Cùng lập kế hoạch</Button>
      </div>
      <div className="suggestions">{['Tiền đang ở đâu?','Nhóm chi nào lớn nhất?','Giải thích kế hoạch','Mục tiêu đang đủ tiền chưa?'].map(p=><button key={p} onClick={()=>chat.setDraft(p)} disabled={masked||!!chat.pending}>{p}</button>)}</div>
      {chat.editingDraftId&&<div className="notice info small">Đang chỉnh bản nháp trong hội thoại này. Ví dụ: “góp 2.000.000 VND mỗi tháng”, “tháng 12/2026 không góp”.<Button onClick={()=>chat.setEditingDraftId(null)}>Trở về hỏi–đáp</Button></div>}
      <form className="composer" onSubmit={e=>{e.preventDefault();sendUnified(chat.draft);}}>
        <label className="sr-only" htmlFor={id}>Câu hỏi cho trợ lý</label>
        <textarea
          id={id}
          rows={2}
          maxLength={500}
          placeholder={masked?'Nội dung đã ẩn. Bật hiển thị để hỏi.':'Hỏi bất cứ điều gì về tiền của bạn (VD: Có nên mua laptop 15 triệu? Nên phân bổ tiền nhàn rỗi vào đâu?)…'}
          value={masked?'':chat.draft}
          disabled={masked}
          onChange={e=>chat.setDraft(e.target.value)}
          onKeyDown={e=>{
            if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){
              e.preventDefault();
              if(chat.draft.trim())sendUnified(chat.draft);
            }
          }}
        />
        <Button type="submit" variant="primary" className="icon-btn" aria-label="Gửi câu hỏi" disabled={!chat.draft.trim()||!!chat.pending||op.busy||masked}><Send size={18}/></Button>
      </form>
      <p className="meta muted"><ShieldCheck size={12}/> Trợ lý kết hợp dữ liệu sổ cái &amp; Gemini AI Gateway. Bạn cần xem thay đổi và xác nhận riêng trước khi áp dụng.</p>
    </>}
    {compact&&<Button onClick={()=>{chat.setPanel(false);nav('/ai'+location.search);}}>Mở hội thoại đầy đủ <ArrowUpRight size={16}/></Button>}
  </div>;

  return compact?content:<AiStudioProvider>{content}</AiStudioProvider>;
}
