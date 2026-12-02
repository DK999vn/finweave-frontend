import {transactionHistoryUrl} from '../domain/transaction-history';
import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, CheckCircle2, Sparkles, Tag, BookmarkPlus, Trash2, RotateCcw, Wand2, ScanLine, FileImage } from 'lucide-react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useApp } from '../app/context';
import { useView } from '../app/view';
import { Button, Badge } from '../components/ui';
import { dataMode } from '../services/api';
import { day } from '../domain/selectors';
import { scanScreenshot, saveScreenshot, saveInput, screenshotDateError, fetchLocalOcrStatus, type ScreenshotScan, type ScreenshotRow, type ScreenshotResult } from '../services/screenshots';
import {
  CATEGORY_OPTIONS,
  deleteTagRule,
  extractCounterparty,
  foldText,
  formatDescriptionWithTag,
  loadTagRules,
  matchTagRule,
  resetDefaultTagRules,
  syncTagRulesFromServer,
  upsertTagRule,
  type TagRule,
} from '../domain/tag-rules';
import {
  saveSplitLineItems,
  parseReceiptLineItems,
  type ParsedReceiptLineItem,
} from '../domain/receipt-split';
import { ReceiptLineItemsPanel } from '../components/ReceiptLineItemsPanel';
import './screenshot-import.css';

gsap.registerPlugin(useGSAP);

const errorText = (error: unknown) => {
  const code = (error as any)?.code;
  if(code==='VALIDATION'&&(error as Error).message!==code)return (error as Error).message;
  const messages: Record<string, string> = {
    OCR_UNAVAILABLE: 'Bộ đọc ảnh OCR (Windows OCR / Tesseract / Gemini Vision) chưa sẵn sàng. Hãy chạy ứng dụng qua npm run dev hoặc cấu hình Tesseract/GEMINI_API_KEY trên server.',
    SCREENSHOT_POSSIBLE_DUPLICATE: 'Tài khoản này đã có giao dịch cùng ngày, số tiền và loại thu/chi (nghi trùng chéo giữa hóa đơn và sao kê/biến động số dư). Hãy kiểm tra lại hoặc tích xác nhận bên dưới nếu đây thực sự là hai giao dịch riêng.',
    SCREENSHOT_REVIEW_REQUIRED: 'Thông tin cần kiểm tra trước khi ghi. Hãy sửa các trường thiếu rồi xác nhận.',
    SCREENSHOT_ACCOUNT_MISMATCH: 'Số tài khoản trên ảnh khác với số đã ghi nhận cho tài khoản được chọn. Hãy chọn đúng tài khoản.',
    VERSION_CONFLICT: 'Dữ liệu vừa thay đổi. Đã tải lại; nhấn lưu để thử lại.',
    VALIDATION: 'Kiểm tra số tiền, ngày trong thời gian theo dõi và nội dung giao dịch.',
    PREVIEW_EXPIRED: 'Bản đọc ảnh đã hết hạn sau 24 giờ. Hãy quét lại ảnh.',
  };
  return messages[code] || (error as Error).message;
};

function enrichRowsWithRules(rawRows: ScreenshotRow[], rules: TagRule[]): ScreenshotRow[] {
  return rawRows.map((row) => {
    const match = matchTagRule(row.description, row.kind, rules);
    if (match.rule) {
      return {
        ...row,
        counterparty: match.counterparty,
        category: row.category && row.category !== 'Chưa phân loại' ? row.category : match.rule.category,
        customTag: row.customTag ?? match.rule.customTag,
        matchedRuleId: match.rule.id,
        matchedPattern: match.rule.pattern,
      };
    }
    return {
      ...row,
      counterparty: match.counterparty || extractCounterparty(row.description),
      category: row.category || (row.kind === 'income' ? 'Thu nhập' : 'Chưa phân loại'),
      customTag: row.customTag || '',
      matchedRuleId: undefined,
      matchedPattern: undefined,
    };
  });
}

