import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { Button, Badge } from './ui';
import { isSandboxIdentity, useAuth } from '../features/Auth';
import { useApp } from '../app/context';
import { dataMode, network } from '../services/api';
import { readCsrfCookie } from '../services/csrf';
import { selectWorkspace } from '../services/real-transport';

type DemoScenario = 'F-MOMO-DEMO' | 'F-BASE' | 'F-EMPTY';

const DEMO_DATASET_OPTIONS: readonly { value: DemoScenario; label: string }[] = [
  { value: 'F-MOMO-DEMO', label: 'Dữ liệu cuộc thi' },
  { value: 'F-BASE', label: 'Sổ mới' },
  { value: 'F-EMPTY', label: 'Trống' },
];

export function DemoBanner() {
  const { user, endSession } = useAuth();
  const { refetch, setToast } = useApp();
  const qc = useQueryClient();
  const [scenario, setScenario] = useState<DemoScenario>('F-MOMO-DEMO');
  const [busy, setBusy] = useState(false);

  if (!isSandboxIdentity(user)) return null;

  const handleReset = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (dataMode === 'synthetic_mock') {
        await network('/__mock/v1/demo/sandbox/reset', { scenario });
      } else {
        const base = ((typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_API_URL : '') || '').replace(/\/$/, '');
        const csrf = readCsrfCookie('user');
        const res = await fetch(`${base}/v2/demo/sandbox/reset`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-FW-Client': 'web',
            ...(csrf ? { 'X-FW-CSRF': csrf } : {}),
          },
          body: JSON.stringify({ scenario }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.workspaceId) {
          throw new Error(json?.message || 'Không thể làm lại dữ liệu mẫu.');
        }
        selectWorkspace(String(json.workspaceId));
      }
      await qc.invalidateQueries({ queryKey: ['fw'] });
      await refetch();
      const label = DEMO_DATASET_OPTIONS.find((x) => x.value === scenario)?.label ?? scenario;
      setToast(`Đã làm lại dữ liệu mẫu (${label}).`);
    } catch (ex: any) {
      setToast(ex?.message || 'Không thể làm lại dữ liệu mẫu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="demo-strip row between"
      data-testid="sandbox-banner"
      role="region"
      aria-label="Thanh thông báo dữ liệu mẫu"
      style={{ gap: 8, flexWrap: 'wrap', padding: '8px 16px' }}
    >
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Badge tone="unknown">Dữ liệu mẫu · Đăng ký để lưu sổ thật</Badge>
        <Button
          type="button"
          variant="primary"
          data-testid="sandbox-register-btn"
          onClick={() => void endSession(false, '/auth/register')}
        >
          Đăng ký
        </Button>
      </div>
      <div className="row" data-testid="demo-menu" style={{ gap: 8, flexWrap: 'wrap' }}>
        <label className="sr-only" htmlFor="demo-scenario-select">
          Chọn bộ dữ liệu mẫu
        </label>
        <select
          id="demo-scenario-select"
          data-testid="demo-scenario-select"
          value={scenario}
          disabled={busy}
          onChange={(e) => setScenario(e.target.value as DemoScenario)}
        >
          {DEMO_DATASET_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <Button
          type="button"
          data-testid="demo-reset-btn"
          disabled={busy}
          onClick={() => void handleReset()}
        >
          <RotateCcw size={15} />
          {busy ? 'Đang làm lại…' : 'Làm lại dữ liệu mẫu'}
        </Button>
      </div>
    </div>
  );
}
