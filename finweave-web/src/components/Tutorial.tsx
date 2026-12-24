// Hướng dẫn bắt buộc cho sổ mới: tạo tài khoản, có số tiền đầu tiên, rồi giới thiệu các chức năng chính (bỏ qua được).
import { useEffect, useState } from 'react';
import { Database, Home, Mic, PiggyBank, Route as RouteIcon, Sparkles } from 'lucide-react';
import { action } from '../app/actions';
import { useApp } from '../app/context';
import { useView } from '../app/view';
import { tutorialStep, type TutorialProgress } from '../domain/tutorial';
import { isSandboxIdentity, useAuth } from '../features/Auth';
import { activeWorkspace } from '../services/real-transport';
import { Button, Modal } from './ui';
import './tutorial.css';

const SLIDES = [
  { icon: Sparkles, title: 'Trợ lý AI', text: 'Hỏi về tiền của bạn và nhờ tư vấn trước khi mua sắm.' },
  { icon: Home, title: 'Tổng quan', text: 'Xem hôm nay tiêu được bao nhiêu, còn lại bao nhiêu sau hóa đơn.' },
  { icon: Mic, title: 'Ghi nhanh', text: 'Ghi khoản thu chi bằng một câu, giọng nói hoặc ảnh hóa đơn.' },
  { icon: Database, title: 'Data', text: 'Xem lại mọi giao dịch, nguồn tiền và những mục cần kiểm tra.' },
  { icon: RouteIcon, title: 'Kế hoạch', text: 'Đặt ngân sách tháng và mục tiêu để dành.' },
  { icon: PiggyBank, title: 'Chúc bạn trải nghiệm tốt!', text: 'Sổ của bạn đã sẵn sàng.' },
];
const SLIDE_MS = 3500;

function Tour({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;
  const { icon: Icon, title, text } = SLIDES[index];
  // Tự chuyển màn; người chọn giảm chuyển động thì tự bấm "Tiếp".
  useEffect(() => {
    if (last || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => setIndex((i) => i + 1), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [index, last]);
  return (
    <div className="stack tutorial-tour">
      <div className="tutorial-slide" key={index} aria-live="polite">
        <span className="tutorial-icon"><Icon size={40} aria-hidden="true" /></span>
        <strong>{title}</strong>
        <p className="muted">{text}</p>
      </div>
      <div className="tutorial-dots" aria-hidden="true">
        {SLIDES.map((s, i) => <span key={s.title} className={i === index ? 'on' : ''} />)}
      </div>
      <div className="row tutorial-actions">
        {!last && <Button variant="ghost" onClick={() => setIndex(SLIDES.length - 1)}>Bỏ qua giới thiệu</Button>}
        <Button variant="primary" onClick={() => (last ? onDone() : setIndex(index + 1))}>{last ? 'Bắt đầu dùng' : 'Tiếp'}</Button>
      </div>
    </div>
  );
}

const automated = () => typeof navigator !== 'undefined' && Boolean(navigator.webdriver);

function read(key: string): TutorialProgress {
  try {
    const value = localStorage.getItem(key);
    return value === 'active' || value === 'done' ? value : null;
  } catch {
    return null;
  }
}

/** `paused`: đang mở form nhập thì ẩn hướng dẫn để người dùng nhập. */
export function Tutorial({ paused, openAction }: { paused: boolean; openAction: (kind: string) => void }) {
  const { store } = useApp();
  const { user, endSession } = useAuth();
  const { setAction } = useView();
  const key = 'fw.tutorial.v1.' + (activeWorkspace() ?? user?.email ?? '');
  const [progress, setProgress] = useState<TutorialProgress>(() => read(key));
  const step = store && user && !isSandboxIdentity(user) && !automated() ? tutorialStep(progress, store) : null;
  const save = (value: 'active' | 'done') => {
    setProgress(value);
    try { localStorage.setItem(key, value); } catch { /* trình duyệt chặn lưu: chỉ nhớ trong phiên */ }
  };
  useEffect(() => {
    if (step && progress === null) save('active');
  }, [step, progress]);

  if (!step || paused) return null;

  // Khoản đầu tiên là tiền vừa nhận: mở sẵn form ở loại "Thu nhập".
  const enterFirstAmount = () => {
    const spec = action(store!, 'event');
    const preset: Record<string, string> = { kind: 'income', category: 'Thu nhập' };
    setAction({ ...spec, fields: spec.fields.map((f) => (preset[f.key] ? { ...f, initial: preset[f.key] } : f)) });
  };
  return (
    <Modal
      open
      lockClose
      onClose={() => {}}
      className="tutorial"
      title={step === 'account' ? 'Bước 1/2: Tạo tài khoản đầu tiên' : step === 'money' ? 'Bước 2/2: Ghi số tiền đầu tiên' : 'FinWeave giúp bạn những gì'}
      description={
        step === 'account'
          ? 'Chọn nơi bạn đang giữ tiền (ngân hàng, ví hoặc tiền mặt) và nhập số tiền đang có vào ô "Số dư đầu kỳ".'
          : step === 'money'
            ? 'Tài khoản đang là 0 ₫. Hãy nhập tay khoản tiền đầu tiên bạn vừa nhận.'
            : ''
      }
    >
      {step === 'tour' ? <Tour onDone={() => save('done')} /> : (
        <div className="row tutorial-actions">
          <Button variant="ghost" onClick={() => void endSession()}>Đăng xuất</Button>
          <Button variant="primary" onClick={() => (step === 'account' ? openAction('account') : enterFirstAmount())}>
            {step === 'account' ? 'Tạo tài khoản' : 'Nhập số tiền'}
          </Button>
        </div>
      )}
    </Modal>
  );
}
