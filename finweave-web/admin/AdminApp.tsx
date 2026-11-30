import React, { useEffect, useRef, useState, useCallback, lazy, Suspense } from 'react';
import { NavLink, Navigate, useLocation } from 'react-router';
import { Activity, Users, Database, Workflow, ShieldAlert, Bot, RefreshCw, LogOut, ShieldCheck, Flag } from 'lucide-react';
import { Button, Modal } from '../src/components/ui';
import { adminGateway, adminDataMode, reauthenticateAdmin, adminTelemetry, type TelemetryReadResult } from './api';
import { deriveSignals, type TelemetrySample, type DerivedSignals } from './telemetry';
import { label, time, type JobItem } from './labels';
import type { AdminSessionDTO, OpsState, OpsActionInput, OpsPreviewDTO } from './contracts';

import { OverviewPage } from './pages/OverviewPage';
const AiEnginePage = lazy(() => import('./pages/AiEnginePage').then((m) => ({ default: m.AiEnginePage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));
const JobsPage = lazy(() => import('./pages/JobsPage').then((m) => ({ default: m.JobsPage })));
const AccountsPage = lazy(() => import('./pages/AccountsPage').then((m) => ({ default: m.AccountsPage })));
const AuditPage = lazy(() => import('./pages/AuditPage').then((m) => ({ default: m.AuditPage })));
const FeatureFlagsPage = lazy(() => import('./pages/FeatureFlagsPage').then((m) => ({ default: m.FeatureFlagsPage })));

const pages = [
  { path: 'overview', label: 'Tổng quan & Giám sát', icon: Activity },
  { path: 'ai', label: 'AI Engine', icon: Bot },
  { path: 'sources', label: 'Nguồn & bộ đọc', icon: Database },
  { path: 'jobs', label: 'Tác vụ', icon: Workflow },
  { path: 'accounts', label: 'Tài khoản & thiết bị', icon: Users },
  { path: 'audit', label: 'Kiểm toán & sự cố', icon: ShieldAlert },
  { path: 'flags', label: 'Cờ tính năng', icon: Flag },
];

export function AdminApp() {
  const [reauthOpen, setReauthOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [notice, setNotice] = useState('');

  const [session, setSession] = useState<AdminSessionDTO | null>(null);
  const [state, setState] = useState<OpsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Modals & Action confirmation state
  const [action, setAction] = useState<Omit<OpsActionInput, 'reason'> | null>(null);
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState<OpsPreviewDTO | null>(null);
  const [detail, setDetail] = useState<JobItem | null>(null);

  // Telemetry HUD state
  const [currentSample, setCurrentSample] = useState<TelemetrySample | null>(null);
  const [prevSample, setPrevSample] = useState<TelemetrySample | null>(null);
  const [telemetryState, setTelemetryState] = useState<'ok' | 'unavailable' | 'loading'>('loading');
  const [telemetryReason, setTelemetryReason] = useState<string | undefined>();
  const [historyRps, setHistoryRps] = useState<number[]>([]);

  const latch = useRef(false);
  const identity = useRef<string | null>(null);
  const confirmKey = useRef<string | null>(null);
  const location = useLocation();

  const currentPath = location.pathname.split('/')[2] ?? 'overview';
  const currentTitle = pages.find(p => p.path === currentPath)?.label ?? 'Tổng quan & Giám sát';

  const loadSnapshot = useCallback(async () => {
    if (!session) return;
    try {
      setError('');
      const result = await adminGateway.snapshot(session.id);
      if (identity.current === session.id) {
        setState(result);
      }
    } catch (e) {
      if (identity.current === session.id) {
        setError((e as Error).message);
        if ((e as { code?: string }).code === 'UNAUTHENTICATED') {
          setSession(null);
          setState(null);
          identity.current = null;
        }
      }
    }
  }, [session]);

  const loadTelemetry = useCallback(async () => {
    try {
      const res: TelemetryReadResult = await adminTelemetry.read();
      if (res.state === 'ok' && res.sample) {
        setPrevSample(prev => {
          if (prev && res.sample) {
            const sig = deriveSignals(prev, res.sample);
            setHistoryRps(h => [...h.slice(-19), sig.requestsPerSec]);
          }
          return res.sample;
        });
        setCurrentSample(res.sample);
        setTelemetryState('ok');
        setTelemetryReason(undefined);
      } else {
        setTelemetryState('unavailable');
        setTelemetryReason(res.reason);
      }
    } catch (err) {
      setTelemetryState('unavailable');
      setTelemetryReason((err as Error).message);
    }
  }, []);

  const logout = () => {
    const id = session?.id;
    identity.current = null;
    setSession(null);
    setState(null);
    setPreview(null);
    setAction(null);
    setDetail(null);
    confirmKey.current = null;
    if (id) {
      void adminGateway.signOut(id).catch(e => setError((e as Error).message));
    }
  };

  useEffect(() => {
    if (!session) return;
    identity.current = session.id;
    void loadSnapshot();
    void loadTelemetry();

    const timer = setTimeout(logout, Math.max(0, session.expiresAt - Date.now()));
    const pollInterval = adminDataMode === 'backend' ? 15000 : 30000;
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadSnapshot();
        void loadTelemetry();
      }
    }, pollInterval);

    return () => {
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, [session?.id, loadSnapshot, loadTelemetry]);

  useEffect(() => {
    document.title = 'FinWeave Admin · ' + currentTitle;
    document.getElementById('admin-main')?.focus();
  }, [currentTitle]);

  const openAction = (value: Omit<OpsActionInput, 'reason'>) => {
    setAction(value);
    setReason('');
    setPreview(null);
    confirmKey.current = null;
    setError('');
  };

  const submitAction = async () => {
    if (!session || !action || latch.current) return;
    latch.current = true;
    setBusy(true);
    setError('');
    try {
      if (!preview) {
        const captured = session.id;
        const result = await adminGateway.preview(session.id, { ...action, reason });
        if (identity.current !== captured) return;
        setPreview(result);
        confirmKey.current = crypto.randomUUID();
      } else {
        const result = await adminGateway.confirm(session.id, preview, confirmKey.current!);
        if ((result as { disposition?: string }).disposition === 'accepted') {
          setNotice('Máy chủ đã tiếp nhận yêu cầu. Theo dõi nhật ký để biết đã áp dụng hoặc bị từ chối.');
        }
        await loadSnapshot();
        if (identity.current !== session.id) return;
        setAction(null);
        setPreview(null);
        confirmKey.current = null;
      }
    } catch (e) {
      setError((e as Error).message);
      if (['VERSION_CONFLICT', 'PREVIEW_EXPIRED'].includes((e as { code?: string }).code ?? '')) {
        setPreview(null);
        confirmKey.current = null;
        await loadSnapshot();
      }
    } finally {
      latch.current = false;
      setBusy(false);
    }
  };

  const signals = currentSample ? deriveSignals(prevSample, currentSample) : null;
  const isBackend = adminDataMode === 'backend';

  // LOGIN SCREEN
  if (!session) {
    return (
      <main className="admin-login">
        <div className="admin-login-card stack">
          <div className="admin-brand">
            <span>FW</span>
            <strong>
              FinWeave <small>Operations</small>
            </strong>
          </div>
          <h1>Quản trị vận hành</h1>
          <p>Không gian kiểm soát an toàn nguồn dữ liệu, tác vụ async, AI engine và giám sát viễn trắc.</p>

          <div className={`notice ${isBackend ? 'success' : 'info'}`}>
            <ShieldCheck size={18} /> {isBackend ? 'MÁY CHỦ PRODUCTION THẬT: Đang kết nối trực tiếp Cổng Ops 4311 & Neon PostgreSQL. Yêu cầu mật khẩu quản trị và mã 2 lớp TOTP MFA.' : 'Phiên minh họa chỉ chứa metadata tổng hợp. Không dùng tài khoản hoặc dữ liệu tài chính cá nhân.'}
          </div>

          {!isBackend && (
            <Button
              variant="primary"
              disabled={busy}
              onClick={async () => {
                if (latch.current) return;
                latch.current = true;
                setBusy(true);
                try {
                  const next = await adminGateway.signIn();
                  setSession(next);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  latch.current = false;
                  setBusy(false);
                }
              }}
            >
              Mở phiên quản trị minh họa
            </Button>
          )}

          {isBackend && (
            <>
              <div className="field">
                <label htmlFor="admin-email">Email quản trị</label>
                <input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="admin@finweave.app"
                />
              </div>
              <div className="field">
                <label htmlFor="admin-password">Mật khẩu</label>
                <input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="admin-mfa">Mã MFA</label>
                <input
                  id="admin-mfa"
                  inputMode="numeric"
                  value={mfaCode}
                  onChange={e => setMfaCode(e.target.value)}
                  placeholder="6 chữ số TOTP"
                />
              </div>
              {error && <div className="notice error" role="alert">{error}</div>}
              <Button
                variant="primary"
                disabled={busy || !email || !password || !mfaCode}
                onClick={async () => {
                  if (latch.current) return;
                  latch.current = true;
                  setBusy(true);
                  try {
                    const next = await adminGateway.signIn({ email, password, mfaCode });
                    setPassword('');
                    setMfaCode('');
                    setSession(next);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    latch.current = false;
                    setBusy(false);
                  }
                }}
              >
                Đăng nhập quản trị
              </Button>
            </>
          )}

          <p className="small muted">{isBackend ? 'Hệ thống Ops phân quyền đa người dùng với vai trò độc lập fw_neon_ops & fw_neon_ops_business.' : 'Xác thực và kiểm quyền máy chủ thật cần được kết nối trước khi phát hành.'}</p>
        </div>
      </main>
    );
  }

  // AUTHENTICATED DASHBOARD SHELL
  return (
    <div className="admin-shell">
      <a href="#admin-main" className="skip">
        Đến nội dung vận hành
      </a>

      {/* SIDEBAR NAVIGATION */}
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span>FW</span>
          <strong>
            FinWeave <small>Operations</small>
          </strong>
        </div>

        <nav aria-label="Điều hướng quản trị">
          {pages.map(p => (
            <NavLink key={p.path} to={'/admin/' + p.path}>
              <p.icon size={19} />
              {p.label}
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <span className={`badge ${isBackend ? 'tone-healthy' : 'tone-warning'}`}>
            {isBackend ? 'Máy chủ Production' : 'Môi trường minh họa'}
          </span>
          <Button variant="ghost" onClick={logout}>
            <LogOut size={17} />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="admin-body">
        <header className="admin-header">
          <span>
            <ShieldCheck size={16} /> Phiên admin riêng · Zero-Trust metadata
          </span>
          <div className="row wrap">
            {isBackend && (
              <Button
                onClick={() => {
                  setPassword('');
                  setMfaCode('');
                  setReauthOpen(true);
                }}
              >
                Xác thực lại
              </Button>
            )}
            <Button disabled={busy} onClick={() => { void loadSnapshot(); void loadTelemetry(); }}>
              <RefreshCw size={16} />
              Làm mới
            </Button>
          </div>
        </header>

        <main id="admin-main" className="admin-main stack" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <div className="eyebrow">FINWEAVE / OPERATIONS</div>
              <h1>{currentTitle}</h1>
            </div>
            <span className="meta muted">
              {state?.build} · {state ? time(state.asOf) : 'Đang tải'}
            </span>
          </div>

          {notice && <p className="notice info" role="status">{notice}</p>}
          {error && !action && <p className="notice error" role="alert">{error}</p>}

          {!state ? (
            <p role="status">Đang tải dữ liệu vận hành…</p>
          ) : (
            <Suspense fallback={<p role="status">Đang tải phân hệ…</p>}>
              {currentPath === 'overview' && (
                <OverviewPage
                  state={state}
                  sample={currentSample}
                  signals={signals}
                  telemetryState={telemetryState}
                  telemetryReason={telemetryReason}
                  historyRps={historyRps}
                  onRefreshTelemetry={loadTelemetry}
                  openAction={openAction}
                />
              )}

              {currentPath === 'ai' && (
                <AiEnginePage
                  state={state}
                  isBackendMode={isBackend}
                  telemetrySample={currentSample}
                  openAction={openAction}
                />
              )}

              {currentPath === 'sources' && (
                <SourcesPage state={state} openAction={openAction} />
              )}

              {currentPath === 'jobs' && (
                <JobsPage
                  state={state}
                  openAction={openAction}
                  onSelectDetail={setDetail}
                />
              )}

              {currentPath === 'accounts' && (
                <AccountsPage state={state} />
              )}

              {currentPath === 'audit' && (
                <AuditPage state={state} isBackendMode={isBackend} />
              )}

              {currentPath === 'flags' && (
                <FeatureFlagsPage />
              )}

              {/* ROUTE REDIRECTS FOR LEGACY 7-TAB PATHS */}
              {currentPath === 'quotas' && <Navigate to="/admin/ai" replace />}
              {currentPath === 'releases' && <Navigate to="/admin/overview" replace />}
              {currentPath === 'incidents' && <Navigate to="/admin/audit" replace />}
              {!pages.some(p => p.path === currentPath) && (
                <Navigate to="/admin/overview" replace />
              )}
            </Suspense>
          )}
        </main>
      </div>

      {/* ACTION MODAL (Preview -> Confirm) */}
      {action && (
        <Modal
          open
          onClose={() => {
            setAction(null);
            setPreview(null);
          }}
          title={label[action.action]}
          description="Thao tác vận hành có kiểm tra phiên bản và lưu nhật ký. Không thay dữ liệu tài chính cá nhân."
        >
          <form
            className="stack"
            onSubmit={e => {
              e.preventDefault();
              void submitAction();
            }}
          >
            <p>
              Đối tượng {action.id} · v{action.expectedVersion}
            </p>
            <div className="field">
              <label htmlFor="ops-reason">Lý do thao tác *</label>
              <textarea
                id="ops-reason"
                required
                minLength={3}
                maxLength={300}
                rows={3}
                value={reason}
                onChange={e => {
                  setReason(e.target.value);
                  setPreview(null);
                  confirmKey.current = null;
                }}
                placeholder="Chỉ ghi lý do vận hành, không nhập dữ liệu tài chính riêng hoặc thông tin bí mật."
              />
            </div>
            {preview && (
              <div className="notice info stack">
                <strong>Tác động sau khi xác nhận</strong>
                <p>{preview.impact}</p>
                <p className="meta muted">
                  Dữ liệu v{preview.snapshotVersion} · hết hạn {time(preview.expiresAt)} · mã {preview.digest.slice(0, 12)}
                </p>
              </div>
            )}
            {error && <div className="notice error" role="alert">{error}</div>}
            <div className="dialog-footer">
              <Button
                type="button"
                onClick={() => {
                  setAction(null);
                  setPreview(null);
                }}
              >
                Đóng
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={busy || reason.trim().length < 3}
              >
                {busy ? 'Đang xử lý…' : preview ? 'Xác nhận thao tác' : 'Xem tác động'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* REAUTHENTICATE MFA MODAL */}
      {reauthOpen && (
        <Modal
          open
          onClose={() => setReauthOpen(false)}
          title="Xác thực lại quản trị"
          description="Mật khẩu và mã MFA mới để xác nhận thao tác có quyền cao."
        >
          <form
            className="stack"
            onSubmit={async e => {
              e.preventDefault();
              if (latch.current) return;
              latch.current = true;
              setBusy(true);
              try {
                await reauthenticateAdmin(password, mfaCode);
                setReauthOpen(false);
                setPassword('');
                setMfaCode('');
                setError('');
              } catch (err) {
                setError((err as Error).message);
              } finally {
                latch.current = false;
                setBusy(false);
              }
            }}
          >
            <div className="field">
              <label htmlFor="reauth-password">Mật khẩu</label>
              <input
                id="reauth-password"
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="reauth-mfa">Mã MFA</label>
              <input
                id="reauth-mfa"
                required
                inputMode="numeric"
                value={mfaCode}
                onChange={e => setMfaCode(e.target.value)}
              />
            </div>
            {error && <p role="alert" className="notice error">{error}</p>}
            <Button type="submit" disabled={busy}>
              Xác nhận
            </Button>
          </form>
        </Modal>
      )}

      {/* JOB DETAIL MODAL */}
      {detail && (
        <Modal
          open
          onClose={() => setDetail(null)}
          title={'Tác vụ ' + detail.id}
          description="Thông tin vận hành đã giới hạn, không có payload tài chính hoặc thông báo thô."
        >
          <dl className="admin-details">
            <dt>Loại</dt>
            <dd>{label[detail.type] ?? detail.type}</dd>
            <dt>Nguồn</dt>
            <dd>{detail.sourceId}</dd>
            <dt>Trạng thái</dt>
            <dd>{label[detail.state] ?? detail.state}</dd>
            <dt>Yêu cầu lúc</dt>
            <dd>{time(detail.requestedAt)}</dd>
            <dt>Cập nhật lúc</dt>
            <dd>{time(detail.updatedAt)}</dd>
            <dt>Số lần thử</dt>
            <dd>{detail.attempts}</dd>
            <dt>Mã yêu cầu</dt>
            <dd>{detail.requestId}</dd>
            <dt>Mã lỗi đã lọc</dt>
            <dd>{detail.errorCode ? label[detail.errorCode] ?? detail.errorCode : 'Không có'}</dd>
          </dl>
        </Modal>
      )}
    </div>
  );
}
