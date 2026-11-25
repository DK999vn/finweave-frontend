import { useMemo, useState } from 'react';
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
import { loadLocalAgentWallet, saveLocalAgentWallet } from '../domain/agent-wallet';
import {
  CONSENT_PURPOSE_OPTIONS,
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
  scanStoreQuality,
  setAiPermissionTier,
  toggleSourceConnection,
  type AiPermissionTier,
  type ConsentPurpose,
  type LocalAuditEntry,
} from '../domain/data-governance';
import { DEFAULT_MERCHANT_ALIASES } from '../domain/data-hygiene';
import './privacy-center.css';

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

export function PrivacyCenter() {
  const { store, masked, perform, setToast } = useApp();
  const [gov, setGov] = useState(() => loadGovernanceState());
  const [wallet, setWallet] = useState(() => loadLocalAgentWallet());
  const [busy, setBusy] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);
  const [rawAlias, setRawAlias] = useState('');
  const [canonAlias, setCanonAlias] = useState('');
  const [aliasCategory, setAliasCategory] = useState('Đi lại');
  const [exportNotice, setExportNotice] = useState('');

  const hygiene = useMemo(
    () => (store ? scanStoreQuality(store, gov.learnedAliases) : null),
    [store, gov.learnedAliases],
  );
  const lineage = useMemo(() => (store ? computeDataLineage(store) : null), [store]);

  if (!store || !hygiene || !lineage) return null;

  const toggleConsent = (purpose: ConsentPurpose) => {
    if (masked) return;
    const exists = gov.consents.includes(purpose);
    const nextList = exists ? gov.consents.filter((c) => c !== purpose) : [...gov.consents, purpose];
    setGov(saveConsentPurposes(nextList));
    setToast('Đã cập nhật đồng thuận xử lý dữ liệu theo Nghị định 13/2023/NĐ-CP.');
  };

  const handlePermissionTier = (tier: AiPermissionTier) => {
    if (masked) return;
    const res = setAiPermissionTier(tier, 30);
    setGov(res.state);
    setWallet(res.wallet);
    setToast(`Đã chuyển mức quyền AI sang ${tier}${tier === 'read_only' ? ' (Ví AI đã tạm dừng)' : ''}.`);
  };

  const handleRevokeAi = () => {
    if (masked) return;
    const res = revokeAiPermissionNow();
    setGov(res.state);
    setWallet(res.wallet);
    setToast('Đã thu hồi quyền AI chủ động: chuyển về Read-Only và tạm dừng Ví AI.');
  };

  const handleToggleWalletPause = () => {
    if (masked) return;
    const nextWallet = { ...wallet, paused: !wallet.paused };
    saveLocalAgentWallet(nextWallet);
    setWallet(nextWallet);
    setGov(
      appendLocalAuditEntry({
        actionType: 'agent_wallet',
        summary: nextWallet.paused ? 'Bật Kill-Switch tạm dừng Ví Ủy Quyền AI' : 'Mở lại hoạt động Ví Ủy Quyền AI',
      }),
    );
    setToast(nextWallet.paused ? 'Đã tạm dừng Ví Ủy Quyền AI.' : 'Đã mở lại Ví Ủy Quyền AI.');
  };

  const handleAiCleanLedger = async () => {
    if (masked || busy) return;
    const targets = hygiene.issues.filter((iss) => iss.type === 'uncategorized' && iss.suggestedCategory).slice(0, 5);
    const dirtyTargets = hygiene.issues.filter((iss) => iss.type === 'dirty_merchant').slice(0, 3);
    if (!targets.length && !dirtyTargets.length) {
      setToast('Sổ cái đã sạch, không còn giao dịch bất thường cần AI dọn.');
      return;
    }
    setBusy(true);
    try {
      let curVersion = store.version;
      const undoEvents: Array<{ eventId: string; previousCategory: string }> = [];
      for (const iss of targets) {
        if (!iss.suggestedCategory) continue;
        await perform({
          kind: 'category',
          data: {
            id: iss.eventId,
            category: iss.suggestedCategory,
            reason: 'AI Dọn sạch sổ cái',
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
            dt.currentDescription.split(/\s+/)[0] || dt.currentDescription,
            dt.suggestedCanonicalMerchant,
            dt.suggestedCategory || 'Đi lại',
          );
        }
      }
      nextGov = appendLocalAuditEntry({
        actionType: 'hygiene_cleanup',
        summary: `AI Dọn sạch ${undoEvents.length} giao dịch chưa phân loại & chuẩn hóa ${dirtyTargets.length} merchant`,
        undoEvents,
      });
      setGov(nextGov);
      setToast(`Đã dọn sạch ${undoEvents.length} danh mục & chuẩn hóa ${dirtyTargets.length} thương hiệu.`);
    } finally {
      setBusy(false);
    }
  };

  const handleUndoAudit = async (entry: LocalAuditEntry) => {
    if (masked || busy || entry.undoneAt) return;
    setBusy(true);
    try {
      let curVersion = store.version;
      for (const rev of entry.undoEvents ?? []) {
        await perform({
          kind: 'category',
          data: {
            id: rev.eventId,
            category: rev.previousCategory,
            reason: 'Hoàn tác thao tác AI Audit',
          },
          version: curVersion,
          key: crypto.randomUUID(),
        });
        curVersion += 1;
      }
      setGov(markLocalAuditUndone(entry.id));
      setToast('Đã hoàn tác thao tác AI khỏi lịch sử sổ cái.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAlias = (e: React.FormEvent) => {
    e.preventDefault();
    if (masked || !rawAlias.trim() || !canonAlias.trim()) return;
    setGov(addLearnedMerchantAlias(rawAlias, canonAlias, aliasCategory));
    setRawAlias('');
    setCanonAlias('');
    setToast('Đã lưu quy tắc chuẩn hóa thương hiệu tự học.');
  };

  const handleExportJson = () => {
    if (masked) return;
    const json = buildGovernanceExportJson(store, gov);
    triggerDownload(`finweave-export-${store.scenario.toLowerCase()}.json`, 'application/json', json);
    setExportNotice(`Đã xuất JSON toàn bộ dữ liệu (${store.events.length} giao dịch, ${store.goals.length} mục tiêu).`);
  };

  const handleExportCsv = () => {
    if (masked) return;
    const csv = buildTransactionsCsv(store);
    triggerDownload(`finweave-transactions-${store.scenario.toLowerCase()}.csv`, 'text/csv;charset=utf-8', csv);
    setExportNotice(`Đã xuất CSV ${store.events.length} giao dịch đúng chuẩn RFC-4180.`);
  };

  const handleConfirmForget = () => {
    if (masked) return;
    const res = executeLocalRightToBeForgotten();
    setGov(res.state);
    setWallet(res.wallet);
    setConfirmForget(false);
    setExportNotice('Đã xóa vĩnh viễn bộ nhớ AI, Wishlist & thu hồi toàn bộ đồng thuận (Right to be Forgotten).');
    setToast('Đã xóa bộ nhớ AI & khóa quyền tự động theo Nghị định 13.');
  };

  const displayAliases = [...gov.learnedAliases, ...DEFAULT_MERCHANT_ALIASES.slice(0, 6)];

  return (
    <div className="stack privacy-center-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">QUẢN TRỊ DỮ LIỆU · 4 TRỤ CỘT FINTECH / OPEN BANKING</div>
          <h1>Trung tâm Bảo mật &amp; Quyền AI</h1>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Badge tone={gov.aiPermissionTier === 'read_only' ? 'warning' : 'planned'}>
            Quyền AI: {gov.aiPermissionTier}
          </Badge>
          <Badge tone={wallet.paused ? 'error' : 'positive'}>
            Ví AI: {wallet.paused ? 'Đang tạm dừng' : 'Đang hoạt động'}
          </Badge>
        </div>
      </div>

      <div className="privacy-pillars-grid">
        {/* PILLAR 1: Security & Privacy (Decree 13) */}
        <section className="card stack" aria-label="Trụ cột 1: Bảo mật và Nghị định 13">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <Lock size={18} />
              <h2>1. Bảo mật &amp; Nghị định 13/2023/NĐ-CP</h2>
            </span>
            <Badge tone="planned">{gov.consents.length}/4 Đồng thuận</Badge>
          </div>

          <div className="privacy-badges-row">
            <Badge>TLS 1.3 In-Transit</Badge>
            <Badge>AES-256-GCM + FORCE RLS</Badge>
            <Badge>PII Redaction Gate</Badge>
          </div>

          <div className="stack" style={{ gap: 8 }}>
            {CONSENT_PURPOSE_OPTIONS.map((opt) => {
              const checked = gov.consents.includes(opt.id);
              return (
                <label key={opt.id} className="privacy-consent-row">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={masked}
                    onChange={() => toggleConsent(opt.id)}
                  />
                  <div className="stack" style={{ gap: 2 }}>
                    <strong>{opt.label}</strong>
                    <span className="small muted">{opt.description}</span>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* PILLAR 2: Data Lineage & AI Audit Trail (Undo) */}
        <section className="card stack" aria-label="Trụ cột 2: Nguồn gốc dữ liệu và Nhật ký AI Audit">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <History size={18} />
              <h2>2. Data Lineage &amp; AI Audit (Hoàn tác Undo)</h2>
            </span>
            <Badge>{lineage.totalEvents} bút toán đã ghi</Badge>
          </div>

          <div className="privacy-lineage-list">
            {lineage.bySource.map((src) => (
              <div key={src.source} className="privacy-lineage-pill">
                <span>
                  {src.source}: <strong>{src.count}</strong>
                </span>
                <span className="small muted">
                  <MoneyValue value={String(src.totalVnd)} />
                </span>
              </div>
            ))}
          </div>

          <div className="privacy-audit-list">
            {gov.auditTrail.slice(0, 6).map((a) => (
              <div key={a.id} className="privacy-audit-row">
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <strong>
                    <PrivateText replacement="Nhật ký AI đã ẩn">{a.summary}</PrivateText>
                  </strong>
                  <span className="meta muted">
                    {a.actionType} · {a.createdAt.slice(0, 19).replace('T', ' ')}
                    {a.undoneAt ? ' · Đã hoàn tác' : ''}
                  </span>
                </div>
                {a.undoEvents && a.undoEvents.length > 0 && !a.undoneAt ? (
                  <Button disabled={masked || busy} onClick={() => void handleUndoAudit(a)}>
                    <RotateCcw size={14} /> Hoàn tác (Undo)
                  </Button>
                ) : a.undoneAt ? (
                  <Badge tone="warning">Đã hoàn tác</Badge>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        {/* PILLAR 3: Data Quality & Learned Merchant Aliases */}
        <section className="card stack" aria-label="Trụ cột 3: Chất lượng dữ liệu và Merchant Aliases">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <Database size={18} />
              <h2>3. Chất lượng Dữ liệu &amp; Merchant Aliases</h2>
            </span>
            <Badge tone={hygiene.healthScore >= 85 ? 'positive' : 'warning'}>
              Health Score: {hygiene.healthScore}/100
            </Badge>
          </div>

          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="small">
              Phát hiện <strong>{hygiene.issueCount} vấn đề</strong> ({hygiene.summaryByType.uncategorized} chưa phân loại ·{' '}
              {hygiene.summaryByType.dirty_merchant} merchant chưa chuẩn hóa · {hygiene.summaryByType.possible_duplicate} nghi trùng)
            </span>
            <Button variant="primary" disabled={masked || busy} onClick={() => void handleAiCleanLedger()}>
              <Sparkles size={14} /> AI Dọn sạch sổ cái
            </Button>
          </div>

          <form onSubmit={handleAddAlias} className="privacy-alias-form">
            <input
              aria-label="Chuỗi sao kê thô"
              placeholder="VD: GRAB*XYZ"
              value={rawAlias}
              disabled={masked}
              onChange={(e) => setRawAlias(e.target.value)}
            />
            <input
              aria-label="Tên thương hiệu chuẩn"
              placeholder="VD: Grab"
              value={canonAlias}
              disabled={masked}
              onChange={(e) => setCanonAlias(e.target.value)}
            />
            <select
              aria-label="Danh mục mặc định"
              value={aliasCategory}
              disabled={masked}
              onChange={(e) => setAliasCategory(e.target.value)}
            >
              <option value="Đi lại">Đi lại</option>
              <option value="Ăn uống">Ăn uống</option>
              <option value="Hóa đơn">Hóa đơn</option>
              <option value="Mua sắm">Mua sắm</option>
            </select>
            <Button type="submit" disabled={masked || !rawAlias.trim() || !canonAlias.trim()}>
              Lưu Alias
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

        {/* PILLAR 4: User Control (Open Banking, Tier Revoke, Export, Right to be Forgotten) */}
        <section className="card stack" aria-label="Trụ cột 4: Kiểm soát người dùng Open Banking">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="row" style={{ gap: 8 }}>
              <UserCheck size={18} />
              <h2>4. Kiểm soát Người dùng (Open Banking PSD2/3)</h2>
            </span>
            <ShieldCheck size={18} />
          </div>

          <div className="stack" style={{ gap: 6 }}>
            <strong className="small">Nguồn dữ liệu &amp; Công tắc Ví AI</strong>
            {gov.sourceConnections.map((src) => (
              <label key={src.id} className="privacy-consent-row">
                <input
                  type="checkbox"
                  checked={src.enabled}
                  disabled={masked}
                  onChange={() => setGov(toggleSourceConnection(src.id))}
                />
                <span className="small">
                  <strong>{src.name}</strong> ({src.scope})
                </span>
              </label>
            ))}
          </div>

          <div className="stack" style={{ gap: 6 }}>
            <strong className="small">Phân quyền AI &amp; Kill-Switch</strong>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(['read_only', 'co_pilot', 'auto_envelope'] as AiPermissionTier[]).map((tier) => (
                <Button
                  key={tier}
                  variant={gov.aiPermissionTier === tier ? 'primary' : 'default'}
                  disabled={masked}
                  onClick={() => handlePermissionTier(tier)}
                >
                  {tier === 'read_only' ? 'Read-Only' : tier === 'co_pilot' ? 'Co-Pilot' : 'Auto-Envelope'}
                </Button>
              ))}
              <Button disabled={masked} onClick={handleToggleWalletPause}>
                {wallet.paused ? 'Mở lại Ví AI' : 'Tạm dừng Ví AI'}
              </Button>
              <Button variant="danger" disabled={masked} onClick={handleRevokeAi}>
                Thu hồi quyền AI ngay
              </Button>
            </div>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Button disabled={masked} onClick={handleExportJson}>
              <Download size={14} /> Export JSON
            </Button>
            <Button disabled={masked} onClick={handleExportCsv}>
              <Download size={14} /> Export CSV
            </Button>
            {!confirmForget ? (
              <Button variant="danger" disabled={masked} onClick={() => setConfirmForget(true)}>
                <Trash2 size={14} /> Xóa bộ nhớ AI (Right to be Forgotten)
              </Button>
            ) : (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <Button variant="danger" disabled={masked} onClick={handleConfirmForget}>
                  <CheckCircle2 size={14} /> Xác nhận xóa vĩnh viễn
                </Button>
                <Button onClick={() => setConfirmForget(false)}>Hủy</Button>
              </div>
            )}
          </div>

          {exportNotice && (
            <div className="notice info" role="status">
              {exportNotice}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
