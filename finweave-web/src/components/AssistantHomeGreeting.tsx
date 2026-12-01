import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Type } from 'lucide-react';
import { dataMode } from '../services/api';
import { Badge, Button } from './ui';
import { loadAssistantFontSize, saveAssistantFontSize } from '../domain/ai-chat-media';

interface HomeGreetingData {
  greetingText: string;
  wishText: string;
}

const LOCAL_GREETINGS = [
  'Chào bạn, chúc ngày mới cân bằng tài chính!',
  'Xin chào bạn, mọi con số trong sổ đều sẵn sàng.',
  'Chào bạn, cần kiểm tra khoản nào cứ nhắn mình nhé.',
];
const LOCAL_WISHES = [
  'Chúc bạn một ngày minh bạch dòng tiền và an tâm từng quyết định.',
  'Nhớ giữ nhịp theo dõi chi tiêu đều đặn để luôn chủ động nhé.',
];

export function AssistantHomeGreeting({
  displayName,
  onFontSizeChange,
}: {
  displayName?: string;
  onFontSizeChange: (size: 'normal' | 'large') => void;
}) {
  const [fontSize, setFontSize] = useState<'normal' | 'large'>(() => loadAssistantFontSize());
  const [remote, setRemote] = useState<HomeGreetingData | null>(null);
  const firstVisit = useMemo(() => {
    try {
      const k = 'fw.assistant.seen_ai_disclosure.v1';
      if (!localStorage.getItem(k)) {
        localStorage.setItem(k, '1');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    onFontSizeChange(fontSize);
  }, [fontSize, onFontSizeChange]);

  useEffect(() => {
    if (dataMode !== 'backend') return;
    let cancelled = false;
    const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
    void fetch(`${base}/v2/ai/home/greeting`, { method: 'GET', credentials: 'include', signal: AbortSignal.timeout(3000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.greeting?.greetingText) {
          setRemote({ greetingText: String(d.greeting.greetingText), wishText: String(d.greeting.wishText ?? '') });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const fallbackGreeting = LOCAL_GREETINGS[Math.floor(Date.now() / 60_000) % LOCAL_GREETINGS.length].replace('bạn', displayName?.trim() || 'bạn');
  const gText = remote?.greetingText ?? fallbackGreeting;
  const wText = remote?.wishText ?? LOCAL_WISHES[0];

  return (
    <section className="card stack assistant-greeting-card" data-testid="assistant-home-greeting" data-ai-generated="true">
      <div className="row between assistant-greeting-head">
        <span className="row small assistant-greeting-title">
          <Sparkles size={15} className="assistant-greeting-icon" aria-hidden="true" />
          <strong>{gText}</strong>
          <Badge>Trợ lý</Badge>
        </span>
        <Button
          variant="ghost"
          onClick={() => {
            const next = fontSize === 'large' ? 'normal' : 'large';
            setFontSize(next);
            saveAssistantFontSize(next);
            onFontSizeChange(next);
          }}
        >
          <Type size={14} /> Cỡ chữ: {fontSize === 'large' ? 'Lớn' : 'Thường'}
        </Button>
      </div>
      <p className="meta muted small" style={{ margin: 0 }}>{wText}</p>
      {firstVisit && (
        <p className="small" style={{ margin: 0, color: 'var(--color-primary)' }}>
          Bạn đang trò chuyện với trợ lý AI. Mọi câu trả lời liên quan tiền chỉ được ghi sổ khi bạn xác nhận.
        </p>
      )}
    </section>
  );
}