export function ScreenshotImport() {
  const { store, masked, generation, perform, setFilter, setToast } = useApp();
  const { openAction } = useView();
  const client = useQueryClient();
  const containerRef = useRef<HTMLElement>(null);

  const [account, setAccount] = useState('');
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<'idle'|'scanning'|'saving'>('idle');
  const feedbackRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [scan, setScan] = useState<ScreenshotScan | null>(null);
  const [rows, setRows] = useState<ScreenshotRow[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<ScreenshotResult | null>(null);
  const [image, setImage] = useState('');
  const [possibleDuplicate, setPossibleDuplicate] = useState(false);
  const [confirmSimilar, setConfirmSimilar] = useState(false);
  const [rules, setRules] = useState<TagRule[]>(() => loadTagRules());
  const [newPattern, setNewPattern] = useState('');
  const [newKind, setNewKind] = useState<'any' | 'expense' | 'income'>('any');
  const [newCategory, setNewCategory] = useState<string>('Ăn uống');
  const [newTag, setNewTag] = useState('');
  const [ruleNotice, setRuleNotice] = useState('');
  const [ocrStatus, setOcrStatus] = useState<{ available: boolean; engines: string[] } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [splitItems, setSplitItems] = useState<ParsedReceiptLineItem[]>([]);
  const [splitMode, setSplitMode] = useState(false);

  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const lock = useRef(false);
  const alive = useRef(true);
  const ticket = useRef(0);
  const pending = useRef<{ input: ReturnType<typeof saveInput>; key: string; version: number } | null>(null);

  const accounts = store?.accounts.filter((a) => !a.archived) ?? [];

  useEffect(() => {
    void syncTagRulesFromServer().then((synced) => {
      if (alive.current && synced) setRules(synced);
    });
    void fetchLocalOcrStatus().then((st) => {
      if (alive.current) setOcrStatus(st);
    });
  }, []);

  useEffect(() => {
    if (!busy) {
      setScanStep(0);
      return;
    }
    setScanStep(0);
    const timer = setInterval(() => {
      setScanStep((prev) => (prev + 1) % 4);
    }, 350);
    return () => clearInterval(timer);
  }, [busy]);

  useGSAP(
    () => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (rows.length > 0) {
          gsap.from('.screenshot-row', {
            y: 16,
            autoAlpha: 0,
            duration: 0.35,
            stagger: 0.05,
            ease: 'power2.out',
            clearProps: 'transform,opacity,visibility',
          });
        }
        if (busy) {
          gsap.fromTo(
            '.ocr-scan-beam',
            { yPercent: 0 },
            {
              yPercent: 950,
              duration: 1.4,
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
            },
          );
          gsap.fromTo(
            '.ocr-hud-stage',
            { y: 8, autoAlpha: 0.9 },
            { y: 0, autoAlpha: 1, duration: 0.25, ease: 'power2.out', clearProps: 'transform,opacity,visibility' },
          );
        }
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [rows.length, busy] },
  );

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image);
  }, [image]);

  useEffect(() => {
    ticket.current++;
    controller.current?.abort();
    lock.current = false;
    pending.current = null;
    setScan(null);
    setRows([]);
    setResult(null);
    setImage('');
    setPossibleDuplicate(false);
    setConfirmSimilar(false);
    setError('');
    setBusy(false);
    setActivity('idle');
    setSplitItems([]);
    setSplitMode(false);
  }, [generation]);

  useEffect(() => {
    if (!accounts.some((a) => a.id === account)) setAccount(accounts[0]?.id || '');
  }, [account, accounts]);

  useEffect(() => {
    if(error||result){feedbackRef.current?.scrollIntoView({block:'nearest'});feedbackRef.current?.focus({preventScroll:true});}
  },[error,result]);

  if (!store) return null;
  const scanAccount=accounts.find(a=>a.id===(scan?.accountId||account));
  const earliestDate=scanAccount?.date&&scanAccount.date>store.tracking?scanAccount.date:store.tracking;
  const today=day(store.clock);

  const reset = () => {
    ticket.current++;
    controller.current?.abort();
    pending.current = null;
    setScan(null);
    setRows([]);
    setSelected([]);
    setResult(null);
    setError('');
    setImage('');
    setPossibleDuplicate(false);
    setConfirmSimilar(false);
    setRuleNotice('');
    setActivity('idle');
    setSplitItems([]);
    setSplitMode(false);
  };

  const refresh = () => client.invalidateQueries({ queryKey: ['fw'] });

  const recover = async (e: unknown) => {
    setError(errorText(e));
    const err = e as any;
    if (err?.code === 'SCREENSHOT_POSSIBLE_DUPLICATE') setPossibleDuplicate(true);
    if (err?.status >= 400 && err?.status < 500 && err?.outcome !== 'unknown' && err?.outcome !== 'committed') pending.current = null;
    if (err?.code === 'VERSION_CONFLICT') await refresh();
  };

  const persistBackend = async (currentScan: ScreenshotScan, currentRows: ScreenshotRow[], mode: 'auto' | 'reviewed', signal: AbortSignal) => {
    const input = saveInput(currentScan, currentRows, mode, mode === 'reviewed' && confirmSimilar);
    if (!pending.current) pending.current = { input, key: crypto.randomUUID(), version: store.version };
    const saved = await saveScreenshot(pending.current.input, pending.current.key, pending.current.version, signal);
    if (signal.aborted || !alive.current) return;
    pending.current = null;
    setResult(saved);
    setError('');
    setToast(`Đã lưu ${saved.saved.length} giao dịch, bỏ qua ${saved.duplicates.length} dòng trùng.`);
    await refresh().catch(() => setError('Đã lưu giao dịch. Chưa tải được số liệu mới, hãy tải lại dữ liệu.'));
  };

  const persistPrototype = async (currentScan: ScreenshotScan, currentRows: ScreenshotRow[]) => {
    let workingStore = store;
    const targetAccount = currentScan.accountId || account || accounts[0]?.id || 'bank';

    // Advance demo clock cleanly if any scanned row falls in Nov 2026 (> Oct 31 fixture clock)
    const needsNovAdvance = currentRows.some((r) => r.date > day(workingStore.clock) && r.date <= '2026-11-30');
    if (needsNovAdvance && day(workingStore.clock) < '2026-11-30') {
      workingStore = await perform({
        kind: 'advance',
        data: { date: '2026-11-30' },
        version: workingStore.version,
        key: crypto.randomUUID(),
      });
      setFilter({ period: 'nov', start: undefined, end: undefined });
    }

    const saved: { index: number; eventId: string }[] = [];
    const duplicates: { index: number; eventId: string }[] = [];

    for (const r of currentRows) {
      if (r.kind === 'unknown' || !r.amount || !r.date) continue;
      if (r.date < workingStore.tracking || r.date > day(workingStore.clock)) {
        throw Error(`Ngày ${r.date} ngoài khoảng theo dõi (${workingStore.tracking} – ${day(workingStore.clock)}).`);
      }

      const finalDesc = formatDescriptionWithTag(r.description, r.customTag);
      const existingDup = workingStore.events.find(
        (ev) =>
          ev.posting !== 'reversed' &&
          ev.account === targetAccount &&
          ev.date === r.date &&
          ev.amount === r.amount &&
          ev.kind === r.kind &&
          (foldText(ev.description) === foldText(finalDesc) ||
            (r.reference && ev.reference && ev.reference === r.reference)),
      );

      const crossDup = !existingDup
        ? workingStore.events.find(
            (ev) =>
              ev.posting === 'posted' &&
              !ev.reversal &&
              ev.account === targetAccount &&
              ev.kind === r.kind &&
              ev.amount === r.amount &&
              !saved.some((sRow) => sRow.eventId === ev.id) &&
              (!r.reference || !ev.reference || !r.bank) &&
              Math.abs(Date.parse(ev.date + 'T00:00:00Z') - Date.parse(r.date + 'T00:00:00Z')) <= 86_400_000,
          )
        : undefined;

      if ((existingDup || (crossDup && !r.reference)) && !confirmSimilar) {
        if (crossDup && !existingDup) {
          const err: any = new Error(errorText({ code: 'SCREENSHOT_POSSIBLE_DUPLICATE' }));
          err.code = 'SCREENSHOT_POSSIBLE_DUPLICATE';
          throw err;
        }
        duplicates.push({ index: r.index, eventId: existingDup!.id });
        continue;
      }

      workingStore = await perform({
        kind: 'event',
        data: {
          kind: r.kind,
          account: targetAccount,
          amount: r.amount,
          date: r.date,
          description: finalDesc,
          category: r.category || (r.kind === 'income' ? 'Thu nhập' : 'Chưa phân loại'),
          posting: 'posted',
          reference: r.reference || '',
        },
        version: workingStore.version,
        key: crypto.randomUUID(),
      });

      const created = workingStore.events.at(-1);
      saved.push({ index: r.index, eventId: created?.id || 'TX' });
    }

    if (!alive.current) return;
    setResult({ scanId: currentScan.id, saved, duplicates });
    await refresh();
  };

  const persist = async (currentScan: ScreenshotScan, currentRows: ScreenshotRow[], mode: 'auto' | 'reviewed', signal: AbortSignal) => {
    if (dataMode === 'synthetic_mock') {
      await persistPrototype(currentScan, currentRows);
    } else {
      await persistBackend(currentScan, currentRows, mode, signal);
    }
  };

  const choose = async (file?: File, overrideAccount?: string) => {
    if (!file || lock.current) return;
    reset();
    const targetAcc = overrideAccount || account;
    if (overrideAccount) setAccount(overrideAccount);
    const currentTicket = ticket.current;
    lock.current = true;
    setBusy(true);
    setActivity('scanning');
    const c = new AbortController();
    controller.current = c;
    try {
      setImage(URL.createObjectURL(file));
      const value = await scanScreenshot(targetAcc, file, c.signal, {
        startDate: store.tracking,
        endDate: '2026-11-30',
      });
      if (c.signal.aborted || !alive.current || ticket.current !== currentTicket) return;
      const latestRules = loadTagRules();
      setRules(latestRules);
      const enriched = enrichRowsWithRules(value.rows, latestRules);
      const parsedItems =
        enriched.length === 1
          ? parseReceiptLineItems(value.rawText, Number(enriched[0]?.amount ?? 0))
          : [];
      setScan(value);
      setRows(enriched);
      setSelected(enriched.map((r) => r.index));
      setSplitItems(parsedItems);
      setSplitMode(false);
      if (auto && enriched.every((r) => !r.warnings.length && r.kind !== 'unknown')) {
        setActivity('saving');
        await persist(value, enriched, 'auto', c.signal);
      }
    } catch (e) {
      if (!c.signal.aborted && alive.current && ticket.current === currentTicket) await recover(e);
    } finally {
      if (ticket.current === currentTicket) {
        lock.current = false;
        if (alive.current) {setBusy(false);setActivity('idle');}
      }
    }
  };

  const runSample = async (sample: 'tpbank' | 'zalopay' | 'fujimart') => {
    const path =
      sample === 'tpbank'
        ? '/samples/tpbank-sample.jpg'
        : sample === 'zalopay'
          ? '/samples/zalopay-sample.jpg'
          : '/samples/fujimart-sample.jpg';
    const preferredKind = sample === 'zalopay' ? 'wallet' : 'bank';
    const matchedAcc = accounts.find((a) => a.kind === preferredKind)?.id || accounts[0]?.id || 'bank';
    try {
      const resp = await fetch(path);
      if (!resp.ok) throw Error('Không tìm thấy ảnh mẫu tại ' + path);
      const blob = await resp.blob();
      const file = new File([blob], `${sample}-sample.jpg`, { type: 'image/jpeg' });
      await choose(file, matchedAcc);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const save = async () => {
    if (!scan || lock.current) return;
    const chosen=rows.filter(r=>selected.includes(r.index));
    const invalid=chosen.find(r=>screenshotDateError(r.date,earliestDate,today));
    if(invalid){
      setError('Giao dịch '+(invalid.index+1)+': '+screenshotDateError(invalid.date,earliestDate,today));
      return;
    }
    const currentTicket=ticket.current;
    lock.current = true;
    setBusy(true);
    setError('');
    setActivity('saving');
    const c = new AbortController();
    controller.current = c;
    try {
      if (splitMode && splitItems.length >= 2 && rows[0]) {
        const primary = rows[0];
        const savedSplit = await saveSplitLineItems({
          items: splitItems,
          merchantLabel: primary.description.split(/[·•]/)[0]?.trim() || 'Hóa đơn bán lẻ',
          customTag: primary.customTag,
          accountId: scan.accountId || account || accounts[0]?.id || 'bank',
          date: primary.date || today,
          reference: primary.reference,
          initialVersion: store.version,
          formatDescription: formatDescriptionWithTag,
          perform,
        });
        if (!alive.current) return;
        setResult({ scanId: scan.id, saved: savedSplit, duplicates: [] });
        setToast(`Đã tách và lưu ${savedSplit.length} giao dịch theo từng món.`);
        await refresh().catch(() => {});
      } else {
        await persist(scan, rows.filter((r) => selected.includes(r.index)), 'reviewed', c.signal);
      }
    } catch (e) {
      if (alive.current && ticket.current===currentTicket) await recover(e);
    } finally {
      if(ticket.current===currentTicket){
        lock.current=false;
        if(alive.current){setBusy(false);setActivity('idle');}
      }
    }
  };

  const update = (index: number, key: string, value: string) => {
    if (pending.current) return;
    setRows((old) => old.map((r) => (r.index === index ? { ...r, [key]: value } : r)));
  };

  const learnRuleFromRow = (r: ScreenshotRow) => {
    const pattern = (r.counterparty || extractCounterparty(r.description)).trim();
    if (!pattern) return;
    const updated = upsertTagRule(rules, {
      pattern,
      category: r.category || 'Chưa phân loại',
      customTag: r.customTag || pattern,
      kind: r.kind === 'unknown' ? 'any' : r.kind,
      matchField: 'counterparty',
      autoConfirm: true,
    });
    setRules(updated);
    setRows((prev) => enrichRowsWithRules(prev, updated));
    const msg = `Đã lưu quy tắc: hễ thấy "${pattern}" sẽ tự gắn [${r.category || 'Chưa phân loại'}] #${r.customTag || pattern}.`;
    setRuleNotice(msg);
    setToast(msg);
  };

  const addManualRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPattern.trim()) return;
    const updated = upsertTagRule(rules, {
      pattern: newPattern.trim(),
      category: newCategory,
      customTag: newTag.trim() || newPattern.trim(),
      kind: newKind,
      matchField: 'counterparty',
      autoConfirm: true,
    });
    setRules(updated);
    if (rows.length) setRows((prev) => enrichRowsWithRules(prev, updated));
    setNewPattern('');
    setNewTag('');
    setRuleNotice(`Đã thêm quy tắc tự động cho "${newPattern.trim().toUpperCase()}".`);
  };

  const uncertain = !!pending.current;
  const matchedCount = rows.filter((r) => !!r.matchedRuleId).length;

  return (
    <section ref={containerRef} className="card stack screenshot-import" id="screenshot-import" aria-busy={busy}>
      <div className="card-head">
        <div>
          <div className="eyebrow">QUÉT ẢNH GIAO DỊCH</div>
          <h2>Nhập giao dịch từ ảnh</h2>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {ocrStatus && (
            <Badge tone={ocrStatus.available ? '' : 'warning'}>
              {ocrStatus.available ? 'Sẵn sàng quét ảnh' : 'Chưa sẵn sàng quét ảnh'}
            </Badge>
          )}
          <Badge>{rules.length} quy tắc Auto-Tag</Badge>
          <Camera size={26} />
        </div>
      </div>

      {masked ? (
        <div className="notice">Bật hiển thị nội dung để nhập ảnh giao dịch.</div>
      ) : (
        <>
          {!accounts.length && (
            <div className="notice info stack" role="status" id="screenshot-account-help">
              <strong>Thêm tài khoản tiền để bắt đầu quét ảnh</strong>
              <p>Tạo tài khoản ngân hàng, ví điện tử hoặc tiền mặt để ghi các giao dịch đọc từ ảnh. Số dư đầu kỳ mặc định là 0 đồng, bạn có thể khai báo theo số dư thực tế của mình.</p>
              <Button variant="primary" onClick={() => openAction('account')}>Thêm tài khoản tiền</Button>
            </div>
          )}
          <div className="form-grid">
            <div className="field">
              <label htmlFor="screenshot-account">Ghi vào tài khoản tiền</label>
              <select
                id="screenshot-account"
                value={account}
                disabled={busy || !!scan || !accounts.length}
                aria-describedby={!accounts.length ? 'screenshot-account-help' : undefined}
                onChange={(e) => {
                  setAccount(e.target.value);
                  reset();
                }}
              >
                <option value="" disabled>{accounts.length ? 'Chọn tài khoản' : 'Chưa có tài khoản tiền'}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.kind === 'bank' ? 'Ngân hàng' : a.kind === 'wallet' ? 'Ví điện tử' : 'Tiền mặt'})</option>
                ))}
              </select>
              {!!accounts.length && <Button onClick={() => openAction('account')} disabled={busy || !!scan}>Thêm tài khoản tiền</Button>}
              {accounts.length > 0 && (
                <div className="row" style={{ gap: 6, marginTop: 4 }}>
                  {accounts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`chip ${account === a.id ? 'active' : ''}`}
                      disabled={busy || !!scan}
                      onClick={() => {
                        setAccount(a.id);
                        if (scan) reset();
                      }}
                    >
                      {a.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <label className="screenshot-auto" style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={auto}
                  disabled={busy || !!scan || !accounts.length}
                  onChange={(e) => setAuto(e.target.checked)}
                />
                <span>
                  Tự động lưu nếu đọc sạch 100%
                  <small>Mặc định dừng cho bạn rà soát và lưu quy tắc đối tác.</small>
                </span>
              </label>
            </div>
          </div>

          <div
            className={`ocr-dropzone ${dragOver ? 'drag-active' : ''} ${busy ? 'is-scanning' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy && !scan && account) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (busy || scan || !account) return;
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void choose(dropped);
            }}
          >
            <span className="ocr-corner tl" aria-hidden="true" />
            <span className="ocr-corner tr" aria-hidden="true" />
            <span className="ocr-corner bl" aria-hidden="true" />
            <span className="ocr-corner br" aria-hidden="true" />

            <div className="ocr-dropzone-head">
              <div className="ocr-dropzone-icon" aria-hidden="true">
                {busy ? <ScanLine size={24} /> : <FileImage size={24} />}
              </div>
              <div>
                <strong>{dragOver ? 'Thả ảnh biên lai vào đây để bắt đầu quét' : 'Kéo thả ảnh lịch sử giao dịch hoặc chọn tệp từ thiết bị'}</strong>
                <p className="small muted">
                  Hỗ trợ PNG, JPG, WEBP · Nhận diện đa dòng TPBank / ZaloPay / VCB / MB &amp; tự khớp quy tắc đối tác (VD: NGUYEN DUY LONG).
                </p>
              </div>
            </div>

            <div className="ocr-dropzone-actions row" style={{ flexWrap: 'wrap', gap: 10 }}>
              <Button variant="primary" onClick={() => fileInput.current?.click()} disabled={busy || !account || !!scan}>
                <Upload size={17} /> Chọn ảnh giao dịch
              </Button>
              <Button onClick={() => cameraInput.current?.click()} disabled={busy || !account || !!scan}>
                <Camera size={17} /> Chụp ảnh
              </Button>
              {(scan || image) && (
                <Button disabled={busy || uncertain} onClick={reset}>
                  Quét ảnh khác
                </Button>
              )}
              <div className="ocr-quick-presets row" style={{ gap: 6 }}>
                <span className="meta muted">Biên lai nhanh:</span>
                <button type="button" className="chip" disabled={busy || !!scan || !accounts.length} onClick={() => void runSample('tpbank')}>
                  <Sparkles size={12} /> TPBank
                </button>
                <button type="button" className="chip" disabled={busy || !!scan || !accounts.length} onClick={() => void runSample('zalopay')}>
                  <Sparkles size={12} /> ZaloPay
                </button>
                <button type="button" className="chip" disabled={busy || !!scan || !accounts.length} onClick={() => void runSample('fujimart')}>
                  <Sparkles size={12} /> Hóa đơn FujiMart
                </button>
              </div>
            </div>
          </div>

          <input
            ref={fileInput}
            hidden
            style={{ display: 'none' }}
            className="sr-only"
            aria-label="Tệp ảnh giao dịch"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInput}
            hidden
            style={{ display: 'none' }}
            className="sr-only"
            aria-label="Máy ảnh giao dịch"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = '';
            }}
          />


          {busy && activity==='scanning' && (
            <div role="status" className="ocr-hud-stage stack">
              <div className="ocr-hud-columns">
                {image && (
                  <div className="ocr-preview-frame is-scanning">
                    <img className="screenshot-preview" src={image} alt="Đang quét ảnh giao dịch" />
                    <div className="ocr-scan-grid" aria-hidden="true" />
                    <div className="ocr-scan-beam" aria-hidden="true" />
                  </div>
                )}
                <div className="ocr-pipeline-steps">
                  <div className="row" style={{ gap: 8 }}>
                    <Badge>AI OCR PIPELINE</Badge>
                    <strong className="small">Đang xử lý ảnh đa tầng theo thời gian thực…</strong>
                  </div>
                  {[
                    'Tách bố cục 2 cột XY & Khử nhiễu nền',
                    'Nhận diện ký tự Windows.Media.Ocr / Gemini Vision',
                    'Bóc tách Số tiền · Ngày giờ · Mã GD',
                    'Khớp quy tắc Đối tác & Gắn nhãn #Tag',
                  ].map((label, idx) => {
                    const active = scanStep === idx;
                    const done = scanStep > idx;
                    return (
                      <div key={label} className={`ocr-step-item ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}>
                        <span className="ocr-step-dot" aria-hidden="true" />
                        <span>{idx + 1}. {label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {error && !scan && <div ref={feedbackRef} tabIndex={-1} role="alert" className="notice error">{error}</div>}
          {ruleNotice && <div role="status" className="notice info">{ruleNotice}</div>}


          {scan && (
            <div className="screenshot-columns">
              <div>
                {image && (
                  <div className="ocr-preview-frame" style={{ position: 'relative', overflow: 'hidden' }}>
                    <img className="screenshot-preview" src={image} alt="Ảnh giao dịch vừa chọn" />
                    {busy && <div className="ocr-scan-beam" aria-hidden="true" />}
                  </div>
                )}
                <p className="small muted" style={{ marginTop: 8 }}>
                  Engine: <strong>{scan.engine}</strong> · {scan.language} · Khớp Auto-Tag: <strong>{matchedCount}/{rows.length}</strong>
                </p>
                <details style={{ marginTop: 8 }}>
                  <summary>Văn bản thô đọc từ ảnh</summary>
                  <pre className="screenshot-raw">{scan.rawText}</pre>
                </details>
              </div>

              <div className="stack">
                <div className="row between">
                  <h3>{rows.length} giao dịch tìm thấy</h3>
                  <Badge tone={result ? '' : 'warning'}>{result ? `Đã lưu ${result.saved.length}/${rows.length}` : `Đã tự gắn nhãn ${matchedCount}/${rows.length}`}</Badge>
                </div>

                {rows.map((r, n) => {
                  const cp = r.counterparty || extractCounterparty(r.description);
                  const dateError=screenshotDateError(r.date,earliestDate,today);
                  const rowSaved=result?.saved.some(item=>item.index===r.index);
                  const rowDuplicate=result?.duplicates.some(item=>item.index===r.index);
                  return (
                    <article className="screenshot-row stack" key={r.index}>
                      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                        <label className="row" style={{ gap: 8 }}>
                          <input
                            type="checkbox"
                            aria-label={'Chọn giao dịch ' + (n + 1)}
                            checked={selected.includes(r.index)}
                            disabled={busy || !!result || uncertain}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked ? [...selected, r.index] : selected.filter((x) => x !== r.index),
                              )
                            }
                          />
                          <strong>Giao dịch #{n + 1}</strong>
                          <Badge tone={r.kind === 'income' ? '' : 'warning'}>
                            {r.kind === 'income' ? 'Tiền vào (+)' : r.kind === 'expense' ? 'Tiền ra (-)' : 'Chưa rõ'}
                          </Badge>
                        </label>

                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          {r.matchedPattern && (
                            <Badge>
                              <Wand2 size={12} /> Tự khớp: {r.matchedPattern}
                            </Badge>
                          )}
                          {cp && !result && (
                            <Button
                              type="button"
                              variant="ghost"
                              className="small"
                              disabled={busy || uncertain}
                              onClick={() => learnRuleFromRow(r)}
                              title={`Lưu quy tắc tự động gắn nhãn mỗi khi gặp "${cp}"`}
                            >
                              <BookmarkPlus size={14} /> Lưu quy tắc "{cp.slice(0, 22)}"
                            </Button>
                          )}
                        </div>
                      </div>

                      <p className="small muted">
                        {r.bank || accounts.find((a) => a.id === scan.accountId)?.name || 'Tài khoản'} · TK {r.bankAccount || 'ẩn'} · {r.time || 'Theo ngày'}
                        {cp ? ` · Đối tác: ${cp}` : ''}
                      </p>
                      {result&&<Badge tone={rowSaved?'':rowDuplicate?'warning':'unknown'}>{rowSaved?'Đã lưu':rowDuplicate?'Giao dịch trùng đã bỏ qua':'Chưa chọn lưu'}</Badge>}

                      {!!r.warnings.length && !result && (
                        <ul className="small screenshot-warnings">
                          {r.warnings.map((w) => (
                            <li key={w}>{w.replace('BLOCKED: ', '')}</li>
                          ))}
                        </ul>
                      )}

                      {!result&&dateError&&<p className="notice error">{dateError}</p>}
                      <fieldset disabled={busy || !!result || uncertain} className="screenshot-fields">
                        <legend className="sr-only">Thông tin giao dịch {n + 1}</legend>
                        <div className="field">
                          <label htmlFor={'ss-kind-' + n}>Chiều tiền</label>
                          <select id={'ss-kind-' + n} value={r.kind} onChange={(e) => update(r.index, 'kind', e.target.value)}>
                            <option value="unknown">Chọn thu/chi</option>
                            <option value="expense">Chi tiêu (-)</option>
                            <option value="income">Thu nhập (+)</option>
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor={'ss-amount-' + n}>Số tiền (VND)</label>
                          <input
                            id={'ss-amount-' + n}
                            inputMode="numeric"
                            value={r.amount}
                            onChange={(e) => update(r.index, 'amount', e.target.value.replace(/\D/g, ''))}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={'ss-date-' + n}>Ngày giao dịch</label>
                          <input id={'ss-date-' + n} type="date" value={r.date} onChange={(e) => update(r.index, 'date', e.target.value)} />
                        </div>
                        <div className="field">
                          <label htmlFor={'ss-cat-' + n}>Danh mục</label>
                          <select id={'ss-cat-' + n} value={r.category || 'Chưa phân loại'} onChange={(e) => update(r.index, 'category', e.target.value)}>
                            {CATEGORY_OPTIONS.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor={'ss-tag-' + n}>Nhãn #Tag tùy chỉnh</label>
                          <input
                            id={'ss-tag-' + n}
                            maxLength={32}
                            placeholder="VD: Cafe bạn Long"
                            value={r.customTag || ''}
                            onChange={(e) => update(r.index, 'customTag', e.target.value)}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={'ss-ref-' + n}>Mã giao dịch</label>
                          <input id={'ss-ref-' + n} maxLength={80} value={r.reference} onChange={(e) => update(r.index, 'reference', e.target.value)} />
                        </div>
                        <div className="field wide">
                          <label htmlFor={'ss-desc-' + n}>Nội dung giao dịch</label>
                          <textarea
                            id={'ss-desc-' + n}
                            rows={2}
                            maxLength={500}
                            value={r.description}
                            onChange={(e) => update(r.index, 'description', e.target.value)}
                          />
                        </div>
                      </fieldset>
                    </article>
                  );
                })}

                {splitItems.length >= 2 && rows[0] && (
                  <ReceiptLineItemsPanel
                    items={splitItems}
                    totalVnd={Number(rows[0].amount || 0)}
                    splitMode={splitMode}
                    disabled={busy || !!result || uncertain}
                    onToggleSplitMode={setSplitMode}
                    onChangeItemCategory={(lineNo, category) =>
                      setSplitItems((prev) => prev.map((it) => (it.lineNo === lineNo ? { ...it, category } : it)))
                    }
                  />
                )}

                {(activity==='saving'||error||result)&&(
                  <div ref={feedbackRef} tabIndex={-1} className={error?'notice error':'notice screenshot-success'} role={error?'alert':'status'} aria-live="polite">
                    {activity==='saving'&&<span>Đang lưu {selected.length} giao dịch vào sổ cái…</span>}
                    {error&&<p>{error}</p>}
                    {result&&(
                      <>
                        <CheckCircle2 size={20}/>
                        <p>Đã lưu <strong>{result.saved.length}</strong> giao dịch. Bỏ qua {result.duplicates.length} dòng trùng.</p>
                        <Link className="btn" to={transactionHistoryUrl(store,scan.accountId)}>Xem giao dịch đã ghi</Link>
                        <Button onClick={reset}>Quét ảnh khác</Button>
                      </>
                    )}
                  </div>
                )}
                {!result && (
                  <>
                    <p className="small muted">
                      Mẹo: Sửa Danh mục &amp; Nhãn #Tag rồi bấm <strong>Lưu quy tắc</strong> bên trên dòng giao dịch để lần sau chụp đúng tên người đó hệ thống tự động phân loại.
                    </p>
                    {possibleDuplicate && (
                      <label className="row">
                        <input
                          type="checkbox"
                          checked={confirmSimilar}
                          disabled={busy || uncertain}
                          onChange={(e) => setConfirmSimilar(e.target.checked)}
                        />
                        Tôi đã đối chiếu và xác nhận ghi thêm các giao dịch tương tự
                      </label>
                    )}
                    <Button
                      variant="primary"
                      onClick={() => void save()}
                      disabled={
                        busy ||
                        (possibleDuplicate && !confirmSimilar) ||
                        !selected.length ||
                        rows
                          .filter((r) => selected.includes(r.index))
                          .some((r) => r.kind === 'unknown' || !r.amount || !r.date || !r.description || r.warnings.some((w) => w.startsWith('BLOCKED:')))
                      }
                    >
                      {activity==='saving' ? `Đang lưu ${splitMode && splitItems.length >= 2 ? splitItems.length : selected.length} giao dịch…` : uncertain ? 'Thử lại yêu cầu lưu' : splitMode && splitItems.length >= 2 ? `Xác nhận và tách lưu ${splitItems.length} món` : `Xác nhận và lưu ${selected.length} giao dịch`}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          <details className="rule-manager" style={{ marginTop: 8 }}>
            <summary className="row" style={{ cursor: 'pointer', fontWeight: 600 }}>
              <Tag size={16} /> Quản lý Quy tắc Tự động Gắn nhãn ({rules.length} đối tác / từ khóa)
            </summary>
            <div className="stack" style={{ marginTop: 12 }}>
              <form onSubmit={addManualRule} className="filter-grid">
                <div className="field">
                  <label htmlFor="rule-pattern">Tên đối tác / Từ khóa OCR</label>
                  <input
                    id="rule-pattern"
                    placeholder="VD: NGUYEN DUY LONG"
                    value={newPattern}
                    onChange={(e) => setNewPattern(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rule-kind">Chiều tiền</label>
                  <select id="rule-kind" value={newKind} onChange={(e) => setNewKind(e.target.value as any)}>
                    <option value="any">Thu &amp; Chi</option>
                    <option value="expense">Chỉ Tiền ra</option>
                    <option value="income">Chỉ Tiền vào</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rule-cat">Danh mục áp dụng</label>
                  <select id="rule-cat" value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rule-tag">Nhãn #Tag</label>
                  <input
                    id="rule-tag"
                    placeholder="VD: Ăn trưa nhóm"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                  />
                </div>
                <div className="row" style={{ alignItems: 'flex-end' }}>
                  <Button type="submit" variant="primary"><BookmarkPlus size={15} /> Thêm quy tắc</Button>
                  <Button type="button" variant="ghost" onClick={() => { setRules(resetDefaultTagRules()); setRuleNotice('Đã khôi phục bộ quy tắc mặc định.'); }}>
                    <RotateCcw size={15} /> Khôi phục mặc định
                  </Button>
                </div>
              </form>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Từ khóa / Đối tác</th>
                      <th>Chiều</th>
                      <th>Danh mục</th>
                      <th>Nhãn #Tag</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((rule) => (
                      <tr key={rule.id}>
                        <td><strong>{rule.pattern}</strong></td>
                        <td className="small muted">{rule.kind === 'income' ? 'Tiền vào' : rule.kind === 'expense' ? 'Tiền ra' : 'Cả hai'}</td>
                        <td><Badge>{rule.category}</Badge></td>
                        <td><span className="tag-pill">#{rule.customTag}</span></td>
                        <td className="num">
                          <Button
                            type="button"
                            variant="ghost"
                            aria-label={`Xóa quy tắc ${rule.pattern}`}
                            onClick={() => setRules(deleteTagRule(rules, rule.id))}
                          >
                            <Trash2 size={14} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
