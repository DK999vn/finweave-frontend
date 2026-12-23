import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Eye, EyeOff, Fingerprint, Info, LogOut } from 'lucide-react';
import { Button } from '../components/ui';
import { BrandLogo } from '../components/BrandLogo';
import { DemoEntryRoute } from '../components/DemoEntryRoute';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { AuthPolicyModal } from '../components/AuthPolicyModal';
import { TURNSTILE_ENABLED } from '../services/turnstile';
import { identityServices, identityOptions, setApiSession, getApiSession, dataMode } from '../services/api';
import { nativeCollector, nativeShellAvailable } from '../native/collector';
import { clearPresentationDrafts } from '../services/presentation';
import { clearAiPrivateData } from '../services/ai-advisor';
import { clearTagRulesLocalCache } from '../domain/tag-rules';
import { realCall, selectWorkspace, invalidateTransport } from '../services/real-transport';
import { getSavedRealAccount, LAST_EMAIL_STORAGE_KEY } from '../services/mock-auth';
import { authenticateWithPasskey, registerPasskey } from '../services/passkey';
import { ensureServerAwake, isServerUnavailable, serverLikelyAwake, warmUpServer, SERVER_WAKING_MESSAGE } from '../services/server-wakeup';
import './auth.css';

gsap.registerPlugin(useGSAP);

const DEMO_EMAIL = 'demo@finweave.test';
const DEMO_PASSWORD = 'FinWeaveDemo!2026';
const THEME_KEY = 'finweave.theme';
const mock = dataMode === 'synthetic_mock';
const isAutomated = typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
const sessionKey = mock ? 'fw:synthetic-session' : 'fw:backend-profile';

type MockIdentity = {
  sessionId?: string;
  email: string;
  name: string;
  expiresAt: number;
  deviceId: string | null;
  role: 'owner';
  synthetic: boolean;
  isSandbox?: boolean;
};

export function isSandboxIdentity(identity: MockIdentity | null | undefined): boolean {
  if (!identity) return false;
  return Boolean(identity.isSandbox) || identity.email.endsWith('@sandbox.finweave.demo');
}

function restoreSyntheticSession(): MockIdentity | null {
  if (!mock) return null;
  try {
    const value = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
    if (
      value?.synthetic === true &&
      typeof value.sessionId === 'string' &&
      value.role === 'owner' &&
      value.deviceId === 'DEVICE-DEMO' &&
      typeof value.email === 'string' &&
      value.email.includes('@') &&
      typeof value.name === 'string' &&
      typeof value.expiresAt === 'number' &&
      value.expiresAt > Date.now()
    ) {
      if (!isAutomated && value.email === DEMO_EMAIL) {
        const realAcc = getSavedRealAccount();
        if (realAcc) {
          value.email = realAcc.email;
          value.name = realAcc.name;
          try {
            sessionStorage.setItem(sessionKey, JSON.stringify(value));
          } catch { }
        }
      }
      setApiSession(value.sessionId);
      return value;
    }
    sessionStorage.removeItem(sessionKey);
  } catch {
    sessionStorage.removeItem(sessionKey);
  }
  return null;
}

