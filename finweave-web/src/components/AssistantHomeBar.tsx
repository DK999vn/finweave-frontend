import { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, Flag, ShieldAlert, TrendingUp } from 'lucide-react';
import type { Store } from '../domain/model';
import {
  computeLocalAssistantHomeSummary,
  recordLocalRadarFeedback,
  toggleMutedAlertType,
  type AssistantHomeSummary,
  type ProactiveAlertType,
  type RadarModelId,
} from '../domain/ai-proactive';
import { dataMode } from '../services/api';
import { activeWorkspace } from '../services/real-transport';
import { Badge, Button } from './ui';
import { PrivateText } from '../app/context';

export function AssistantHomeBar({
  store,
  masked,
  busy,
  onPickPrompt,
  onNotice,
}: {
  store: Store;
  masked: boolean;
  busy: boolean;
  onPickPrompt: (prompt: string) => void;
  onNotice: (msg: string) => void;
}) {
  const localSummary = useMemo(() => computeLocalAssistantHomeSummary(store, store.clock), [store]);
  const [remoteSummary, setRemoteSummary] = useState<AssistantHomeSummary | null>(null);
  const [mutedOverride, setMutedOverride] = useState<ProactiveAlertType[]>(localSummary.mutedAlertTypes);

  useEffect(() => {
    if (dataMode !== 'backend') {
      setRemoteSummary(null);
      return;
    }
    let cancelled = false;
    const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
    const ws = activeWorkspace();
    const qs = ws ? `?workspaceId=${encodeURIComponent(ws)}` : '';
    void fetch(`${base}/v2/ai/home${qs}`, { method: 'GET', credentials: 'include', signal: AbortSignal.timeout(4000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.threeThingsToKnow)) {
          setRemoteSummary(data as AssistantHomeSummary);
          if (Array.isArray(data.mutedAlertTypes)) setMutedOverride(data.mutedAlertTypes);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [store.version]);

  const home = remoteSummary ?? localSummary;

  const handleToggleMute = async (type: ProactiveAlertType) => {
    if (type === 'security_alert') {
      onNotice('Cảnh báo bảo mật tài khoản không thể tắt.');
      return;
    }
    const nextMuted = toggleMutedAlertType(type);
    setMutedOverride(nextMuted);
    if (dataMode === 'backend') {
      const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
      await fetch(`${base}/v2/ai/alert-preferences`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: activeWorkspace(), mutedTypes: nextMuted }),
      }).catch(() => {});
    }
    onNotice('Đã cập nhật tùy chọn cảnh báo chủ động.');
  };

  const handleRadarWrong = async (modelId: RadarModelId) => {
    recordLocalRadarFeedback(modelId, 'Không đúng');
    if (dataMode === 'backend') {
      const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
      await fetch(`${base}/v2/ai/radar-feedback`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: activeWorkspace(), modelId, note: 'Không đúng' }),
      }).catch(() => {});
    }
    onNotice('Đã ghi nhận phản hồi "Không đúng" để hiệu chỉnh Radar.');
  };

  return (
    <details className="card assistant-home-bar" data-testid="assistant-home-bar">
      <summary className="row between" style={{ cursor: 'pointer', gap: 8, flexWrap: 'wrap' }}>
        <span className="row" style={{ gap: 6 }}>
          <TrendingUp size={16} />
          <strong>{home.collapsedHeadline}</strong>
          <Badge tone={home.alerts.length > 0 ? 'warning' : 'positive'}>
            {home.alerts.length > 0 ? `${home.alerts.length} cảnh báo` : 'Bản tin tuần & Radar'}
          </Badge>
        </span>
        <span className="meta muted small">
          <PrivateText replacement="Bản tin tuần đang ẩn">{home.weeklyRecap.summaryText}</PrivateText>
        </span>
      </summary>

      <div className="stack" style={{ gap: 10, marginTop: 10 }}>
        <div className="notice info small">
          <strong>Bản tin tuần:</strong>{' '}
          <PrivateText replacement="Số liệu bản tin tuần đã ẩn">{home.weeklyRecap.summaryText}</PrivateText>
        </div>

        {home.alerts.length > 0 ? (
          <div className="stack" style={{ gap: 6 }}>
            {home.alerts.map((a) => (
              <div key={a.id} className="row between card" style={{ padding: '8px 10px', gap: 8, flexWrap: 'wrap' }}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="row small" style={{ gap: 6 }}>
                    {a.type === 'security_alert' ? <ShieldAlert size={14} /> : <Bell size={14} />}
                    <strong>{a.title}</strong>
                  </span>
                  <span className="meta muted small">
                    <PrivateText replacement="Chi tiết cảnh báo đang ẩn">{a.detail}</PrivateText>
                  </span>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Button disabled={masked || busy} onClick={() => onPickPrompt(a.actionPrompt)}>
                    {a.actionLabel}
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={!a.canMute}
                    title={a.canMute ? 'Tắt loại cảnh báo này' : 'Cảnh báo bảo mật không tắt được'}
                    onClick={() => void handleToggleMute(a.type)}
                  >
                    <BellOff size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          home.noAlertsNotice && <p className="meta muted small">{home.noAlertsNotice}</p>
        )}

        {home.radarSignals.length > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            <strong className="small">Radar dự báo (khoảng ước tính)</strong>
            {home.radarSignals.map((r) => (
              <div key={r.modelId} className="row between card" style={{ padding: '8px 10px', gap: 8, flexWrap: 'wrap' }}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="small">
                    <strong>{r.title}</strong> ·{' '}
                    <PrivateText replacement="••••••">{r.rangeText}</PrivateText>
                  </span>
                  <span className="meta muted small">
                    <PrivateText replacement="Chi tiết dự báo đang ẩn">{r.summary}</PrivateText>
                  </span>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Button disabled={masked || busy} onClick={() => onPickPrompt(r.actionPrompt)}>
                    {r.actionLabel}
                  </Button>
                  <Button variant="ghost" onClick={() => void handleRadarWrong(r.modelId)}>
                    <Flag size={13} />
                    Không đúng
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {home.actionSuggestions.length > 0 && (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {home.actionSuggestions.slice(0, 3).map((chip) => (
              <Button key={chip.id} disabled={masked || busy} onClick={() => onPickPrompt(chip.prompt)}>
                {chip.label}
              </Button>
            ))}
          </div>
        )}
        {mutedOverride.length > 0 && (
          <span className="meta muted small">Đang tạm tắt: {mutedOverride.join(', ')} (loại bảo mật luôn bật).</span>
        )}
      </div>
    </details>
  );
}
