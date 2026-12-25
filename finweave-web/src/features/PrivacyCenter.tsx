import { useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import {
  CheckCircle2,
  Database,
  Download,
  History,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { MoneyValue, PrivateText, useApp } from '../app/context';
import { Badge, Button } from '../components/ui';
import { DataProcessorsTable } from '../components/DataProcessorsTable';
import { PrivacySections } from '../components/PrivacySections';
import { PrivacyExportDeletePanel } from '../components/PrivacyExportDeletePanel';
import { PrivacyLineageSupportPanel } from '../components/PrivacyLineageSupportPanel';
import { HygieneCleanupModal, cleanupChanges, cleanupLeft, merchantPattern } from '../components/HygieneCleanupModal';
import { eventSourceLabel } from '../domain/event-view';
import { loadLocalAgentWallet, saveLocalAgentWallet } from '../domain/agent-wallet';
import { AGENT_PAYMENTS_ENABLED } from '../domain/product-scope';
import {
  addLearnedMerchantAlias,
  appendLocalAuditEntry,
  buildGovernanceExportJson,
  buildTransactionsCsv,
  computeDataLineage,
  executeLocalRightToBeForgotten,
  loadGovernanceState,
  markLocalAuditUndone,
  revokeAiPermissionNow,
  saveConsentPurposes,
  setAiPermissionTier,
  toggleSourceConnection,
  type AiPermissionTier,
  type ConsentPurpose,
  type LocalAuditEntry,
} from '../domain/data-governance';
import { DEFAULT_MERCHANT_ALIASES, detectOutlierAndQualityIssues, type HygieneIssue } from '../domain/data-hygiene';
import { dataMode } from '../services/api';
import {
  fetchBackendPrivacyExport,
  fetchBackendPrivacyOverview,
  syncBackendAgentWallet,
  syncBackendAiPermission,
  syncBackendConsents,
  syncBackendHygieneApply,
  syncBackendHygieneUndo,
  syncBackendMerchantLearn,
  syncBackendRightToBeForgotten,
  type BackendGovernanceOverview,
} from '../services/privacy-api';
import './privacy-center.css';

const FORGET_PHRASE = 'XOA DU LIEU';

function triggerDownload(filename: string, mimeType: string, content: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function scanStoreWithRules(
  store: NonNullable<ReturnType<typeof useApp>['store']>,
  learnedAliases: BackendGovernanceOverview['dataQuality']['merchantAliases'],
) {
  const events = store.events.map((e) => ({
    id: e.id,
    date: e.date,
    kind: e.kind,
    amountVnd: Number(e.amount || 0),
    category: e.category,
    description: e.description,
    accountId: e.account,
    posting: e.posting,
    reversalOf: e.reversal ? e.origin : undefined,
    reference: e.reference,
  }));
  const incomeByMonth = new Map<string, number>();
  for (const e of store.events) {
    if (e.posting === 'posted' && e.kind === 'income' && !e.reversal && e.date?.length >= 7) {
      const m = e.date.slice(0, 7);
      incomeByMonth.set(m, (incomeByMonth.get(m) ?? 0) + Number(e.amount || 0));
    }
  }
  const monthlyIncomeVnd = incomeByMonth.size > 0 ? Math.max(...incomeByMonth.values()) : 0;
  return detectOutlierAndQualityIssues(events, {
    clockIso: store.clock,
    monthlyIncomeVnd,
    learnedRules: [...learnedAliases, ...DEFAULT_MERCHANT_ALIASES],
  });
}

export function PrivacyCenter() {
  const { store, masked, setMasked, perform, setToast } = useApp();
  const qc = useContext(QueryClientContext);
  const isBackend = dataMode === 'backend';

  const [gov, setGov] = useState(() => loadGovernanceState());
  const [wallet, setWallet] = useState(() => loadLocalAgentWallet());
  const [remoteOv, setRemoteOv] = useState<BackendGovernanceOverview | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);
  const [forgetPhrase, setForgetPhrase] = useState('');
  const [rawAlias, setRawAlias] = useState('');
  const [canonAlias, setCanonAlias] = useState('');
  const [aliasCategory, setAliasCategory] = useState('Đi lại');
  const [exportNotice, setExportNotice] = useState('');
  const [cleanup, setCleanup] = useState<HygieneIssue[] | null>(null);

  const refreshBackendOverview = async () => {
    if (!isBackend) return;
    try {
      const ov = await fetchBackendPrivacyOverview();
      setRemoteOv(ov);
      setWallet(ov.userControl.agentWallet);
    } catch {
      // Keep local fallback state if overview transiently unavailable
    }
  };

  useEffect(() => {
    void refreshBackendOverview();
  }, [isBackend, store?.version]);

  const activeAliases = isBackend && remoteOv ? remoteOv.dataQuality.merchantAliases : gov.learnedAliases;
  const activeConsents = isBackend && remoteOv ? remoteOv.securityAndPrivacy.consents : gov.consents;
  const activeTier = isBackend && remoteOv ? remoteOv.userControl.aiPermissionTier : gov.aiPermissionTier;
  const totalPiiRedacted =
    isBackend && remoteOv
      ? remoteOv.securityAndPrivacy.totalPiiRedacted
      : gov.auditTrail.reduce((s, a) => s + (a.actionType === 'consent_update' ? 0 : 0), gov.redactedPiiCount);

  const hygiene = useMemo(
    () => (isBackend && remoteOv ? remoteOv.dataQuality.hygiene : store ? scanStoreWithRules(store, activeAliases) : null),
    [isBackend, remoteOv, store, activeAliases],
  );
  const lineage = useMemo(
    () => (isBackend && remoteOv ? remoteOv.lineageAndAudit : store ? computeDataLineage(store) : null),
    [isBackend, remoteOv, store],
  );
  const auditList: Array<LocalAuditEntry & { canUndo?: boolean }> = useMemo(() => {
    if (isBackend && remoteOv) {
      return remoteOv.lineageAndAudit.auditTrail.map((a) => ({
        id: a.id,
        actionType: (a.actionType as LocalAuditEntry['actionType']) || 'hygiene_cleanup',
        summary: a.summary,
        createdAt: a.createdAt,
        undoneAt: a.undoneAt ?? null,
        canUndo: a.actionType === 'hygiene_apply' && !a.undoneAt,
      }));
    }
    return gov.auditTrail.map((a) => ({
      ...a,
      canUndo: Boolean(a.undoEvents && a.undoEvents.length > 0 && !a.undoneAt),
    }));
  }, [isBackend, remoteOv, gov.auditTrail]);

  if (!store || !hygiene || !lineage) return null;

  const handleConsentsChange = async (nextList: ConsentPurpose[]) => {
    if (isBackend) {
      await refreshBackendOverview();
      setToast('Đã lưu lựa chọn đồng ý của bạn.');
      return;
    }
    setGov(saveConsentPurposes(nextList));
    setToast('Đã lưu lựa chọn đồng ý của bạn.');
  };

  const toggleConsent = async (purpose: ConsentPurpose) => {
    if (masked || busy) return;
    const nextList = activeConsents.includes(purpose)
      ? activeConsents.filter((c) => c !== purpose)
      : [...activeConsents, purpose];
    if (isBackend) {
      setBusy(true);
      try {
        await syncBackendConsents(nextList);
        await handleConsentsChange(nextList);
      } catch (err: any) {
        setToast(err?.message || 'Chưa lưu được lựa chọn đồng ý.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    await handleConsentsChange(nextList);
  };

  const handlePermissionTier = async (tier: AiPermissionTier) => {
    if (masked || busy) return;
    if (isBackend) {
      setBusy(true);
      try {
        await syncBackendAiPermission({ tier, expiresInDays: 30 });
        await refreshBackendOverview();
        setToast(`Đã chuyển quyền AI sang ${AI_TIER_LABELS[tier] ?? tier}, có hiệu lực 30 ngày.`);
      } catch (err: any) {
        setToast(err?.message || 'Không thể cập nhật phân quyền AI.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    const res = setAiPermissionTier(tier, 30);
    setGov(res.state);
    setWallet(res.wallet);
    setToast(`Đã chuyển mức quyền AI sang ${AI_TIER_LABELS[tier] ?? tier}${tier === 'read_only' ? ' (Ví AI đã tạm dừng)' : ''}.`);
  };

  const handleRevokeAi = async () => {
    if (masked || busy) return;
    if (isBackend) {
      setBusy(true);
      try {
        await syncBackendAiPermission({ revoke: true });
        await refreshBackendOverview();
        setToast('Đã thu hồi quyền AI: Trợ lý chỉ còn được đọc.');
      } catch (err: any) {
        setToast(err?.message || 'Không thể thu hồi quyền AI.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    const res = revokeAiPermissionNow();
    setGov(res.state);
    setWallet(res.wallet);
    setToast('Đã thu hồi quyền AI: Trợ lý chỉ còn được đọc.');
  };

  const handleToggleWalletPause = async () => {
    if (masked || busy) return;
    const nextPaused = !wallet.paused;
    if (isBackend) {
      setBusy(true);
      try {
        const updated = await syncBackendAgentWallet({ paused: nextPaused });
        setWallet(updated);
        await refreshBackendOverview();
        setToast(nextPaused ? 'Đã tạm dừng Ví Ủy Quyền AI.' : 'Đã mở lại Ví Ủy Quyền AI.');
      } catch (err: any) {
        setToast(err?.message || 'Không thể đổi trạng thái Ví AI.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    const nextWallet = { ...wallet, paused: nextPaused };
    saveLocalAgentWallet(nextWallet);
    setWallet(nextWallet);
    setGov(
      appendLocalAuditEntry({
        actionType: 'agent_wallet',
        summary: nextPaused ? 'Tạm dừng Ví Ủy Quyền AI' : 'Mở lại hoạt động Ví Ủy Quyền AI',
      }),
    );
    setToast(nextPaused ? 'Đã tạm dừng Ví Ủy Quyền AI.' : 'Đã mở lại Ví Ủy Quyền AI.');
  };

  const openCleanup = () => {
    if (masked || busy) return;
    const changes = cleanupChanges(hygiene.issues);
    if (changes.length) setCleanup(changes);
    else setToast(hygiene.issueCount ? 'Các mục còn lại cần bạn tự xem trong Kiểm tra dữ liệu.' : 'Sổ đã gọn, không còn gì cần dọn.');
  };

  const handleCleanLedger = async (selected: HygieneIssue[]) => {
    if (masked || busy) return;
    const targets = selected.filter((iss) => iss.type === 'uncategorized');
    const dirtyTargets = selected.filter((iss) => iss.type === 'dirty_merchant');
    setBusy(true);
    try {
      if (isBackend) {
        const actions = [
          ...targets.map((iss) => ({
            type: 'update_category' as const,
            eventId: iss.eventId,
            category: iss.suggestedCategory!,
          })),
          ...dirtyTargets
            .filter((dt) => dt.suggestedCanonicalMerchant)
            .map((dt) => ({
              type: 'learn_merchant' as const,
              rawPattern: merchantPattern(dt),
              canonicalName: dt.suggestedCanonicalMerchant!,
              category: dt.suggestedCategory || 'Đi lại',
            })),
        ];
        const res = await syncBackendHygieneApply(actions);
        await qc?.invalidateQueries({ queryKey: ['fw'] });
        await refreshBackendOverview();
        setCleanup(null);
        setToast(`Đã dọn ${res.appliedCount} mục. Hoàn tác được ở mục Nhật ký AI.`);
        return;
      }

      let curVersion = store.version;
      const undoEvents: Array<{ eventId: string; previousCategory: string }> = [];
      for (const iss of targets) {
        if (!iss.suggestedCategory) continue;
        await perform({
          kind: 'category',
          data: {
            id: iss.eventId,
            category: iss.suggestedCategory,
            reason: 'Dọn sổ theo gợi ý đã xác nhận',
          },
          version: curVersion,
          key: crypto.randomUUID(),
        });
        curVersion += 1;
        undoEvents.push({ eventId: iss.eventId, previousCategory: iss.currentCategory || 'Chưa phân loại' });
      }
      let nextGov = gov;
      for (const dt of dirtyTargets) {
        if (dt.suggestedCanonicalMerchant) {
          nextGov = addLearnedMerchantAlias(
            merchantPattern(dt),
            dt.suggestedCanonicalMerchant,
            dt.suggestedCategory || 'Đi lại',
          );
        }
      }
      nextGov = appendLocalAuditEntry({
        actionType: 'hygiene_cleanup',
        summary: `Dọn sổ: phân loại ${undoEvents.length} giao dịch, nhớ ${dirtyTargets.length} tên cửa hàng`,
        undoEvents,
      });
      setGov(nextGov);
      setCleanup(null);
      setToast(`Đã phân loại ${undoEvents.length} giao dịch và nhớ ${dirtyTargets.length} tên cửa hàng.`);
    } catch (err: any) {
      setToast(err?.message || 'Chưa dọn được sổ, chưa có gì thay đổi. Hãy thử lại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUndoAudit = async (entry: LocalAuditEntry & { canUndo?: boolean }) => {
    if (masked || busy || entry.undoneAt) return;
    setBusy(true);
    try {
      if (isBackend) {
        await syncBackendHygieneUndo(entry.id);
        await qc?.invalidateQueries({ queryKey: ['fw'] });
        await refreshBackendOverview();
        setToast('Đã hoàn tác thao tác AI trên máy chủ.');
        return;
      }
      let curVersion = store.version;
      for (const rev of entry.undoEvents ?? []) {
        await perform({
          kind: 'category',
          data: {
            id: rev.eventId,
            category: rev.previousCategory,
            reason: 'Hoàn tác lần dọn sổ',
          },
          version: curVersion,
          key: crypto.randomUUID(),
        });
        curVersion += 1;
      }
      setGov(markLocalAuditUndone(entry.id));
      setToast('Đã hoàn tác thao tác AI khỏi lịch sử sổ cái.');
    } catch (err: any) {
      setToast(err?.message || 'Không thể hoàn tác thao tác AI.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    if (masked || busy || !rawAlias.trim() || !canonAlias.trim()) return;
    if (isBackend) {
      setBusy(true);
      try {
        await syncBackendMerchantLearn({
          rawPattern: rawAlias.trim(),
          canonicalName: canonAlias.trim(),
          defaultCategory: aliasCategory,
        });
        await refreshBackendOverview();
        setRawAlias('');
        setCanonAlias('');
        setToast('Đã nhớ tên cửa hàng này.');
      } catch (err: any) {
        setToast(err?.message || 'Chưa lưu được tên cửa hàng.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    setGov(addLearnedMerchantAlias(rawAlias, canonAlias, aliasCategory));
    setRawAlias('');
    setCanonAlias('');
    setToast('Đã nhớ tên cửa hàng này.');
  };

  // G13: xuất dữ liệu cần xác thực lại; dẫn người dùng tới mục Xuất dữ liệu có ô xác thực lại.
  const reauthHint = (err: any) => {
    const text = String(err?.code ?? err?.message ?? '');
    if (!/REAUTH_REQUIRED|ACTION_NOT_ALLOWED/.test(text)) return '';
    document.getElementById('export-data')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return 'Cần xác thực lại trước khi xuất dữ liệu: nhập mật khẩu và mã xác nhận ở mục Xuất dữ liệu.';
  };

  const handleExportJson = async () => {
    if (masked || busy) return;
    if (isBackend) {
      setBusy(true);
      try {
        const bundle = await fetchBackendPrivacyExport();
        triggerDownload('finweave-export-backend.json', 'application/json', JSON.stringify(bundle.jsonBundle, null, 2));
        setExportNotice(`Đã xuất JSON toàn bộ dữ liệu từ máy chủ (${(bundle.jsonBundle.events as any[])?.length ?? 0} giao dịch).`);
      } catch (err: any) {
        setToast(reauthHint(err) || err?.message || 'Không thể xuất JSON từ máy chủ.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    const json = buildGovernanceExportJson(store, gov);
    triggerDownload(`finweave-export-${store.scenario.toLowerCase()}.json`, 'application/json', json);
    setExportNotice(`Đã xuất JSON toàn bộ dữ liệu (${store.events.length} giao dịch, ${store.goals.length} mục tiêu).`);
  };

  const handleExportCsv = async () => {
    if (masked || busy) return;
    if (isBackend) {
      setBusy(true);
      try {
        const bundle = await fetchBackendPrivacyExport();
        triggerDownload('finweave-transactions-backend.csv', 'text/csv;charset=utf-8', bundle.csvTransactions);
        setExportNotice('Đã xuất CSV các giao dịch đang có hiệu lực.');
      } catch (err: any) {
        setToast(reauthHint(err) || err?.message || 'Không thể xuất CSV từ máy chủ.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    const csv = buildTransactionsCsv(store);
    triggerDownload(`finweave-transactions-${store.scenario.toLowerCase()}.csv`, 'text/csv;charset=utf-8', csv);
    setExportNotice(`Đã xuất CSV ${store.events.length} giao dịch.`);
  };

  const phraseMatched = forgetPhrase.trim().toUpperCase() === FORGET_PHRASE;

  const handleConfirmForget = async () => {
    if (masked || busy || !phraseMatched) return;
    if (isBackend) {
      setBusy(true);
      try {
        const res = await syncBackendRightToBeForgotten();
        await refreshBackendOverview();
        setConfirmForget(false);
        setForgetPhrase('');
        setExportNotice(
          `Đã xóa ${res.deletedMemoryChunks} dữ liệu ghi nhớ AI và rút ${res.revokedConsents} mục đồng ý.`,
        );
        setToast('Đã xóa bộ nhớ AI.');
      } catch (err: any) {
        setToast(err?.message || 'Không thể thực thi xóa dữ liệu AI.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    const res = executeLocalRightToBeForgotten();
    setGov(res.state);
    setWallet(res.wallet);
    setConfirmForget(false);
    setForgetPhrase('');
    setExportNotice('Đã xóa vĩnh viễn bộ nhớ AI, danh sách muốn mua và rút toàn bộ mục đồng ý.');
    setToast('Đã xóa bộ nhớ AI.');
  };

  const displayAliases =
    isBackend && remoteOv ? remoteOv.dataQuality.merchantAliases : [...gov.learnedAliases, ...DEFAULT_MERCHANT_ALIASES.slice(0, 6)];
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#processors') {
      document.getElementById('processors')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);
  const AUDIT_LABELS: Record<string, string> = { hygiene_apply: 'Dọn sổ', hygiene_cleanup: 'Dọn sổ', consent_update: 'Đổi lựa chọn đồng ý', ai_permission: 'Đổi quyền AI', agent_wallet: 'Ví AI', right_to_be_forgotten: 'Xóa bộ nhớ AI' };
  const AI_TIER_LABELS: Record<string, string> = { read_only: 'Chỉ đọc', co_pilot: 'Cùng làm (xác nhận trước khi ghi)', propose_with_confirm: 'Cùng làm (xác nhận trước khi ghi)', auto_envelope: 'Tự động trong hạn mức', auto_with_cap: 'Tự động trong hạn mức' };

  return (
    <div className="stack privacy-center-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">QUẢN TRỊ DỮ LIỆU &amp; BẢO MẬT CÁ NHÂN</div>
          <h1>Trung tâm Bảo mật &amp; Quyền AI</h1>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Badge tone={activeTier === 'read_only' ? 'warning' : 'planned'}>
            Quyền AI: {AI_TIER_LABELS[activeTier] ?? activeTier}
          </Badge>
          {AGENT_PAYMENTS_ENABLED && (
            <Badge tone={wallet.paused ? 'error' : 'positive'}>
              Ví AI: {wallet.paused ? 'Đang tạm dừng' : 'Đang hoạt động'}
            </Badge>
          )}
        </div>
      </div>
      <PrivacySections
        activeSection={typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('section') : null}
        activeConsents={activeConsents}
        onConsentsChange={handleConsentsChange}
        disabled={masked || busy}
      />

      <div className="privacy-pillars-grid">
        {/* PILLAR 1: Security & Privacy (Decree 356/2025) */}
        <section className="card stack" aria-label="Trụ cột 1: Bảo mật và Nghị định 356/2025">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <Lock size={18} />
              <h2>1. Bảo mật &amp; Nghị định 356/2025/NĐ-CP</h2>
            </span>
            <Badge tone="positive">
              {activeConsents.filter((c) => c !== 'age_18_plus' && c !== 'semantic_memory_rag').length}/6 Đồng thuận
            </Badge>
          </div>

          <div className="privacy-badges-row">
            <Badge>Mã hóa khi truyền</Badge>
            <Badge>
              {isBackend && remoteOv?.securityAndPrivacy.encryption
                ? remoteOv.securityAndPrivacy.encryption.fieldLevelActive
                  ? 'Mã hóa trường dữ liệu & Cách ly từng tài khoản'
                  : 'Lưu trữ chuẩn & Cách ly từng tài khoản (chưa bật khóa riêng)'
                : 'Mã hóa dữ liệu & Cách ly từng tài khoản'}
            </Badge>
            <Badge>Đã che {totalPiiRedacted} thông tin định danh trước khi gửi AI</Badge>
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            Tất cả 6 mục đồng ý theo Nghị định 356/2025/NĐ-CP được quản lý tập trung tại khối &quot;Đồng ý theo mục đích&quot; ngay phía trên.
          </p>
        </section>

        {/* PILLAR 2: Data Lineage & AI Audit Trail */}
        <section className="card stack" aria-label="Trụ cột 2: Nguồn gốc dữ liệu và Nhật ký AI Audit">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <History size={18} />
              <h2>2. Nguồn gốc dữ liệu &amp; Nhật ký AI (Hoàn tác)</h2>
            </span>
            <Badge>{lineage.totalEvents} giao dịch đã ghi</Badge>
          </div>

          <div className="privacy-lineage-list">
            {lineage.bySource.map((src) => (
              <div key={src.source} className="privacy-lineage-pill">
                <span>
                  {eventSourceLabel(src.source)}: <strong>{src.count}</strong>
                </span>
                <span className="small muted">
                  <MoneyValue value={String(src.totalVnd)} />
                </span>
              </div>
            ))}
          </div>

          <div className="privacy-audit-list">
            {auditList.slice(0, 6).map((a) => (
              <div key={a.id} className="privacy-audit-row">
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <strong>
                    <PrivateText replacement="Nhật ký AI đã ẩn">{a.summary}</PrivateText>
                  </strong>
                  <span className="meta muted">
                    {AUDIT_LABELS[a.actionType] ?? 'Thao tác'} · {new Date(a.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    {a.undoneAt ? ' · Đã hoàn tác' : ''}
                  </span>
                </div>
                {a.canUndo ? (
                  <Button disabled={masked || busy} onClick={() => void handleUndoAudit(a)}>
                    <RotateCcw size={14} /> Hoàn tác
                  </Button>
                ) : a.undoneAt ? (
                  <Badge tone="warning">Đã hoàn tác</Badge>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        {/* PILLAR 3: Data Quality */}
        <section className="card stack" aria-label="Trụ cột 3: Chất lượng dữ liệu và tên cửa hàng">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <Database size={18} />
              <h2>3. Chất lượng dữ liệu &amp; tên cửa hàng</h2>
            </span>
            <Badge tone={hygiene.healthScore >= 85 ? 'positive' : 'warning'}>
              Độ sạch dữ liệu: {hygiene.healthScore}/100
            </Badge>
          </div>

          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="small">
              Phát hiện <strong>{hygiene.issueCount} vấn đề</strong> ({hygiene.summaryByType.uncategorized} chưa phân loại ·{' '}
              {hygiene.summaryByType.dirty_merchant} tên cửa hàng chưa rõ · {hygiene.summaryByType.possible_duplicate} nghi trùng)
            </span>
            <Button variant="primary" disabled={masked || busy} onClick={openCleanup}>
              <Sparkles size={14} /> Dọn sổ theo gợi ý
            </Button>
          </div>

          <form onSubmit={(e) => void handleAddAlias(e)} className="privacy-alias-form">
            <input
              aria-label="Chuỗi sao kê thô"
              placeholder="VD: GRAB*XYZ"
              value={rawAlias}
              disabled={masked || busy}
              onChange={(e) => setRawAlias(e.target.value)}
            />
            <input
              aria-label="Tên thương hiệu chuẩn"
              placeholder="VD: Grab"
              value={canonAlias}
              disabled={masked || busy}
              onChange={(e) => setCanonAlias(e.target.value)}
            />
            <select
              aria-label="Danh mục mặc định"
              value={aliasCategory}
              disabled={masked || busy}
              onChange={(e) => setAliasCategory(e.target.value)}
            >
              <option value="Đi lại">Đi lại</option>
              <option value="Ăn uống">Ăn uống</option>
              <option value="Hóa đơn">Hóa đơn</option>
              <option value="Mua sắm">Mua sắm</option>
            </select>
            <Button type="submit" disabled={masked || busy || !rawAlias.trim() || !canonAlias.trim()}>
              Nhớ tên này
            </Button>
          </form>

          <div className="privacy-alias-chips">
            {displayAliases.slice(0, 8).map((r) => (
              <span key={r.id} className="privacy-alias-chip">
                <code>{r.rawPattern}</code> → <strong>{r.canonicalName}</strong> ({r.defaultCategory || 'Khác'})
              </span>
            ))}
          </div>
        </section>

        {/* PILLAR 4: User Control (Tier Revoke, Export, Forget) */}
        <section className="card stack" aria-label="Trụ cột 4: Kiểm soát người dùng">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <UserCheck size={18} />
              <h2>4. Kiểm soát Người dùng</h2>
            </span>
            <ShieldCheck size={18} />
          </div>

          {/* Bộ công tắc này chỉ đổi trong trình duyệt nên không hiện khi chạy với máy chủ thật. */}
          {!isBackend && <div className="stack" style={{ gap: 6 }}>
            <strong className="small">Nguồn dữ liệu</strong>
            {gov.sourceConnections.map((src) => {
              const checked = src.consentPurpose ? activeConsents.includes(src.consentPurpose) : src.enabled;
              return (
                <label key={src.id} className="privacy-consent-row">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={masked || busy}
                    onChange={() => {
                      setGov(toggleSourceConnection(src.id));
                      if (src.consentPurpose) void toggleConsent(src.consentPurpose);
                    }}
                  />
                  <span className="small">
                    <strong>{src.name}</strong>
                  </span>
                </label>
              );
            })}
          </div>}

          <div className="stack" style={{ gap: 6 }}>
            <strong className="small">Quyền của Trợ lý AI</strong>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(['read_only', 'co_pilot', 'auto_envelope'] as AiPermissionTier[]).map((tier) => (
                <Button
                  key={tier}
                  variant={activeTier === tier ? 'primary' : 'default'}
                  disabled={masked || busy}
                  onClick={() => void handlePermissionTier(tier)}
                >
                  {tier === 'read_only' ? 'Chỉ đọc' : tier === 'co_pilot' ? 'Cùng làm' : 'Tự động trong hạn mức'}
                </Button>
              ))}
              {AGENT_PAYMENTS_ENABLED && (
                <Button disabled={masked || busy} onClick={() => void handleToggleWalletPause()}>
                  {wallet.paused ? 'Mở lại Ví AI' : 'Tạm dừng Ví AI'}
                </Button>
              )}
              <Button variant="danger" disabled={masked || busy} onClick={() => void handleRevokeAi()}>
                Thu hồi quyền AI ngay
              </Button>
            </div>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Button disabled={masked || busy} onClick={() => void handleExportJson()}>
              <Download size={14} /> Xuất JSON
            </Button>
            <Button disabled={masked || busy} onClick={() => void handleExportCsv()}>
              <Download size={14} /> Xuất CSV
            </Button>
            <p className="small muted" style={{ flexBasis: '100%', margin: 0 }}>
              Xóa bộ nhớ AI sẽ xóa dữ liệu ghi nhớ AI, quy tắc tự học, danh sách muốn mua, nội dung nhật ký AI và hủy lệnh thanh toán đang chờ; quyền AI về Chỉ đọc và Ví AI bị tạm dừng.
              Sổ cái giao dịch và các món hàng trên hóa đơn được giữ lại (hãy xuất dữ liệu trước nếu cần).
            </p>
            {!confirmForget ? (
              <Button variant="danger" disabled={masked || busy} onClick={() => setConfirmForget(true)}>
                <Trash2 size={14} /> Xóa bộ nhớ AI
              </Button>
            ) : (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  aria-label="Cụm từ xác nhận xóa dữ liệu"
                  placeholder={`Gõ ${FORGET_PHRASE}`}
                  value={forgetPhrase}
                  disabled={masked || busy}
                  onChange={(e) => setForgetPhrase(e.target.value)}
                  style={{ width: 170 }}
                />
                <Button variant="danger" disabled={masked || busy || !phraseMatched} onClick={() => void handleConfirmForget()}>
                  <CheckCircle2 size={14} /> Xác nhận xóa vĩnh viễn
                </Button>
                <Button
                  onClick={() => {
                    setConfirmForget(false);
                    setForgetPhrase('');
                  }}
                >
                  Hủy
                </Button>
              </div>
            )}
          </div>

          {exportNotice && (
            <div className="notice info" role="status">
              {exportNotice}
            </div>
          )}
        </section>
        <section className="card row between" style={{ padding: 12, gap: 8, flexWrap: 'wrap' }}>
          <span className="small">
            <strong>Công tắc Trợ lý AI &amp; Minh bạch:</strong> Tắt hẳn AI bất cứ lúc nào (sổ cái và nhập tay vẫn chạy).{' '}
            <a href="/ai-system">Xem mô tả hệ thống AI</a>
          </span>
          <Button onClick={() => { const next = localStorage.getItem('fw.ai.killed.v1') !== 'true'; localStorage.setItem('fw.ai.killed.v1', String(next)); setExportNotice(next ? 'Đã tắt hẳn Trợ lý AI (sổ cái & nhập tay vẫn hoạt động).' : 'Đã bật lại Trợ lý AI.'); }}>
            Bật / Tắt AI
          </Button>
        </section>
        <DataProcessorsTable />
        <PrivacyExportDeletePanel masked={masked} onNotice={setToast} />
        <PrivacyLineageSupportPanel lineage={lineage} masked={masked} setMasked={setMasked} onNotice={setToast} />
        {cleanup && <HygieneCleanupModal changes={cleanup} left={hygiene ? cleanupLeft(hygiene.issues) : 0} busy={busy} onClose={() => setCleanup(null)} onConfirm={(selected) => void handleCleanLedger(selected)} />}
      </div>
    </div>
  );
}
