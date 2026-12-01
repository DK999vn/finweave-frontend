// G13, FR-AUTH-09: xác thực lại thật (mật khẩu + mã xác nhận qua email) trước khi xuất dữ liệu, xóa tài khoản
// hay bật mức AI Tự động. Server ghi `reauth_at` vào phiên và tự kiểm trong 5 phút; client không tự khai là đã xác thực.
// Chế độ dữ liệu mẫu (synthetic_mock) không có máy chủ nên giữ một ô xác nhận mô phỏng.
import { useState } from 'react';
import { dataMode } from '../services/api';
import { realCall, requestOptions } from '../services/real-transport';
import { Button } from './ui';

export function ReauthPrompt({ verifiedUntil, onVerified }: { verifiedUntil: number; onVerified: (until: number) => void }) {
  const [password, setPassword] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fresh = verifiedUntil > Date.now();

  if (dataMode !== 'backend') {
    return (
      <label className="row small" style={{ gap: 6 }}>
        <input type="checkbox" checked={fresh} onChange={(e) => onVerified(e.target.checked ? Date.now() + 300_000 : 0)} />
        Đã xác thực lại chủ tài khoản (mô phỏng trên dữ liệu mẫu)
      </label>
    );
  }
  if (fresh) {
    return <p className="notice info small" style={{ margin: 0 }}>Đã xác thực lại, có hiệu lực tới {new Date(verifiedUntil).toLocaleTimeString('vi-VN')}.</p>;
  }

  const run = async (step: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await step();
    } catch (e) {
      setError((e as Error)?.message || 'Chưa xác thực lại được. Thử lại.');
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      const r: any = await realCall('requestOwnerReauthentication', { password }, { workspaceId: null, mutation: requestOptions(undefined, null) });
      setChallengeId(String(r?.data?.challengeId ?? ''));
      setPassword('');
    });
  const verify = () =>
    run(async () => {
      const r: any = await realCall('verifyOwnerReauthentication', { challengeId, code: code.trim() }, { workspaceId: null, mutation: requestOptions(undefined, null) });
      const until = Date.parse(String(r?.data?.reauthenticatedUntil ?? '')) || Date.now() + 300_000;
      setChallengeId('');
      setCode('');
      onVerified(until);
    });

  return (
    <div className="stack" style={{ gap: 6 }}>
      <p className="small muted" style={{ margin: 0 }}>Vì đây là thao tác nhạy cảm, hãy xác thực lại: nhập mật khẩu, rồi nhập mã xác nhận gửi qua email.</p>
      {!challengeId ? (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <input type="password" autoComplete="current-password" placeholder="Mật khẩu" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button disabled={busy || [...password].length < 15} onClick={() => void send()}>Gửi mã xác nhận</Button>
        </div>
      ) : (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Mã 6 số" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <Button variant="primary" disabled={busy || code.length !== 6} onClick={() => void verify()}>Xác nhận</Button>
        </div>
      )}
      {error && <p className="notice error small" role="alert" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}
