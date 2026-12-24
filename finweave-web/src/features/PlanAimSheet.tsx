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

const SHEET_TABS: { key: PlanAimSheetKey; title: string; badge: string }[] = [
  { key: 'goals', title: 'Sheet 1: Financial Goals (Goal vs Actual)', badge: 'Mục tiêu & Ngân sách' },
  { key: 'fiveYear', title: 'Sheet 2: 5-Year Financial Plan (P&L · Balance · PMT)', badge: 'Dự báo 5 năm' },
  { key: 'whatIf', title: 'Sheet 3: What-If Analysis (4 Scenarios)', badge: '4 Kịch bản X/%' },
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

  const clockIso = store?.clock || new Date().toISOString();

  useEffect(() => {
    let cancelled = false;
    if (!store) return;
    setLoading(true);
    loadPlanAimWorkbook({
      mode: dataMode === 'backend' ? 'backend' : 'synthetic_mock',
      workspaceId: null,
      store,
      clockIso,
    })
      .then((res) => {
        if (cancelled) return;
        setWorkbook(res.workbook);
        setPersistedMsg(res.persisted ? 'Đã nạp bảng tính đã lưu' : 'Khởi tạo từ sổ cái thực tế');
        setDirty(false);
      })
      .catch(() => {
        if (cancelled) return;
        setWorkbook(buildWorkbookFromLedger(store, clockIso, null));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [Boolean(store)]);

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

  const handleSave = async () => {
    const targetWb = displayWorkbook ?? workbook;
    if (!targetWb || saving) return;
    setSaving(true);
    try {
      const saved = await savePlanAimWorkbook({
        mode: dataMode === 'backend' ? 'backend' : 'synthetic_mock',
        workspaceId: null,
        workbook: targetWb,
      });
      setWorkbook(saved.workbook);
      setDirty(false);
      setPersistedMsg(`Đã lưu v${saved.workbook.version}`);
      setToast('Đã lưu Bảng tính Plan & Aim thành công.');
    } catch (e: any) {
      setToast(e?.message || 'Không lưu được bảng tính Plan & Aim.', 'error');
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
    setPersistedMsg(`Đã đồng bộ số liệu mới từ sổ cái v${store.version} (chưa lưu)`);
  };

  const handleToggleLiveSync = () => {
    if (liveSync && displayWorkbook) {
      setWorkbook(displayWorkbook);
      setLiveSync(false);
      setPersistedMsg('Đã đóng băng snapshot Actual để chỉnh tay');
    } else {
      setLiveSync(true);
      setPersistedMsg(store ? `Actual đồng bộ trực tiếp sổ cái v${store.version}` : 'Bật Live-Sync Actual');
    }
  };

  const mutateWorkbook = (updater: (prev: PlanAimWorkbook) => PlanAimWorkbook, freezeActual = false) => {
    setWorkbook((prev) => {
      const base = freezeActual && prev && store && liveSync ? syncWorkbookActualsFromLedger(prev, store, clockIso) : prev;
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
            goal: 2_000_000,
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
      setToast(`Đã áp dụng kế hoạch Sheet 1 sang Ngân sách tháng ${targetMonth.split('-').reverse().join('/')}.`);
    } catch (e: any) {
      setApplyError(e?.message || 'Không áp dụng được sang Ngân sách tháng.');
    } finally {
      setApplyingBudget(false);
    }
  };

  if (!store || loading || !workbook || !displayWorkbook || !evaluated) {
    return (
      <div className="stack">
        <div className="page-heading">
          <div>
            <div className="eyebrow">PLAN &amp; AIM SPREADSHEET</div>
            <h1>Bảng tính Plan &amp; Aim</h1>
          </div>
        </div>
        <Subtabs items={planTabs} />
        <div className="card">Đang nạp Bảng tính Plan &amp; Aim và công thức Excel…</div>
      </div>
    );
  }

  return (
    <div className="stack pa-workbook-shell">
      <div className="page-heading">
        <div>
          <div className="eyebrow">HÀNH TRÌNH: AI HỎI ĐÁP → AI TẠO PLAN &amp; AIM → XEM BẢNG TÍNH</div>
          <h1>{displayWorkbook.title}</h1>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Button onClick={() => navigate('/ai' + location.search)}>
            <ArrowLeft size={16} />
            Quay lại Trợ lý AI
          </Button>
          <Button onClick={handleToggleLiveSync}>
            {liveSync ? 'Đóng băng Actual' : 'Bật Live-Sync Actual'}
          </Button>
          <Button disabled={masked || !activeAccountIds.length} onClick={() => { setApplyError(''); setApplyOpen(true); }}>
            Áp dụng sang Ngân sách tháng
          </Button>
          <Button onClick={handleSyncFromLedger}>
            <RefreshCw size={15} />
            Đồng bộ từ Sổ cái
          </Button>
          <Button onClick={() => downloadWorkbookCsv(displayWorkbook, evaluated)}>
            <Download size={15} />
            Xuất Excel (.csv)
          </Button>
          <Button variant="primary" disabled={saving} onClick={handleSave}>
            {saving ? <Calculator size={15} /> : dirty ? <Save size={15} /> : <Check size={15} />}
            {saving ? 'Đang lưu…' : dirty ? 'Lưu bảng tính' : 'Đã đồng bộ'}
          </Button>
        </div>
      </div>

      <Subtabs items={planTabs} />

      <div className="pa-ribbon">
        <div className="pa-ribbon-title">
          <FileSpreadsheet size={20} color="#c83228" />
          <div>
            <strong>Excel &amp; Sheet Financial Workbook</strong>
            <div className="meta muted">{persistedMsg} · Tất cả ô xám/xanh có thể sửa trực tiếp để tính lại công thức &amp; biểu đồ theo thời gian thực.</div>
          </div>
          <Badge tone={liveSync ? 'planned' : 'warning'}>
            {liveSync ? `Actual đồng bộ trực tiếp sổ cái v${store.version}` : 'Đã đóng băng snapshot Actual'}
          </Badge>
          {displayWorkbook.activeGoalPlan && (
            <span className="pa-ribbon-badge">
              <Sparkles size={13} />
              Mục tiêu AI: {displayWorkbook.activeGoalPlan.goalName} ({moneyText(displayWorkbook.activeGoalPlan.targetVnd)})
            </span>
          )}
        </div>
        <div className="pa-ribbon-actions">
          {masked && <Badge tone="warning">Chế độ Riêng tư đang bật (chỉ xem ẩn số)</Badge>}
          <Button onClick={() => navigate('/ai' + location.search)}>
            <Sparkles size={15} />
            Nhờ AI cập nhật kịch bản mới
          </Button>
        </div>
      </div>

      {/* Excel Formula Bar */}
      <div className="pa-formula-bar" aria-label="Thanh công thức Excel">
        <span className="pa-cell-ref">{activeCell?.ref ?? selectedRef}</span>
        <span className="pa-fx-badge">fx</span>
        <span className="pa-fx-expr">
          {activeCell?.formula
            ? `${activeCell.formula}   —   [${activeCell.label}]`
            : activeCell?.label ?? 'Chọn một ô tổng hợp hoặc ô PMT/What-If để xem công thức'}
        </span>
        <span className="pa-fx-val">
          {masked ? '•••••• ₫' : activeCell?.formatted ?? '—'}
        </span>
      </div>

      {/* Sheet Switcher Tabs (Excel Bottom Tabs style placed prominently) */}
      <div className="pa-sheet-tabs" role="tablist" aria-label="Chọn Sheet Plan & Aim">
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
            <Badge>{t.badge}</Badge>
          </button>
        ))}
      </div>

      {/* SHEET 1: FINANCIAL GOALS */}
      {activeSheet === 'goals' && (
        <div className="stack">
          <div className="pa-kpi-strip">
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!C5')}>
              <span>Thu nhập (Mục tiêu vs Thực tế)</span>
              <strong>{moneyText(evaluated.goals.incomeGoal)} / {moneyText(evaluated.goals.incomeActual)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!C6')}>
              <span>Góp Mục tiêu (Plan vs Actual)</span>
              <strong>{moneyText(evaluated.goals.savingsGoal)} / {moneyText(evaluated.goals.savingsActual)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!C7')}>
              <span>Chi tiêu (Hạn mức vs Thực chi)</span>
              <strong>{moneyText(evaluated.goals.expenseGoal)} / {moneyText(evaluated.goals.expenseActual)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('Goals!D8')}>
              <span>Số dư cuối kỳ (Actual)</span>
              <strong>{moneyText(evaluated.goals.endingBalanceActual)}</strong>
            </div>
          </div>

          <div className="pa-grid-wrap">
            <table className="pa-sheet-table">
              <thead>
                <tr>
                  <th className="pa-row-num">#</th>
                  <th>Hạng mục (B)</th>
                  <th className="pa-num-cell">Kế hoạch / Goal (C)</th>
                  <th className="pa-num-cell">Thực tế / Actual (D)</th>
                  <th className="pa-num-cell">Chênh lệch (E)</th>
                  <th className="pa-num-cell">% Thực hiện (F)</th>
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
                  <td className="pa-num-cell">100%</td>
                  <td />
                </tr>

                {(['income', 'savings', 'expense'] as const).map((grp) => (
                  <Fragment key={grp}>
                    <tr className="pa-section-banner">
                      <td className="pa-row-num">—</td>
                      <td colSpan={5}>
                        {grp === 'income'
                          ? 'A. NGUỒN THU NHẬP (INCOME)'
                          : grp === 'savings'
                            ? 'B. QUỸ MỤC TIÊU & DỰ PHÒNG (AIM / SAVINGS)'
                            : 'C. HẠN MỨC CHI TIÊU (EXPENSE BUDGET)'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pa-sheet-tab"
                          style={{ padding: '2px 8px', fontSize: 12 }}
                          onClick={() => addGoalRow(grp)}
                        >
                          <Plus size={13} /> Thêm
                        </button>
                      </td>
                    </tr>
                    {evaluated.goals.itemsWithDiff
                      .filter((it) => it.group === grp)
                      .map((item) => {
                        const globalIdx = workbook.goalsSheet.items.findIndex((x) => x.id === item.id);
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
                              {item.diff >= 0 ? '+' : ''}
                              {moneyText(item.diff)}
                            </td>
                            <td className="pa-num-cell">{item.pctAchieved}%</td>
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

                <tr className="pa-summary-row">
                  <td className="pa-row-num">8</td>
                  <td>Số dư cuối kỳ (Ending Balance = Start + Thu - Chi)</td>
                  <td className="pa-num-cell" onClick={() => setSelectedRef('Goals!C8')}>{moneyText(evaluated.goals.endingBalanceGoal)}</td>
                  <td className="pa-num-cell" onClick={() => setSelectedRef('Goals!D8')}>{moneyText(evaluated.goals.endingBalanceActual)}</td>
                  <td className="pa-num-cell pa-pos">{moneyText(evaluated.goals.endingBalanceActual - evaluated.goals.endingBalanceGoal)}</td>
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
              <span>Thu nhập Năm 1</span>
              <strong>{moneyText(evaluated.fiveYear.years[0]?.revenue ?? 0)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('FiveYear!G15')}>
              <span>Thặng dư ròng Năm 5</span>
              <strong>{moneyText(evaluated.fiveYear.years[4]?.netIncome ?? 0)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('FiveYear!G25')}>
              <span>Tài sản ròng (Net Worth Y5)</span>
              <strong>{moneyText(evaluated.fiveYear.years[4]?.netWorth ?? 0)}</strong>
            </div>
            <div className="pa-kpi-card" onClick={() => setSelectedRef('FiveYear!M13')}>
              <span>Nghĩa vụ trả góp vay (PMT/tháng)</span>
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
                  <td colSpan={6}>1. DỮ LIỆU ĐẦU VÀO THU · CHI · TÀI SẢN · NỢ (CÓ THỂ CHỈNH SỬA TRỰC TIẾP)</td>
                </tr>
                {workbook.fiveYearSheet.items.map((row, idx) => (
                  <tr key={row.id}>
                    <td className="pa-row-num">{idx + 6}</td>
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
                  <td colSpan={6}>2. CHỈ TIÊU TỔNG HỢP CÔNG THỨC (=SUM · P&amp;L · BALANCE SHEET · RATIOS)</td>
                </tr>
                <tr className="pa-summary-row">
                  <td className="pa-row-num">8</td>
                  <td>Tổng Thu nhập (=SUM Revenue)</td>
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
                  <td>Tổng Chi phí (=SUM Expenses)</td>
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
                  <td>Thặng dư ròng sau lãi vay (Net Income)</td>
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
                  <td>Tiền mặt cuối kỳ (Ending Cash Flow)</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td key={y.yearLabel} className="pa-num-cell" onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}22`)}>
                      {moneyText(y.endingCash)}
                    </td>
                  ))}
                </tr>
                <tr className="pa-summary-row">
                  <td className="pa-row-num">25</td>
                  <td>Tài sản ròng (Net Worth = Total Assets − Liabilities)</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td key={y.yearLabel} className="pa-num-cell pa-pos" onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}25`)}>
                      {moneyText(y.netWorth)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="pa-row-num">26</td>
                  <td>Tỷ số Nợ/Tài sản (Debt Ratio) · Tỷ số thanh toán hiện hành</td>
                  {evaluated.fiveYear.years.map((y, i) => (
                    <td key={y.yearLabel} className="pa-num-cell" onClick={() => setSelectedRef(`FiveYear!${['C', 'D', 'E', 'F', 'G'][i]}26`)}>
                      {(y.debtRatio * 100).toFixed(1).replace('.', ',')}% · {y.currentRatio.toFixed(1).replace('.', ',')}x
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Loans PMT Table matching Template 2 */}
          <div className="pa-grid-wrap">
            <table className="pa-sheet-table">
              <thead>
                <tr>
                  <th className="pa-row-num">#</th>
                  <th>Khoản vay / Mục tiêu tài trợ (Loan Schedule)</th>
                  <th className="pa-num-cell">Số tiền vay J (VND)</th>
                  <th className="pa-num-cell">Lãi suất/năm K (%)</th>
                  <th className="pa-num-cell">Số tháng L</th>
                  <th className="pa-num-cell">Trả góp/tháng =ABS(PMT) (M)</th>
                  <th className="pa-num-cell">Tổng trả/năm</th>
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
                  <th>Khoản mục mô phỏng What-If (B)</th>
                  <th className="pa-num-cell">Định mức gốc (D)</th>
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
                  <td colSpan={6}>1. KHOẢN CHI CỐ ĐỊNH NĂM — BẬT/TẮT BẰNG DẤU &quot;X&quot;</td>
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
                  <td colSpan={6}>2. CHI SINH HOẠT BIẾN ĐỔI THÁNG — HỆ SỐ NHÂN % (NHÂN 12 THÁNG)</td>
                </tr>
                {workbook.whatIfSheet.variableItems.map((vr, idx) => (
                  <tr key={vr.id}>
                    <td className="pa-row-num">{30 + idx}</td>
                    <td>{vr.label} (₫/tháng gốc)</td>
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
                  <td colSpan={6}>3. NGUỒN THU NHẬP NĂM — BẬT/TẮT BẰNG DẤU &quot;X&quot;</td>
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
                  <td>Thặng dư tích lũy / năm (Margin = Thu − Chi)</td>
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
          title={`Áp dụng Sheet 1 sang Ngân sách tháng ${targetMonth.split('-').reverse().join('/')}`}
          onClose={applyingBudget ? () => {} : () => setApplyOpen(false)}
        >
          <div className="stack">
            <p className="small muted">
              Đẩy mục tiêu thu nhập ({moneyText(evaluated.goals.incomeGoal)}), mức dành mục tiêu ({moneyText(evaluated.goals.savingsGoal)}) và {applyCategories.length} hạng mục chi từ Sheet 1 sang Ngân sách tháng. Không tạo giao dịch thực tế.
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
                {applyingBudget ? 'Đang áp dụng…' : 'Xác nhận áp dụng ngân sách'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