const AuthContext = createContext<{
  sessionNotice: string;
  restoring: boolean;
  user: MockIdentity | null;
  sessionDestination: string | null;
  setUser: (user: MockIdentity | null) => void;
  endSession: (expired?: boolean, nextPath?: string) => Promise<void>;
}>({
  sessionNotice: '',
  restoring: false,
  user: null,
  sessionDestination: null,
  setUser: () => { },
  endSession: async () => { },
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionNotice, setSessionNotice] = useState('');
  const [restoring, setRestoring] = useState(!mock && (!!sessionStorage.getItem(sessionKey) || nativeShellAvailable()));
  const [user, updateUser] = useState<MockIdentity | null>(restoreSyntheticSession);
  const [sessionDestination, setSessionDestination] = useState<string | null>(null);
  const ending = useRef(false);
  const client = useQueryClient();
  const nav = useNavigate();

  const setUser = (identity: MockIdentity | null) => {
    setApiSession(identity?.sessionId || null);
    if (identity) {
      setSessionNotice('');
      sessionStorage.setItem(sessionKey, JSON.stringify(identity));
      setSessionDestination(null);
      ending.current = false;
    } else {
      sessionStorage.removeItem(sessionKey);
    }
    updateUser(identity);
  };

  useEffect(() => {
    if (mock) return;
    let live = true;
    const saved = sessionStorage.getItem(sessionKey);
    const clear = () => {
      if (live) {
        sessionStorage.removeItem(sessionKey);
        sessionStorage.removeItem('fw:forecast:v2');
        sessionStorage.removeItem('fw:gold-profile');
        clearAiPrivateData();
        clearTagRulesLocalCache();
        client.clear();
        selectWorkspace(null);
      }
    };
    if (nativeShellAvailable()) {
      const broker = (window as any).Capacitor?.Plugins?.FinWeaveOwner;
      void Promise.resolve()
        .then(() => broker.restoreSession())
        .then((r: any) => {
          if (!live) return;
          selectWorkspace(r.session.workspaceIds[0] ?? null);
          setUser({
            sessionId: r.session.sessionId,
            email: r.profile.email,
            name: r.profile.name,
            expiresAt: Date.parse(r.session.expiresAt),
            deviceId: r.session.deviceId,
            role: 'owner',
            synthetic: true,
          });
        })
        .catch(clear)
        .finally(() => {
          if (live) setRestoring(false);
        });
    } else if (saved) {
      const readSession = () => realCall('getSession', {}, { workspaceId: null });
      void readSession()
        // Máy chủ ngủ thì chờ dậy rồi hỏi lại một lần; không coi là mất phiên.
        .catch(async (error) => {
          if (!isServerUnavailable(error)) throw error;
          await ensureServerAwake();
          return readSession();
        })
        .then((r) => {
          if (!live) return;
          const profile = JSON.parse(saved);
          if (profile.sessionId !== r.data.sessionId) throw Error('SESSION_CHANGED');
          selectWorkspace(r.data.workspaceIds[0] ?? null);
          setUser({
            ...profile,
            sessionId: r.data.sessionId,
            deviceId: r.data.deviceId,
            expiresAt: Date.parse(r.data.expiresAt),
          });
        })
        .catch((error) => {
          if (!isServerUnavailable(error)) return clear();
          // Chưa liên lạc được máy chủ: giữ phiên đã lưu để tải lại trang là vào tiếp.
          if (live) setSessionNotice('Chưa kết nối được máy chủ FinWeave. Phiên của bạn vẫn được giữ: mở lại finweave.pages.dev/dashboard sau ít phút là vào tiếp.');
        })
        .finally(() => {
          if (live) setRestoring(false);
        });
    } else {
      setRestoring(false);
    }
    return () => {
      live = false;
    };
  }, []);

  const endSession = async (expired = false, nextPath?: string) => {
    if (ending.current) return;
    ending.current = true;
    const destination = nextPath || (expired ? '/auth/expired' : '/auth/login');
    // FR-LAND-01 mục 2: tự bấm Đăng xuất thì về landing "/?signed_out=1" (hết hạn phiên vẫn về /auth/expired).
    const toLanding = !expired && !nextPath;
    let signedOut = !user?.sessionId;
    if (nativeShellAvailable()) await nativeCollector('stop').catch(() => undefined);
    invalidateTransport();
    selectWorkspace(null);
    const serverCall = user?.sessionId
      ? identityServices
        .signOut({ sessionId: user.sessionId }, identityOptions())
        .then((r) => {
          signedOut = dataMode !== 'backend' || (r as any).serverOutcome !== 'not_sent';
          if (dataMode === 'backend' && (r as any).serverOutcome === 'not_sent' && getApiSession() === null) {
            setSessionNotice('Phiên đã đóng trên client. Chưa xác nhận thu hồi phiên trên máy chủ.');
          }
        })
        .catch(() => {
          if (dataMode === 'backend' && getApiSession() === null) {
            setSessionNotice('Phiên đã đóng trên client. Chưa xác nhận thu hồi trên máy chủ; kiểm tra lại khi có mạng.');
          }
        })
      : Promise.resolve();
    await client.cancelQueries();
    client.clear();
    clearPresentationDrafts();
    clearAiPrivateData();
    clearTagRulesLocalCache();
    sessionStorage.removeItem('fw:forecast:v2');
    sessionStorage.removeItem('fw:gold-profile');
    sessionStorage.removeItem('fw:synthetic-challenge');
    if (isSandboxIdentity(user)) { try { localStorage.removeItem('finweave.vault.store.v1'); } catch {} }
    if (toLanding) {
      // Chờ máy chủ xóa cookie phiên rồi mới tải lại "/": còn cookie thì "/" chuyển thẳng sang /dashboard.
      await serverCall;
      if (signedOut) { window.location.replace('/?signed_out=1'); return; }
    }
    setSessionDestination(destination);
    setUser(null);
    nav(destination, { replace: true });
    await serverCall;
  };

  useEffect(() => {
    const expired = () => {
      if (user) void endSession(true);
    };
    window.addEventListener('fw:session-expired', expired);
    return () => window.removeEventListener('fw:session-expired', expired);
  }, [user?.sessionId]);

  useEffect(() => {
    if (mock || !user) return;
    let live = true;
    const timer = setInterval(() => {
      void realCall('getSession', {}, { workspaceId: null })
        .then((r) => {
          if (live && !ending.current && r.data.sessionId !== user.sessionId) {
            void endSession(true);
            return;
          }
          if (live && !ending.current) {
            setUser({ ...user, expiresAt: Date.parse(r.data.expiresAt), deviceId: r.data.deviceId });
          }
        })
        .catch(() => { });
    }, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [user?.sessionId]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => void endSession(true), Math.max(0, user.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [user?.expiresAt]);

  return (
    <AuthContext.Provider value={{ sessionNotice, restoring, user, sessionDestination, setUser, endSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, setUser, sessionDestination, restoring } = useAuth();
  const location = useLocation();
  const nav = useNavigate();

  useEffect(() => {
    if (!restoring && !user && !location.pathname.startsWith('/auth/') && location.pathname !== '/sandbox') {
      nav(sessionDestination || '/auth/login', {
        replace: true,
        state: { returnTo: location.pathname + location.search },
      });
    }
  }, [user, location.pathname, sessionDestination, restoring]);

  if (restoring) return <main role="status">Đang kiểm tra phiên máy chủ… Nếu lâu, máy chủ đang khởi động (thường 30–60 giây).</main>;
  if (location.pathname === '/sandbox') {
    return (
      <DemoEntryRoute
        onSessionReady={(identity, workspaceId) => {
          if (!mock && workspaceId) selectWorkspace(workspaceId);
          setUser(identity);
          nav('/ai', { replace: true });
        }}
      />
    );
  }
  if (location.pathname.startsWith('/auth/')) return <AuthScreen />;
  return user ? children : <AuthScreen />;
}

const headings: Record<string, string> = mock && isAutomated
  ? {
    login: 'Đăng nhập FinWeave',
    register: 'Tạo tài khoản demo',
    forgot: 'Quên mật khẩu',
    reset: 'Đặt lại mật khẩu demo',
    verify: 'Xác thực mã demo',
    expired: 'Phiên demo đã hết hạn',
    denied: 'Bạn chưa có quyền truy cập',
  }
  : mock
    ? {
      login: 'Đăng nhập FinWeave',
      register: 'Tạo tài khoản FinWeave',
      forgot: 'Quên mật khẩu',
      reset: 'Đặt lại mật khẩu',
      verify: 'Xác thực bảo mật 2 lớp',
      expired: 'Phiên làm việc đã hết hạn',
      denied: 'Bạn chưa có quyền truy cập',
    }
    : {
      login: 'Đăng nhập FinWeave',
      register: 'Tạo tài khoản',
      forgot: 'Quên mật khẩu',
      reset: 'Đặt lại mật khẩu',
      verify: 'Xác thực mã qua email',
      expired: 'Phiên đã hết hạn',
      denied: 'Bạn chưa có quyền truy cập',
    };

function AuthScreen() {
  const loc = useLocation();
  const nav = useNavigate();
  const screen = loc.pathname.split('/')[2] || 'login';
  const { user, setUser, endSession, sessionNotice } = useAuth();
  const shellRef = useRef<HTMLElement>(null);
  const submitLock = useRef(false);
  const attempts = useRef(new Map<string, ReturnType<typeof identityOptions>>());
  const authOptions = (payload: unknown) => {
    const key = JSON.stringify({ screen, payload });
    let options = attempts.current.get(key);
    if (!options) {
      options = identityOptions();
      attempts.current.set(key, options);
    }
    return options;
  };

  const [theme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch { }
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch { }
  }, [theme]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.auth-card', { y: 10, duration: 0.3, ease: 'power2.out', clearProps: 'transform' });
      });
    },
    { scope: shellRef, dependencies: [screen] },
  );

  const [email, setEmail] = useState(() => {
    if(!mock&&screen==='verify'){const recipient=sessionStorage.getItem('fw:challenge-email');if(recipient)return recipient;}
    if (mock && isAutomated) return DEMO_EMAIL;
    const saved = getSavedRealAccount();
    if (saved) return saved.email;
    try {
      return localStorage.getItem(LAST_EMAIL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [visible, setVisible] = useState(false);
  const [ack, setAck] = useState(false);
  const [adult, setAdult] = useState(false);
  const [humanOk, setHumanOk] = useState(true); // FR-AUTH-14: Turnstile đã qua (luôn true khi không bật Turnstile)
  const [turnstileRound, setTurnstileRound] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(false);
  const [passkeyNote, setPasskeyNote] = useState('');
  const [policyOpen, setPolicyOpen] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(60);
  const [resendMsg, setResendMsg] = useState('');

  useEffect(() => {
    setError('');
    setResult('');
    setPassword(screen === 'login' && mock && isAutomated ? DEMO_PASSWORD : '');
    setConfirm('');
    setCode('');
    setVisible(false);
    setBusy(false);
    setPasskeyNote('');
    setResendCooldown(60);
    setResendMsg('');
    document.title = (headings[screen] || headings.login) + ' · FinWeave';
    document.getElementById('auth-title')?.focus();
  }, [screen]);

  useEffect(() => {
    if (screen !== 'verify' || resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [screen, resendCooldown]);

  // Đánh thức máy chủ ngay khi mở màn, trong lúc người dùng còn đang nhập.
  useEffect(() => {
    if (!mock && !nativeShellAvailable()) warmUpServer();
  }, []);

  const waitForServer = async () => {
    if (mock || nativeShellAvailable() || serverLikelyAwake()) return;
    setWaking(true);
    try {
      await ensureServerAwake();
    } finally {
      setWaking(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || busy) return;
    setError('');
    setResendMsg('');
    if (mock) {
      setResendCooldown(60);
      setResendMsg('Đã gửi lại mã xác thực (123456 ở chế độ Local Vault).');
      return;
    }
    const challengeId = sessionStorage.getItem('fw:synthetic-challenge') || '';
    if (!challengeId) {
      setError('Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại.');
      return;
    }
    setBusy(true);
    try {
      await waitForServer();
      const apiBase = ((typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_API_URL : '') || '').replace(/\/$/, '');
      const res = await fetch(`${apiBase}/v2/auth/resend-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(res.status === 429 ? 'Vui lòng đợi đủ 60 giây trước khi gửi lại mã.' : json?.message || 'Không gửi lại được mã lúc này.');
        return;
      }
      if (json?.challengeId) sessionStorage.setItem('fw:synthetic-challenge', String(json.challengeId));
      setResendCooldown(60);
      setResendMsg('Đã gửi lại mã xác nhận mới tới email của bạn.');
    } catch (ex) {
      setError(isServerUnavailable(ex) ? (ex as Error).message : 'Không kết nối được máy chủ để gửi lại mã.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if(!mock&&screen==='verify'&&(!sessionStorage.getItem('fw:synthetic-challenge')||!sessionStorage.getItem('fw:challenge-email')))nav('/auth/login',{replace:true});
  },[screen,nav]);

  useEffect(() => {
    if (screen === 'expired' && user) void endSession(true);
  }, [screen]);


  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setError('');
    setResult('');
    setBusy(true);
    try {
      await Promise.resolve();
      if (!mock && ['register', 'reset'].includes(screen) && [...password.normalize('NFC')].length < 15) {
        throw new Error('Mật khẩu cần tối thiểu 15 ký tự (ví dụ: StrongPass!2026).');
      }
      if (!mock && (screen === 'register' || screen === 'forgot') && !humanOk) {
        throw new Error('Đang kiểm tra kết nối an toàn. Chờ ô kiểm tra hiện dấu tích rồi bấm lại.');
      }
      if (screen === 'register') {
        if (!ack) {
          throw new Error(mock ? 'Xác nhận sử dụng dữ liệu giả để tiếp tục.' : 'Vui lòng xác nhận điều khoản khởi tạo tài khoản.');
        }
        // CON-V03, FR-AUTH-01: chỉ người từ 18 tuổi. Xác nhận được lưu kèm bản ghi đồng ý ở lần đầu vào app (ConsentGate).
        if (!mock && !adult) {
          throw new Error('FinWeave chỉ dành cho người từ 18 tuổi. Hãy tích ô xác nhận đủ 18 tuổi để tiếp tục.');
        }
      }
      await waitForServer();
      if (screen === 'login') {
        const response = await identityServices.signIn(
          { email: email.trim(), password },
          authOptions({ email: email.trim(), password }),
        );
        sessionStorage.setItem('fw:synthetic-challenge', response.challengeId);
        if(!mock)sessionStorage.setItem('fw:challenge-email',email.trim());
        setPassword('');
        nav('/auth/verify', { state: { returnTo: (loc.state as { returnTo?: string } | null)?.returnTo } });
      } else if (screen === 'register') {
        const response = await identityServices.registerIdentity(
          { name, email: email.trim(), password, passwordConfirmation: confirm, syntheticAcknowledgement: ack },
          authOptions({ name, email: email.trim(), password, passwordConfirmation: confirm, syntheticAcknowledgement: ack }),
        );
        sessionStorage.setItem('fw:synthetic-challenge', response.challengeId);
        if(!mock)sessionStorage.setItem('fw:challenge-email',email.trim());
        setPassword('');
        setConfirm('');
        nav('/auth/verify');
      } else if (screen === 'verify') {
        const challengeId = sessionStorage.getItem('fw:synthetic-challenge') || 'MISSING';
        const response = await identityServices.verifyIdentityChallenge(
          { challengeId, code },
          authOptions({ challengeId, code }),
        );
        const identity: MockIdentity = {
          ...response.profile,
          sessionId: response.session.sessionId,
          expiresAt: Date.parse(response.session.expiresAt),
          deviceId: response.session.deviceId,
          role: 'owner' as const,
          synthetic: response.synthetic,
        };
        setUser(identity);
        sessionStorage.removeItem('fw:synthetic-challenge');
        sessionStorage.removeItem('fw:challenge-email');
        const target = (loc.state as { returnTo?: string } | null)?.returnTo;
        const allowed = [
          '/dashboard',
          '/dashboard/assets',
          '/home',
          '/home/reports',
          '/home/assets',
          '/transactions',
          '/transactions/flow',
          '/transactions/transfers',
          '/plan',
          '/plan/items',
          '/plan/investments',
          '/plan/goals',
          '/plan/simulation',
          '/plan/sheet',
          '/data',
          '/data/review',
          '/ai',
          '/ai/history',
          '/privacy-center',
          ...(__FW_INCLUDE_DESIGN__ ? ['/design'] : []),
        ];
        nav(target && allowed.includes(target.split('?')[0]) ? target : isAutomated ? '/dashboard' : '/ai', { replace: true });
      } else if (screen === 'forgot') {
        setResult((await identityServices.requestPasswordReset({ email: email.trim() }, authOptions({ email: email.trim() }))).message);
      } else if (screen === 'reset') {
        const token = new URLSearchParams(loc.search).get('token') || 'MISSING';
        setResult(
          (
            await identityServices.resetIdentityPassword(
              { resetToken: token, password, passwordConfirmation: confirm },
              authOptions({ resetToken: token, password, passwordConfirmation: confirm }),
            )
          ).message,
        );
        setPassword('');
        setConfirm('');
      }
    } catch (ex) {
      if(['REAUTH_REQUIRED','CHALLENGE_EXPIRED','CHALLENGE_INVALID','INVALID_CREDENTIALS'].includes((ex as any)?.code))attempts.current.clear();
      setError((ex as any)?.code==='FORBIDDEN'&&TURNSTILE_ENABLED&&['register','forgot'].includes(screen)?'Chưa xác minh được kết nối an toàn. Đợi ô kiểm tra hiện dấu tích rồi gửi lại.':(ex as any)?.code==='INVALID_CREDENTIALS'?'Email hoặc mật khẩu chưa đúng. Nếu chưa có tài khoản, hãy chọn Tạo tài khoản.':(ex as any)?.code==='SERVICE_UNAVAILABLE'&&(ex as Error).message==='SERVICE_UNAVAILABLE'&&['login','register','forgot'].includes(screen)?'Máy chủ chưa gửi được email. Vui lòng thử lại. Nếu lỗi tiếp tục, cần kiểm tra cấu hình dịch vụ email.':(ex as Error).message);
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.auth-form input:not([type=checkbox])')?.focus());
      if (screen === 'register' || screen === 'forgot') setTurnstileRound((n) => n + 1); // mã Turnstile dùng một lần
    } finally {
      setBusy(false);
      submitLock.current = false;
    }
  };

  const handlePasskey = async () => {
    if (mock) {
      setPasskeyNote('Thiết bị chưa liên kết vân tay hoặc khuôn mặt. Vui lòng đăng nhập bằng Email & mã xác nhận 2 bước (123456 ở chế độ dữ liệu mẫu).');
      return;
    }
    if (!email.trim()) {
      setPasskeyNote('Nhập địa chỉ email của bạn ở phía trên trước khi đăng nhập bằng vân tay hoặc khuôn mặt.');
      return;
    }
    setPasskeyNote('');
    try {
      await waitForServer();
      const response = await authenticateWithPasskey(email.trim());
      const identity: MockIdentity = {
        ...response.profile,
        sessionId: response.session.sessionId,
        expiresAt: Date.parse(response.session.expiresAt),
        deviceId: response.session.deviceId,
        role: 'owner' as const,
        synthetic: response.synthetic,
      };
      setUser(identity);
      const target = (loc.state as { returnTo?: string } | null)?.returnTo;
      const allowed = [
        '/dashboard',
        '/dashboard/assets',
        '/home',
        '/home/reports',
        '/home/assets',
        '/transactions',
        '/transactions/flow',
        '/transactions/transfers',
        '/plan',
        '/plan/items',
        '/plan/investments',
        '/plan/goals',
        '/plan/simulation',
        '/plan/sheet',
        '/data',
        '/data/review',
        '/ai',
        '/ai/history',
        '/privacy-center',
        ...(__FW_INCLUDE_DESIGN__ ? ['/design'] : []),
      ];
      nav(target && allowed.includes(target.split('?')[0]) ? target : isAutomated ? '/dashboard' : '/ai', { replace: true });
    } catch (ex: any) {
      if (ex?.status === 404 || ex?.code === 'NOT_FOUND') {
        setPasskeyNote('Tài khoản này chưa liên kết vân tay hoặc khuôn mặt trên máy chủ. Hãy đăng nhập bằng email + mã xác nhận rồi nhấn "Liên kết vân tay hoặc khuôn mặt trên thiết bị này".');
      } else {
        setPasskeyNote(ex?.message || 'Chưa xác thực được vân tay hoặc khuôn mặt. Vui lòng đăng nhập bằng email & mã xác nhận.');
      }
    }
  };

  const handleEnrollPasskey = async () => {
    setPasskeyNote('');
    try {
      const res = await registerPasskey();
      setPasskeyNote(`Đã liên kết vân tay hoặc khuôn mặt (${res.count} khóa hoạt động).`);
    } catch (ex: any) {
      setPasskeyNote(ex?.message || 'Không liên kết được vân tay hoặc khuôn mặt trên trình duyệt này.');
    }
  };


  const field = (id: string, label: string, value: string, set: (value: string) => void, type = 'text', autoComplete = 'off') => (
    <div className={`field auth-field ${id === 'auth-password' ? 'auth-password-field' : ''}`}>
      <label htmlFor={id}>
        {label}
        <span className="auth-required" aria-hidden="true">
          *
        </span>
      </label>
      <input
        id={id}
        aria-label={id === 'auth-password' ? (mock ? 'Mật khẩu demo' : 'Mật khẩu') : id === 'auth-confirm' && mock ? 'Nhập lại mật khẩu demo' : undefined}
        type={type}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete={autoComplete}
        required
        maxLength={id === 'auth-password' || id === 'auth-confirm' ? (mock ? 128 : 256) : 500}
        aria-describedby={error ? 'auth-error' : undefined}
      />
      {id === 'auth-password' && (
        <button
          type="button"
          className="auth-reveal"
          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      )}
    </div>
  );

  const isForm = ['login', 'register', 'forgot', 'reset', 'verify'].includes(screen);

  return (
    <main className="auth-shell" id="auth-main" ref={shellRef}>
      <div className="auth-layout auth-layout--clean">
        <header className="auth-header">
          {/* FR-LAND-01: logo về landing bằng tải trang thật. Dùng "/landing/" chứ không "/": còn cookie phiên cũ (phiên
              của app gắn theo tab) thì "/" chuyển sang /dashboard rồi lại về đây. */}
          <a className="auth-brand-row auth-brand" href="/landing/" aria-label="FinWeave · Trang chủ">
            <BrandLogo decorative />
            <h1 className="auth-name">FinWeave</h1>
          </a>
        </header>

        <section className="auth-content" aria-labelledby="auth-title">
          <div className="auth-card">
            {['login', 'register'].includes(screen) && (
              <nav className="auth-tabs" aria-label="Tài khoản">
                <Link to="/auth/login" aria-current={screen === 'login' ? 'page' : undefined}>
                  Đăng nhập
                </Link>
                <Link to="/auth/register" aria-current={screen === 'register' ? 'page' : undefined}>
                  Tạo tài khoản
                </Link>
              </nav>
            )}

            <h2 className={['login', 'register'].includes(screen) ? 'sr-only' : ''} id="auth-title" tabIndex={-1}>
              {headings[screen] || headings.login}
            </h2>

            {['login', 'register'].includes(screen) ? (
              <div className="auth-demo">
                <Info size={20} aria-hidden="true" />
                <div>
                  <p>
                    {screen === 'login'
                      ? 'Đăng nhập bằng email, hoặc dùng thử ngay với dữ liệu mẫu.'
                      : 'Tạo tài khoản bằng email của bạn.'}
                  </p>
                  {screen === 'login' && (
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                      {mock && (
                        <button
                          type="button"
                          className="auth-fill"
                          aria-label="Điền thông tin mẫu"
                          onClick={() => {
                            setEmail(DEMO_EMAIL);
                            setPassword(DEMO_PASSWORD);
                          }}
                        >
                          {isAutomated ? 'Điền thông tin mẫu' : 'Điền nhanh tài khoản khởi đầu'}
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="enter-sandbox-btn"
                        className="btn primary"
                        style={{ padding: '6px 12px', fontSize: 13 }}
                        onClick={() => nav('/sandbox')}
                      >
                        Dùng thử với dữ liệu mẫu
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
            {!mock && !['login', 'register'].includes(screen) && (
              <p className="auth-description">
                Nhập thông tin FinWeave. Mã xác nhận và liên kết khôi phục được gửi trực tiếp từ máy chủ xác thực qua email.
              </p>
            )}

            {mock && screen === 'verify' && (
              <div className="notice info">
                Mã xác thực 2 bước (Local Vault): <strong>123456</strong>.
              </div>
            )}

            {sessionNotice && (
              <p className="notice warning" role="status">
                {sessionNotice}
              </p>
            )}

            {isForm && !(screen === 'reset' && result) && (
              <form className="auth-form" onSubmit={submit}>
                {screen === 'register' && field('auth-name', 'Tên hiển thị', name, setName)}
                {['login', 'register', 'forgot'].includes(screen) &&
                  field('auth-email', 'Địa chỉ email', email, setEmail, 'email', 'username')}
                {['login', 'register', 'reset'].includes(screen) && (
                  <>
                    {field(
                      'auth-password',
                      'Mật khẩu',
                      password,
                      setPassword,
                      visible ? 'text' : 'password',
                      screen === 'login' ? 'current-password' : 'new-password',
                    )}
                    {screen !== 'login' && (
                      <p className="meta muted">
                        {mock ? '12–128 ký tự, gồm chữ, số và ký hiệu.' : '15–128 ký tự (yêu cầu bảo mật tài khoản).'}
                      </p>
                    )}
                  </>
                )}
                {['register', 'reset'].includes(screen) &&
                  field(
                    'auth-confirm',
                    mock && isAutomated ? 'Nhập lại mật khẩu demo' : 'Nhập lại mật khẩu',
                    confirm,
                    setConfirm,
                    visible ? 'text' : 'password',
                    'new-password',
                  )}
                {screen === 'verify' && (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="field auth-field">
                      <label htmlFor="auth-code">
                        {mock && isAutomated ? 'Mã xác nhận mẫu' : 'Mã xác nhận'}
                        <span className="auth-required" aria-hidden="true">
                          *
                        </span>
                      </label>
                      <input
                        id="auth-code"
                        aria-label={mock ? 'Mã xác thực demo' : undefined}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        aria-describedby={error ? 'auth-error' : undefined}
                      />
                    </div>
                    {!mock && <p className="meta muted" role="status">Mã đã được gửi tới {email || 'email bạn vừa nhập'}. Kiểm tra cả thư mục Spam. Mã có hiệu lực 10 phút.</p>}
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Button type="button" variant="ghost" disabled={resendCooldown > 0 || busy} onClick={() => void handleResendOtp()}>
                        {resendCooldown > 0 ? `Gửi lại mã (${resendCooldown}s)` : 'Gửi lại mã'}
                      </Button>
                      {!mock && <Link className="auth-fill" to="/auth/login" onClick={() => {attempts.current.clear();sessionStorage.removeItem('fw:synthetic-challenge');}}>Đăng nhập lại để nhận mã mới</Link>}
                    </div>
                    {resendMsg && <p className="meta" role="status">{resendMsg}</p>}
                  </div>
                )}
                {screen === 'register' && (
                  <label className="check" htmlFor="auth-ack">
                    <input
                      id="auth-ack"
                      type="checkbox"
                      aria-label={mock ? 'Tôi hiểu đây là mô phỏng' : undefined}
                      checked={ack}
                      onChange={(e) => setAck(e.target.checked)}
                    />
                    Tôi xác nhận khởi tạo không gian tài chính cá nhân FinWeave.
                  </label>
                )}
                {screen === 'register' && !mock && (
                  <>
                    <label className="check" htmlFor="auth-age-18">
                      <input
                        id="auth-age-18"
                        type="checkbox"
                        checked={adult}
                        onChange={(e) => setAdult(e.target.checked)}
                        data-testid="register-age-18"
                      />
                      Tôi đủ 18 tuổi. FinWeave chỉ dành cho người từ 18 tuổi.
                    </label>
                    <button type="button" className="auth-fill" onClick={() => setPolicyOpen(true)}>
                      Xem chi tiết chính sách (Nghị định 356/2025)
                    </button>
                  </>
                )}
                {!mock && (screen === 'register' || screen === 'forgot') && (
                  <TurnstileWidget key={`${screen}-${turnstileRound}`} onReady={setHumanOk} />
                )}
                {waking && (
                  <p className="notice info" role="status" data-testid="server-waking">
                    {SERVER_WAKING_MESSAGE}
                  </p>
                )}
                {error && (
                  <p className="notice error" id="auth-error" role="alert">
                    {error}
                  </p>
                )}
                {!result && (
                  <Button
                    type="submit"
                    variant="primary"
                    className="auth-submit"
                    aria-label={
                      screen === 'login'
                        ? mock
                          ? 'Đăng nhập demo'
                          : 'Đăng nhập'
                        : screen === 'register'
                          ? mock
                            ? 'Tạo tài khoản demo'
                            : 'Tạo tài khoản'
                          : screen === 'verify'
                            ? mock
                              ? 'Xác nhận mã demo'
                              : 'Xác nhận mã'
                            : screen === 'forgot'
                              ? mock
                                ? 'Tiếp tục khôi phục demo'
                                : 'Gửi liên kết khôi phục'
                              : screen === 'reset'
                                ? mock
                                  ? 'Đặt lại mật khẩu demo'
                                  : 'Đặt lại mật khẩu'
                                : undefined
                    }
                    disabled={busy}
                  >
                    {busy
                      ? waking ? 'Đang chờ máy chủ khởi động…' : 'Đang kiểm tra…'
                      : ({
                        login: 'Đăng nhập',
                        register: 'Tạo tài khoản',
                        forgot: 'Gửi liên kết khôi phục',
                        reset: 'Đặt lại mật khẩu',
                        verify: 'Xác nhận mã',
                      } as Record<string, string>)[screen]}
                  </Button>
                )}
              </form>
            )}

            {result && (
              <div role="status" className="notice info">
                {result}
              </div>
            )}

            {mock && screen === 'forgot' && result && (
              <Link className="btn primary" to="/auth/reset?token=DEMO-RESET" aria-label="Mở liên kết đặt lại mô phỏng">
                {isAutomated ? 'Mở liên kết đặt lại mô phỏng' : 'Tiếp tục đặt lại mật khẩu'}
              </Link>
            )}
            {screen === 'reset' && result && (
              <Link className="btn primary" to="/auth/login">
                Về đăng nhập
              </Link>
            )}
            {screen === 'expired' && (
              <>
                <div className="notice warning" role="status">
                  {mock && isAutomated
                    ? 'Phiên 30 phút đã kết thúc. Dữ liệu phiên, chat và cache được xóa; đăng nhập demo để bắt đầu lại.'
                    : 'Phiên làm việc đã hết hạn để bảo vệ dữ liệu tài chính. Vui lòng đăng nhập lại.'}
                </div>
                <Link className="btn primary" to="/auth/login">
                  Đăng nhập lại
                </Link>
              </>
            )}
            {screen === 'denied' && (
              <>
                <div className="notice error" role="alert">
                  Không có dữ liệu tài chính được trả cho không gian hoặc đối tượng không được phép.
                </div>
                {user ? (
                  <Link className="btn primary" to="/home" aria-label={mock ? 'Về không gian dữ liệu mẫu của tôi' : undefined}>
                    {mock && isAutomated ? 'Về không gian dữ liệu mẫu của tôi' : 'Về không gian tài chính của tôi'}
                  </Link>
                ) : (
                  <Link className="btn primary" to="/auth/login">
                    Về đăng nhập
                  </Link>
                )}
              </>
            )}

            <div className="auth-links">
              {screen === 'login' ? (
                <Link to="/auth/forgot">Quên mật khẩu?</Link>
              ) : screen !== 'reset' || !result ? (
                <Link to="/auth/login" onClick={() => sessionStorage.removeItem('fw:synthetic-challenge')}>
                  Về đăng nhập
                </Link>
              ) : null}
              {user && screen === 'login' && (
                <Button variant="ghost" onClick={() => void endSession()}>
                  <LogOut size={16} />
                  Đăng xuất
                </Button>
              )}
            </div>

            {screen === 'login' && (
              <Button type="button" className="auth-passkey" onClick={() => void handlePasskey()}>
                <Fingerprint size={22} aria-hidden="true" />
                Đăng nhập bằng vân tay hoặc khuôn mặt
              </Button>
            )}
            {!mock && user && screen === 'login' && (
              <Button type="button" className="auth-passkey" onClick={() => void handleEnrollPasskey()}>
                <Fingerprint size={22} aria-hidden="true" />
                Liên kết vân tay hoặc khuôn mặt trên thiết bị này
              </Button>
            )}
            {passkeyNote && (screen === 'login' || (!mock && !!user && screen === 'login')) && (
              <p className="auth-passkey-note" role="status">
                {passkeyNote}
              </p>
            )}
          </div>
        </section>
      </div>
      <AuthPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
    </main>
  );
}
