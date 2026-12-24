import { useEffect, useRef, useState } from 'react';
import type { InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string; onSearch: (value: string) => void };

/**
 * Ô tìm kiếm giữ chữ đang gõ ngay tại chỗ; ngừng gõ 300 ms, bấm Enter hoặc rời ô thì mới báo ra ngoài để lọc.
 * Trước đây giá trị lấy từ URL, cập nhật trễ hơn bàn phím nên bộ gõ tiếng Việt chép lặp chữ ("pho" thành "pphphopho").
 */
export function SearchInput({ value, onSearch, ...rest }: Props) {
  const [text, setText] = useState(value);
  const sent = useRef(value), timer = useRef<ReturnType<typeof setTimeout>>(undefined), latest = useRef(onSearch);
  latest.current = onSearch;
  useEffect(() => {
    // Chỉ nhận giá trị từ ngoài khi nó đổi vì lý do khác (Xóa bộ lọc, mở liên kết), không phải do ô này vừa báo ra.
    if (value === sent.current) return;
    clearTimeout(timer.current);
    sent.current = value;
    setText(value);
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const send = (next: string) => { clearTimeout(timer.current); if (next !== sent.current) { sent.current = next; latest.current(next); } };
  return <input {...rest} value={text} onBlur={(e) => send(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(e.currentTarget.value); }} onChange={(e) => {
    const next = e.target.value;
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => send(next), 300);
  }} />;
}
