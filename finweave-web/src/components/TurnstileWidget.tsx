// FR-AUTH-14: widget Turnstile. Script của Cloudflare chỉ tải ở trang cần (không tải trên landing);
// CSP của app mở riêng https://challenges.cloudflare.com (infra/cloudflare/pages.ts).
import { useEffect, useRef, useState } from 'react';
import { setTurnstileToken, TURNSTILE_ENABLED, TURNSTILE_SITE_KEY } from '../services/turnstile';
import { Button } from './ui';

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('TURNSTILE_MISSING')));
    script.onerror = () => {
      loading = null;
      reject(new Error('TURNSTILE_LOAD_FAILED'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Gọi `onReady(true)` khi đã có mã hợp lệ. Không bật Turnstile thì báo sẵn sàng ngay và không vẽ gì. */
export function TurnstileWidget({ onReady }: { onReady: (ready: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!TURNSTILE_ENABLED) {
      onReady(true);
      return;
    }
    onReady(false);
    setFailed(false);
    let widgetId: string | undefined;
    let alive = true;
    // Không tải được trong 10 giây thì báo người dùng bấm thử lại.
    const timer = window.setTimeout(() => alive && !widgetId && setFailed(true), 10_000);
    loadTurnstile()
      .then((api) => {
        if (!alive || !box.current) return;
        widgetId = api.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language: 'vi',
          callback: (token: string) => {
            setTurnstileToken(token);
            onReady(true);
          },
          'expired-callback': () => {
            setTurnstileToken('');
            onReady(false);
          },
          'error-callback': () => {
            setTurnstileToken('');
            onReady(false);
            setFailed(true);
          },
        });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (widgetId) window.turnstile?.remove(widgetId);
      setTurnstileToken('');
    };
    // onReady là setter ổn định từ trang cha; chỉ vẽ lại khi bấm thử lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (!TURNSTILE_ENABLED) return null;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div ref={box} data-testid="turnstile-box" />
      {failed && (
        <p className="notice error" role="alert" style={{ margin: 0 }}>
          Không kiểm tra được kết nối.{' '}
          <Button type="button" variant="ghost" onClick={() => setAttempt((n) => n + 1)}>
            Bấm thử lại
          </Button>
        </p>
      )}
    </div>
  );
}
