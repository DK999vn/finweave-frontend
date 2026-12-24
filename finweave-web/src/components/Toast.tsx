import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { scheduleDismiss, type ToastTone } from './toast-timer';

/** Đặt `key` theo nội dung để mỗi thông báo mới được đếm lại từ đầu. */
export function Toast({ tone, className, onDismiss, children }: { tone: ToastTone; className: string; onDismiss: () => void; children: ReactNode }) {
  const [held, setHeld] = useState(false);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => scheduleDismiss(tone, held, () => dismiss.current()), [tone, held]);
  return (
    <div
      className={className}
      role={tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {children}
    </div>
  );
}
