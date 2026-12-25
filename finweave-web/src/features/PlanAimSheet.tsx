import { Fragment, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  Calculator,
  Check,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/context';
import type { Command } from '../domain/model';
import { dataMode } from '../services/api';
import { previewAction } from '../services/presentation';
import {
  buildWorkbookFromLedger,
  evaluateWorkbookFormulas,
  fmtVnd,
  syncWorkbookActualsFromLedger,
  type PlanAimGoalItem,
  type PlanAimSheetKey,
  type PlanAimWorkbook,
} from '../domain/plan-aim-engine';
import {
  downloadWorkbookCsv,
  loadPlanAimWorkbook,
  savePlanAimWorkbook,
} from '../services/plan-aim';
import { PlanAimCharts } from '../components/PlanAimCharts';
import { Subtabs } from '../components/Subtabs';
import { Badge, Button, Modal } from '../components/ui';
import { planTabs } from './MonthlyBudget';
import './plan-aim-sheet.css';

const SHEET_TABS: { key: PlanAimSheetKey; title: string }[] = [
  { key: 'goals', title: 'Trang 1: Mục tiêu tháng này' },
  { key: 'fiveYear', title: 'Trang 2: Kế hoạch 5 năm' },
  { key: 'whatIf', title: 'Trang 3: So sánh 4 kịch bản' },
];

function safeNum(val: string, fallback = 0): number {
  const cleaned = String(val).replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function PlanAimSheet() {
  const { store, location, masked, perform, setToast } = useApp();
  const navigate = useNavigate();

  const [activeSheet, setActiveSheet] = useState<PlanAimSheetKey>('goals');
  const [workbook, setWorkbook] = useState<PlanAimWorkbook | null>(null);
  const [selectedRef, setSelectedRef] = useState<string>('Goals!C5');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [persistedMsg, setPersistedMsg] = useState('');
  const [liveSync, setLiveSync] = useState(true);
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyingBudget, setApplyingBudget] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const clockIso = store?.clock || new Date().toISOString();

  useEffect(() => {
    let cancelled = false;
    if (!store) return;
    setLoading(true);
    setLoadError('');
    loadPlanAimWorkbook({
      mode: dataMode === 'backend' ? 'backend' : 'synthetic_mock',
      store,
      clockIso,
    })
      .then((res) => {
        if (cancelled) return;
        setWorkbook(res.workbook);
        setPersistedMsg(res.persisted ? 'Đã mở bảng bạn lưu lần trước' : 'Bảng mới, lấy số từ sổ của bạn');
        setDirty(false);
      })
      .catch((e: any) => {
        if (!cancelled) setLoadError(e?.message || 'Chưa tải được bảng tính. Bấm Thử lại.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [Boolean(store), attempt]);

  const displayWorkbook = useMemo(() => {
    if (!workbook) return null;
    if (!liveSync || !store) return workbook;
    return syncWorkbookActualsFromLedger(workbook, store, clockIso);
  }, [workbook, liveSync, store, clockIso]);

  const evaluated = useMemo(() => {
    if (!displayWorkbook) return null;
    return evaluateWorkbookFormulas(displayWorkbook);
  }, [displayWorkbook]);

  const activeCell = useMemo(() => {
    if (!evaluated) return null;
    return (
      evaluated.cellsByRef[selectedRef] ??
      Object.values(evaluated.cellsByRef).find((c) => c.sheet === activeSheet) ??
      null
    );
  }, [evaluated, selectedRef, activeSheet]);

  const moneyText = (v: number) => (masked ? '•••••• ₫' : fmtVnd(v));
  const otherActual = displayWorkbook?.goalsSheet.otherActual ?? 0;

  const handleSave = async () => {
    const targetWb = displayWorkbook ?? workbook;
    if (!targetWb || saving) return;
    setSaving(true);
    try {
      const saved = await savePlanAimWorkbook({
        mode: dataMode === 'backend' ? 'backend' : 'synthetic_mock',
        workbook: targetWb,
      });
      setWorkbook(saved.workbook);
      setDirty(false);
      setPersistedMsg('Đã lưu');
      setToast('Đã lưu bảng tính.');
    } catch (e: any) {
      setToast(e?.message || 'Chưa lưu được bảng tính. Thử lại sau ít phút.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncFromLedger = () => {
    if (!store) return;
    const base = workbook ? syncWorkbookActualsFromLedger(workbook, store, clockIso) : buildWorkbookFromLedger(store, clockIso, null);
    setLiveSync(true);
    setWorkbook(base);
    setDirty(true);
    setPersistedMsg('Đã lấy số mới từ sổ, chưa lưu');
  };

  const rebuildFromLedger = () => {
    if (!store || !workbook) return;
    setLiveSync(true);
    setWorkbook({ ...buildWorkbookFromLedger(store, clockIso, null), version: workbook.version });
    setDirty(true);
    setPersistedMsg('Đã dựng lại từ sổ, chưa lưu');
  };

  const handleToggleLiveSync = () => {
    if (liveSync && displayWorkbook) {
      setWorkbook(displayWorkbook);
      setLiveSync(false);
      setPersistedMsg('Cột thực tế không tự cập nhật nữa');
    } else {
      setLiveSync(true);
      setPersistedMsg('Cột thực tế lấy lại từ sổ');
    }
  };

  const mutateWorkbook = (updater: (prev: PlanAimWorkbook) => PlanAimWorkbook, freezeActual = false) => {
    setWorkbook((prev) => {
      // Dòng vừa lấy từ sổ chỉ có trong bản đang hiển thị: gộp vào trước rồi mới sửa, nếu không ô đó gõ không vào.
      const base = prev && store && liveSync ? syncWorkbookActualsFromLedger(prev, store, clockIso) : prev;
      return base ? updater(base) : base;
    });
    if (freezeActual) setLiveSync(false);
    setDirty(true);
  };

  const handleGoalItemChange = (
    id: string,
    field: 'label' | 'goal' | 'actual',
    rawVal: string,
  ) => {
    mutateWorkbook(
      (prev) => ({
        ...prev,
        goalsSheet: {
          ...prev.goalsSheet,
          items: prev.goalsSheet.items.map((it) =>
            it.id !== id
              ? it
              : {
                  ...it,
                  [field]: field === 'label' ? rawVal : Math.max(0, Math.round(safeNum(rawVal))),
                },
          ),
        },
      }),
      field === 'actual',
    );
  };

  const addGoalRow = (group: PlanAimGoalItem['group']) => {
    mutateWorkbook((prev) => ({
      ...prev,
      goalsSheet: {
        ...prev.goalsSheet,
        items: [
          ...prev.goalsSheet.items,
          {
            id: `row-${Date.now()}`,
            group,
            label: group === 'income' ? 'Thu nhập bổ sung' : group === 'savings' ? 'Mục tiêu tiết kiệm mới' : 'Khoản chi mới',
            goal: 0,
            actual: 0,
          },
        ],
      },
    }));
  };

  const removeGoalRow = (id: string) => {
    mutateWorkbook((prev) => ({
      ...prev,
      goalsSheet: {
        ...prev.goalsSheet,
        items: prev.goalsSheet.items.filter((x) => x.id !== id),
      },
    }));
  };

  const activeAccountIds = (store?.accounts ?? []).filter((a) => !a.archived).map((a) => a.id);
  const targetMonth = clockIso.slice(0, 7);
  const applyCategories = useMemo(() => {
    if (!displayWorkbook) return [];
    const seen = new Set<string>();
    const out: { category: string; amount: string }[] = [];
    for (const it of displayWorkbook.goalsSheet.items) {
      if (it.group !== 'expense') continue;
      const cat = it.label.trim().slice(0, 80);
      const norm = cat.normalize('NFC').toLocaleLowerCase('vi');
      if (!cat || seen.has(norm)) continue;
      seen.add(norm);
      out.push({ category: cat, amount: String(Math.max(0, Math.round(it.goal))) });
    }
    return out.length ? out : [{ category: 'Khác', amount: '0' }];
  }, [displayWorkbook]);

  const handleApplyToBudget = async () => {
    if (!store || !evaluated || applyingBudget || masked || !activeAccountIds.length) return;
    setApplyingBudget(true);
    setApplyError('');
    try {
      const cmd: Command = {
        kind: 'monthlyBudget',
        data: {
          payload: JSON.stringify({
            month: targetMonth,
            accountIds: activeAccountIds,
            income: String(Math.max(0, Math.round(evaluated.goals.incomeGoal))),
            reserve: String(Math.max(0, Math.round(evaluated.goals.savingsGoal))),
            categories: applyCategories,
          }),
        },
        key: crypto.randomUUID(),
        version: store.version,
      };
      await previewAction(cmd, store);
      await perform(cmd);
      setApplyOpen(false);
      setToast(`Đã đưa kế hoạch sang Ngân sách tháng ${targetMonth.split('-').reverse().join('/')}.`);
    } catch (e: any) {
      setApplyError(e?.message || 'Chưa đưa được sang Ngân sách tháng. Thử lại sau ít phút.');
    } finally {
      setApplyingBudget(false);
    }
  };

  if (!store || loading || !workbook || !displayWorkbook || !evaluated) {
    return (
      <div className="stack">
        <div className="page-heading">
          <h1>Bảng tính Plan &amp; Aim</h1>
        </div>
        <Subtabs items={planTabs} />
        {loadError ? (
          <div className="notice error row between" role="alert" style={{ gap: 12, flexWrap: 'wrap' }}>
            <span>{loadError}</span>
            <Button onClick={() => setAttempt((n) => n + 1)}>Thử lại</Button>
          </div>
        ) : (
          <div className="card">Đang mở bảng tính…</div>
        )}
      </div>
    );
  }

  return (
    <div className="stack pa-workbook-shell">
      <div className="page-heading">
        <div>
          <h1>{displayWorkbook.title}</h1>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Button onClick={() => navigate('/ai' + location.search)}>
            <ArrowLeft size={16} />
            Quay lại Trợ lý AI
          </Button>
          <Button onClick={handleToggleLiveSync}>
            {liveSync ? 'Tự sửa cột thực tế' : 'Lấy lại số từ sổ'}
          </Button>
          <Button disabled={masked || !activeAccountIds.length} onClick={() => { setApplyError(''); setApplyOpen(true); }}>
            Áp dụng sang Ngân sách tháng
          </Button>
          <Button onClick={handleSyncFromLedger}>
            <RefreshCw size={15} />
            Cập nhật từ sổ
          </Button>
          <Button onClick={() => downloadWorkbookCsv(displayWorkbook, evaluated)}>
            <Download size={15} />
            Tải file CSV
          </Button>
          <Button variant="primary" disabled={saving} onClick={handleSave}>
            {saving ? <Calculator size={15} /> : dirty ? <Save size={15} /> : <Check size={15} />}
            {saving ? 'Đang lưu…' : dirty ? 'Lưu bảng tính' : 'Đã lưu'}
          </Button>
        </div>
      </div>

      <Subtabs items={planTabs} />

      {!workbook.basis && (
        <div className="notice row between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <span>Bảng này tạo từ phiên bản cũ nên có thể còn số mẫu, không phải số trong sổ của bạn. Dựng lại sẽ bỏ các ô bạn đã tự sửa; bảng cũ chỉ bị thay khi bạn bấm Lưu bảng tính.</span>
          <Button onClick={rebuildFromLedger}>Dựng lại từ sổ</Button>
        </div>
      )}

      <div className="pa-ribbon">
        <div className="pa-ribbon-title">
          <FileSpreadsheet size={20} color="#c83228" />
          <div>
            <strong>{liveSync ? 'Cột thực tế tự cập nhật theo sổ' : 'Cột thực tế đang sửa tay'}</strong>
            <div className="meta muted">{persistedMsg}. Sửa ô nào thì tổng và biểu đồ tính lại ngay.</div>
          </div>
          {displayWorkbook.activeGoalPlan && (
            <span className="pa-ribbon-badge">
              <Sparkles size={13} />
              Mục tiêu: {displayWorkbook.activeGoalPlan.goalName} ({moneyText(displayWorkbook.activeGoalPlan.targetVnd)})
            </span>
          )}
        </div>
        <div className="pa-ribbon-actions">
          {masked && <Badge tone="warning">Đang ẩn số, bật hiện số để sửa</Badge>}
          <Button onClick={() => navigate('/ai' + location.search)}>
            <Sparkles size={15} />
            Nhờ trợ lý lập kịch bản mới
          </Button>
        </div>
      </div>

      {/* Excel Formula Bar */}
      <div className="pa-formula-bar" aria-label="Thanh công thức">
        <span className="pa-cell-ref">{activeCell?.ref ?? selectedRef}</span>
        <span className="pa-fx-badge">fx</span>
        <span className="pa-fx-expr">
          {activeCell?.formula
            ? `${activeCell.formula}   —   [${activeCell.label}]`
            : activeCell?.label ?? 'Bấm một ô để xem cách tính'}
        </span>
        <span className="pa-fx-val">
          {masked ? '•••••• ₫' : activeCell?.formatted ?? '—'}
        </span>
      </div>

      {/* Chọn trang */}
      <div className="pa-sheet-tabs" role="tablist" aria-label="Chọn trang bảng tính">
        {SHEET_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeSheet === t.key}
            className={`pa-sheet-tab ${activeSheet === t.key ? 'active' : ''}`}
            onClick={() => {
              setActiveSheet(t.key);
              if (t.key === 'goals') setSelectedRef('Goals!C5');
              if (t.key === 'fiveYear') setSelectedRef('FiveYear!C15');
              if (t.key === 'whatIf') setSelectedRef('WhatIf!E56');
            }}
          >
            <FileSpreadsheet size={15} />
            <span>{t.title}</span>
          </button>
        ))}
      </div>

      {/* SHEET 1: FINANCIAL GOALS */}
      {activeSheet === 'goals' && (
        <div className="stack">
          <div className="pa-kpi-strip">
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!C5')}>
              <span>Thu nhập (mục tiêu / thực tế)</span>
              <strong>{moneyText(evaluated.goals.incomeGoal)} / {moneyText(evaluated.goals.incomeActual)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!C6')}>
              <span>Dành cho mục tiêu (kế hoạch / thực tế)</span>
              <strong>{moneyText(evaluated.goals.savingsGoal)} / {moneyText(evaluated.goals.savingsActual)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!C7')}>
              <span>Chi tiêu (hạn mức / đã chi)</span>
              <strong>{moneyText(evaluated.goals.expenseGoal)} / {moneyText(evaluated.goals.expenseActual)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!D8')}>
              <span>Số dư cuối kỳ (thực tế)</span>
              <strong>{moneyText(evaluated.goals.endingBalanceActual)}</strong>
            </div>
          </div>

          <div className="pa-grid-wrap">
            <table className="pa-sheet-table">
              <thead>
                <tr>
                  <th className="pa-row-num">#</th>
                  <th>Hạng mục</th>
                  <th className="pa-num-cell">Kế hoạch</th>
                  <th className="pa-num-cell">Thực tế</th>
                  <th className="pa-num-cell">Chênh lệch</th>
                  <th className="pa-num-cell">% thực hiện</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="pa-row-num">3</td>
                  <td><strong>Số dư đầu kỳ</strong></td>
                  <td className="pa-num-cell">
                    <input
                      aria-label="Số dư đầu kỳ mục tiêu"
                      className="pa-cell-input pa-num-cell"
                      disabled={masked}
                      value={masked ? '•••' : displayWorkbook.goalsSheet.startingBalanceGoal}
                      onChange={(e) =>
                        mutateWorkbook((prev) => ({
                          ...prev,
                          goalsSheet: { ...prev.goalsSheet, startingBalanceGoal: safeNum(e.target.value) },
                        }))
                      }
                    />
                  </td>
                  <td className="pa-num-cell">
                    <input
                      aria-label="Số dư đầu kỳ thực tế"
                      className="pa-cell-input pa-num-cell"
                      disabled={masked}
                      value={masked ? '•••' : displayWorkbook.goalsSheet.startingBalanceActual}
                      onChange={(e) =>
                        mutateWorkbook(
                          (prev) => ({
                            ...prev,
                            goalsSheet: { ...prev.goalsSheet, startingBalanceActual: safeNum(e.target.value) },
                          }),
                          true,
                        )
                      }
                    />
                  </td>
                  <td className="pa-num-cell">{moneyText(displayWorkbook.goalsSheet.startingBalanceActual - displayWorkbook.goalsSheet.startingBalanceGoal)}</td>
                  <td className="pa-num-cell">—</td>
                  <td />
                </tr>

                {(['income', 'savings', 'expense'] as const).map((grp) => (
                  <Fragment key={grp}>
                    <tr className="pa-section-banner">
                      <td className="pa-row-num">—</td>
                      <td colSpan={5}>
                        {grp === 'income'
                          ? 'A. Thu nhập'
                          : grp === 'savings'
                            ? 'B. Dành cho mục tiêu và dự phòng'
                            : 'C. Chi tiêu'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pa-sheet-tab"
                          style={{ padding: '2px 8px', fontSize: 12, whiteSpace: 'nowrap' }}
                          onClick={() => addGoalRow(grp)}
                        >
                          <Plus size={13} /> Thêm
                        </button>
                      </td>
                    </tr>
                    {evaluated.goals.itemsWithDiff
                      .filter((it) => it.group === grp)
                      .map((item) => {
                        const globalIdx = displayWorkbook.goalsSheet.items.findIndex((x) => x.id === item.id);
                        const rowNum = 10 + globalIdx;
                        const refE = `Goals!E${rowNum}`;
                        return (
                          <tr key={item.id}>
                            <td className="pa-row-num">{rowNum}</td>
                            <td>
                              <input
                                aria-label={`Tên khoản dòng ${rowNum}`}
                                className="pa-cell-input"
                                value={item.label}
                                disabled={masked}
                                onChange={(e) => handleGoalItemChange(item.id, 'label', e.target.value)}
                              />
                            </td>
                            <td
                              className={`pa-num-cell ${selectedRef === `Goals!C${rowNum}` ? 'pa-cell-selected' : ''}`}
                              onClick={() => setSelectedRef(`Goals!C${rowNum}`)}
                            >
                              <input
                                aria-label={`Mục tiêu dòng ${rowNum}`}
                                className="pa-cell-input pa-num-cell"
                                disabled={masked}
                                value={masked ? '•••' : item.goal}
                                onChange={(e) => handleGoalItemChange(item.id, 'goal', e.target.value)}
                              />
                            </td>
                            <td
                              className={`pa-num-cell ${selectedRef === `Goals!D${rowNum}` ? 'pa-cell-selected' : ''}`}
                              onClick={() => setSelectedRef(`Goals!D${rowNum}`)}
                            >
                              <input
                                aria-label={`Thực tế dòng ${rowNum}`}
                                className="pa-cell-input pa-num-cell"
                                disabled={masked}
                                value={masked ? '•••' : item.actual}
                                onChange={(e) => handleGoalItemChange(item.id, 'actual', e.target.value)}
                              />
                            </td>
                            <td
                              className={`pa-num-cell ${selectedRef === refE ? 'pa-cell-selected' : ''} ${item.diff >= 0 ? 'pa-pos' : 'pa-neg'}`}
                              onClick={() => setSelectedRef(refE)}
                            >
                              {item.diff > 0 ? '+' : ''}
                              {moneyText(item.diff)}
                            </td>
                            <td className="pa-num-cell">{item.goal > 0 ? `${item.pctAchieved}%` : '—'}</td>
                            <td>
                              <button
                                type="button"
                                className="btn icon-btn ghost"
                                aria-label="Xóa dòng"
                                onClick={() => removeGoalRow(item.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </Fragment>
                ))}

                {otherActual !== 0 && (
                  <tr>
                    <td className="pa-row-num">9</td>
                    <td>Khoản khác: đầu tư, chỉnh số dư, chuyển ra ngoài</td>
                    <td className="pa-num-cell">—</td>
                    <td className="pa-num-cell">{moneyText(otherActual)}</td>
                    <td className="pa-num-cell">—</td>
                    <td className="pa-num-cell">—</td>
                    <td />
                  </tr>
                )}

                <tr className="pa-summary-row">
                  <td className="pa-row-num">8</td>
                  <td>Số dư cuối kỳ = đầu kỳ + thu − chi{otherActual !== 0 ? ' + khoản khác' : ''}</td>
                  <td className="pa-num-cell" onClick={() => setSelectedRef('Goals!C8')}>{moneyText(evaluated.goals.endingBalanceGoal)}</td>
                  <td className="pa-num-cell" onClick={() => setSelectedRef('Goals!D8')}>{moneyText(evaluated.goals.endingBalanceActual)}</td>
                  <td className={`pa-num-cell ${evaluated.goals.endingBalanceActual >= evaluated.goals.endingBalanceGoal ? 'pa-pos' : 'pa-neg'}`}>{moneyText(evaluated.goals.endingBalanceActual - evaluated.goals.endingBalanceGoal)}</td>
                  <td className="pa-num-cell">—</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>

          <PlanAimCharts sheet="goals" evaluated={evaluated} goalPlan={workbook.activeGoalPlan} masked={masked} />
        </div>
      )}

      {/* SHEET 2: 5-YEAR FINANCIAL PLAN */}
      {activeSheet === 'fiveYear' && (
        <div className="stack">
          <div className="pa-kpi-strip">
            <div className="pa-kpi-card" onClick={() => setSelectedRef('FiveYear!C8')}>
              <span>Thu nhập năm 1</span>
              <strong>{moneyText(evaluated.fiveYear.years[0]?.revenue ?? 0)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('FiveYear!G15')}>
              <span>Còn dư năm 5</span>
              <strong>{moneyText(evaluated.fiveYear.years[4]?.netIncome ?? 0)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('FiveYear!G25')}>
              <span>Tài sản ròng cuối năm 5</span>
              <strong>{moneyText(evaluated.fiveYear.years[4]?.netWorth ?? 0)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('FiveYear!M13')}>
              <span>Trả góp vay mỗi tháng</span>
              <strong>{moneyText(evaluated.fiveYear.loans[0]?.monthlyPayment ?? 0)}</strong>
            </div>
          </div>

          <div className="pa-grid-wrap">
            <table className="pa-sheet-table">
              <thead>
                <tr>
                  <th className="pa-row-num">#</th>
                  <th>Chỉ tiêu 5 năm</th>
                  {evaluated.fiveYear.years.map((y) => (
                    <th key={y.yearLabel} className="pa-num-cell">{y.yearLabel}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="pa-section-banner">
                  <td className="pa-row-num">—</td>
                  <td colSpan={6}>1. Số đầu vào: thu, chi, tài sản, nợ (bạn sửa được)</td>
                </tr>
                {workbook.fiveYearSheet.items.map((row) => (
                  <tr key={row.id}>
                    <td className="pa-row-num">—</td>
                    <td>{row.label}</td>
                    {(['y1', 'y2', 'y3', 'y4', 'y5'] as const).map((yk) => (
                      <td key={yk} className="pa-num-cell">
                        <input
                          aria-label={`${row.label} ${yk}`}
                          className="pa-cell-input pa-num-cell"
                          disabled={masked}
                          value={masked ? '•••' : row[yk]}
                          onChange={(e) => {
                            const val = Math.max(0, Math.round(safeNum(e.target.value)));
                            mutateWorkbook((prev) => ({
                              ...prev,
                              fiveYearSheet: {
                                ...prev.fiveYearSheet,
                                items: prev.fiveYearSheet.items.map((it) =>
                                  it.id === row.id ? { ...it, [yk]: val } : it,
                                ),
                              },
                            }));
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}

                <tr className="pa-section-banner">
                  <td className="pa-row-num">—</td>
                  <td colSpan={6}>2. Kết quả tính từ các số trên</td>
                </tr>
                <tr className="pa-summary-row">
                  <td className="pa-row-num">8</td>
                  <td>Tổng thu nhập</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td
                      key={y.yearLabel}
                      className={`pa-num-cell ${selectedRef === `FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}8` ? 'pa-cell-selected' : ''}`}
                      onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}8`)}
                    >
                      {moneyText(y.revenue)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="pa-row-num">12</td>
                  <td>Tổng chi phí</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td
                      key={y.yearLabel}
                      className="pa-num-cell"
                      onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}12`)}
                    >
                      {moneyText(y.expenses)}
                    </td>
                  ))}
                </tr>
                <tr className="pa-summary-row">
                  <td className="pa-row-num">15</td>
                  <td>Còn dư sau lãi vay</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td
                      key={y.yearLabel}
                      className={`pa-num-cell ${y.netIncome >= 0 ? 'pa-pos' : 'pa-neg'}`}
                      onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}15`)}
                    >
                      {moneyText(y.netIncome)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="pa-row-num">22</td>
                  <td>Tiền cuối năm</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td key={y.yearLabel} className="pa-num-cell" onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}22`)}>
                      {moneyText(y.endingCash)}
                    </td>
                  ))}
                </tr>
                <tr className="pa-summary-row">
                  <td className="pa-row-num">25</td>
                  <td>Tài sản ròng = tài sản − nợ</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td key={y.yearLabel} className={`pa-num-cell ${y.netWorth >= 0 ? 'pa-pos' : 'pa-neg'}`} onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}25`)}>
                      {moneyText(y.netWorth)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="pa-row-num">26</td>
                  <td>Nợ trên tài sản · Khả năng trả nợ ngắn hạn</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td key={y.yearLabel} className="pa-num-cell" onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}26`)}>
                      {(y.debtRatio * 100).toFixed(1).replace('.', ',')}% · {y.currentRatio.toFixed(1).replace('.', ',')}x
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Khoản vay */}
          <div className="pa-grid-wrap">
            <table className="pa-sheet-table">
              <thead>
                <tr>
                  <th className="pa-row-num">#</th>
                  <th>Khoản vay</th>
                  <th className="pa-num-cell">Số tiền vay</th>
                  <th className="pa-num-cell">Lãi suất năm (%)</th>
                  <th className="pa-num-cell">Số tháng</th>
                  <th className="pa-num-cell">Trả góp mỗi tháng</th>
                  <th className="pa-num-cell">Tổng trả mỗi năm</th>
                </tr>
              </thead>
              <tbody>
                {evaluated.fiveYear.loans.map((loan, idx) => {
                  const rowNum = 13 + idx;
                  return (
                    <tr key={loan.id}>
                      <td className="pa-row-num">{rowNum}</td>
                      <td>{loan.name}</td>
                      <td className="pa-num-cell">
                        <input
                          aria-label={`Gốc vay ${loan.name}`}
                          className="pa-cell-input pa-num-cell"
                          disabled={masked}
                          value={masked ? '•••' : loan.principal}
                          onChange={(e) => {
                            const val = Math.max(0, Math.round(safeNum(e.target.value)));
                            mutateWorkbook((prev) => ({
                              ...prev,
                              fiveYearSheet: {
                                ...prev.fiveYearSheet,
                                loans: prev.fiveYearSheet.loans.map((l) =>
                                  l.id === loan.id ? { ...l, principal: val } : l,
                                ),
                              },
                            }));
                          }}
                        />
                      </td>
                      <td className="pa-num-cell">
                        <input
                          aria-label={`Lãi suất năm (%) ${loan.name}`}
                          className="pa-cell-input pa-num-cell"
                          disabled={masked}
                          value={(loan.annualRate * 100).toFixed(1)}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(40, safeNum(e.target.value))) / 100;
                            mutateWorkbook((prev) => ({
                              ...prev,
                              fiveYearSheet: {
                                ...prev.fiveYearSheet,
                                loans: prev.fiveYearSheet.loans.map((l) =>
                                  l.id === loan.id ? { ...l, annualRate: val } : l,
                                ),
                              },
                            }));
                          }}
                        />
                      </td>
                      <td className="pa-num-cell">
                        <input
                          aria-label={`Số tháng vay ${loan.name}`}
                          className="pa-cell-input pa-num-cell"
                          disabled={masked}
                          value={loan.months}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(480, Math.round(safeNum(e.target.value, 12))));
                            mutateWorkbook((prev) => ({
                              ...prev,
                              fiveYearSheet: {
                                ...prev.fiveYearSheet,
                                loans: prev.fiveYearSheet.loans.map((l) =>
                                  l.id === loan.id ? { ...l, months: val } : l,
                                ),
                              },
                            }));
                          }}
                        />
                      </td>
                      <td
                        className={`pa-num-cell pa-pos ${selectedRef === `FiveYear!M${rowNum}` ? 'pa-cell-selected' : ''}`}
                        onClick={() => setSelectedRef(`FiveYear!M${rowNum}`)}
                      >
                        {moneyText(loan.monthlyPayment)}
                      </td>
                      <td className="pa-num-cell">{moneyText(loan.annualDebtService)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PlanAimCharts sheet="fiveYear" evaluated={evaluated} goalPlan={workbook.activeGoalPlan} masked={masked} />
        </div>
      )}

      {/* SHEET 3: WHAT-IF 4 SCENARIOS */}
      {activeSheet === 'whatIf' && (
        <div className="stack">
          <div className="pa-kpi-strip">
            {evaluated.whatIf.scenarios.map((sc, i) => (
              <div
                key={sc.key}
                className="pa-kpi-card"
                onClick={() => setSelectedRef(`WhatIf!${['E', 'F', 'G', 'H'][i]}56`)}
              >
                <span>{sc.name}</span>
                <strong className={sc.margin >= 0 ? 'pa-pos' : 'pa-neg'}>
                  {moneyText(sc.margin)} ({(sc.marginPct * 100).toFixed(1).replace('.', ',')}%)
                </strong>
              </div>
            ))}
          </div>

          <div className="pa-grid-wrap">
            <table className="pa-sheet-table">
              <thead>
                <tr>
                  <th className="pa-row-num">#</th>
                  <th>Khoản</th>
                  <th className="pa-num-cell">Mức gốc</th>
                  {workbook.whatIfSheet.scenarioNames.map((name, i) => (
                    <th key={i} className="pa-num-cell">
                      <input
                        aria-label={`Tên kịch bản ${i + 1}`}
                        className="pa-cell-input pa-num-cell"
                        value={name}
                        onChange={(e) => {
                          const nextNames = [...workbook.whatIfSheet.scenarioNames] as [string, string, string, string];
                          nextNames[i] = e.target.value;
                          mutateWorkbook((prev) => ({
                            ...prev,
                            whatIfSheet: { ...prev.whatIfSheet, scenarioNames: nextNames },
                          }));
                        }}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="pa-section-banner">
                  <td className="pa-row-num">—</td>
                  <td colSpan={6}>1. Chi cố định cả năm: bấm để tính (X) hoặc bỏ qua (—)</td>
                </tr>
                {workbook.whatIfSheet.fixedItems.map((fx, idx) => (
                  <tr key={fx.id}>
                    <td className="pa-row-num">{13 + idx}</td>
                    <td>{fx.label}</td>
                    <td className="pa-num-cell">
                      <input
                        aria-label={`Chi phí năm ${fx.label}`}
                        className="pa-cell-input pa-num-cell"
                        disabled={masked}
                        value={masked ? '•••' : fx.annualCost}
                        onChange={(e) => {
                          const val = Math.max(0, Math.round(safeNum(e.target.value)));
                          mutateWorkbook((prev) => ({
                            ...prev,
                            whatIfSheet: {
                              ...prev.whatIfSheet,
                              fixedItems: prev.whatIfSheet.fixedItems.map((it) =>
                                it.id === fx.id ? { ...it, annualCost: val } : it,
                              ),
                            },
                          }));
                        }}
                      />
                    </td>
                    {(['s1', 's2', 's3', 's4'] as const).map((sk) => (
                      <td key={sk} style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className={`pa-toggle-btn ${fx[sk] ? 'active' : ''}`}
                          aria-pressed={fx[sk]}
                          aria-label={`${fx.label}, ${workbook.whatIfSheet.scenarioNames[Number(sk[1]) - 1]}`}
                          onClick={() =>
                            mutateWorkbook((prev) => ({
                              ...prev,
                              whatIfSheet: {
                                ...prev.whatIfSheet,
                                fixedItems: prev.whatIfSheet.fixedItems.map((it) =>
                                  it.id === fx.id ? { ...it, [sk]: !it[sk] } : it,
                                ),
                              },
                            }))
                          }
                        >
                          {fx[sk] ? 'X' : '—'}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}

                <tr className="pa-section-banner">
                  <td className="pa-row-num">—</td>
                  <td colSpan={6}>2. Chi sinh hoạt mỗi tháng: phần trăm so với mức gốc</td>
                </tr>
                {workbook.whatIfSheet.variableItems.map((vr, idx) => (
                  <tr key={vr.id}>
                    <td className="pa-row-num">{30 + idx}</td>
                    <td>{vr.label} (mỗi tháng)</td>
                    <td className="pa-num-cell">
                      <input
                        aria-label={`${vr.label} gốc mỗi tháng`}
                        className="pa-cell-input pa-num-cell"
                        disabled={masked}
                        value={masked ? '•••' : vr.monthlyBase}
                        onChange={(e) => {
                          const val = Math.max(0, Math.round(safeNum(e.target.value)));
                          mutateWorkbook((prev) => ({
                            ...prev,
                            whatIfSheet: {
                              ...prev.whatIfSheet,
                              variableItems: prev.whatIfSheet.variableItems.map((it) =>
                                it.id === vr.id ? { ...it, monthlyBase: val } : it,
                              ),
                            },
                          }));
                        }}
                      />
                    </td>
                    {(['s1Pct', 's2Pct', 's3Pct', 's4Pct'] as const).map((pk) => (
                      <td key={pk} className="pa-num-cell">
                        <input
                          aria-label={`${vr.label} ${pk} (%)`}
                          className="pa-cell-input pa-num-cell"
                          value={Math.round(vr[pk] * 100)}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(300, safeNum(e.target.value, 100))) / 100;
                            mutateWorkbook((prev) => ({
                              ...prev,
                              whatIfSheet: {
                                ...prev.whatIfSheet,
                                variableItems: prev.whatIfSheet.variableItems.map((it) =>
                                  it.id === vr.id ? { ...it, [pk]: val } : it,
                                ),
                              },
                            }));
                          }}
                        />
                        <span className="meta muted">%</span>
                      </td>
                    ))}
                  </tr>
                ))}

                <tr className="pa-section-banner">
                  <td className="pa-row-num">—</td>
                  <td colSpan={6}>3. Thu nhập cả năm: bấm để tính (X) hoặc bỏ qua (—)</td>
                </tr>
                {workbook.whatIfSheet.incomeItems.map((inc, idx) => (
                  <tr key={inc.id}>
                    <td className="pa-row-num">{47 + idx}</td>
                    <td>{inc.label}</td>
                    <td className="pa-num-cell">
                      <input
                        aria-label={`${inc.label} gốc mỗi năm`}
                        className="pa-cell-input pa-num-cell"
                        disabled={masked}
                        value={masked ? '•••' : inc.annualBase}
                        onChange={(e) => {
                          const val = Math.max(0, Math.round(safeNum(e.target.value)));
                          mutateWorkbook((prev) => ({
                            ...prev,
                            whatIfSheet: {
                              ...prev.whatIfSheet,
                              incomeItems: prev.whatIfSheet.incomeItems.map((it) =>
                                it.id === inc.id ? { ...it, annualBase: val } : it,
                              ),
                            },
                          }));
                        }}
                      />
                    </td>
                    {(['s1', 's2', 's3', 's4'] as const).map((sk) => (
                      <td key={sk} style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className={`pa-toggle-btn ${inc[sk] ? 'active' : ''}`}
                          aria-pressed={inc[sk]}
                          aria-label={`${inc.label}, ${workbook.whatIfSheet.scenarioNames[Number(sk[1]) - 1]}`}
                          onClick={() =>
                            mutateWorkbook((prev) => ({
                              ...prev,
                              whatIfSheet: {
                                ...prev.whatIfSheet,
                                incomeItems: prev.whatIfSheet.incomeItems.map((it) =>
                                  it.id === inc.id ? { ...it, [sk]: !it[sk] } : it,
                                ),
                              },
                            }))
                          }
                        >
                          {inc[sk] ? 'X' : '—'}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}

                <tr className="pa-summary-row">
                  <td className="pa-row-num">56</td>
                  <td>Còn dư cả năm = thu − chi</td>
                  <td className="pa-num-cell">—</td>
                  {evaluated.whatIf.scenarios.map((sc, i) => (
                    <td
                      key={sc.key}
                      className={`pa-num-cell ${sc.margin >= 0 ? 'pa-pos' : 'pa-neg'}`}
                      onClick={() => setSelectedRef(`WhatIf!${['E', 'F', 'G', 'H'][i]}56`)}
                    >
                      {moneyText(sc.margin)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <PlanAimCharts sheet="whatIf" evaluated={evaluated} goalPlan={displayWorkbook.activeGoalPlan} masked={masked} />
        </div>
      )}

      {applyOpen && (
        <Modal
          open
          lockClose={applyingBudget}
          title={`Đưa kế hoạch sang Ngân sách tháng ${targetMonth.split('-').reverse().join('/')}`}
          description="Chỉ đặt hạn mức cho tháng này, không ghi giao dịch nào vào sổ."
          onClose={applyingBudget ? () => {} : () => setApplyOpen(false)}
        >
          <div className="stack">
            <p className="small muted">
              Thu nhập {moneyText(evaluated.goals.incomeGoal)}, dành cho mục tiêu {moneyText(evaluated.goals.savingsGoal)} và {applyCategories.length} hạng mục chi:
            </p>
            <div className="budget-lines">
              {applyCategories.map((c) => (
                <div className="row between" key={c.category}>
                  <span>{c.category}</span>
                  <strong>{moneyText(Number(c.amount))}</strong>
                </div>
              ))}
            </div>
            {applyError && <p role="alert" className="notice error">{applyError}</p>}
            <div className="dialog-footer">
              <Button disabled={applyingBudget} onClick={() => setApplyOpen(false)}>Hủy</Button>
              <Button variant="primary" disabled={applyingBudget || masked} onClick={() => void handleApplyToBudget()}>
                {applyingBudget ? 'Đang lưu…' : 'Xác nhận'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
