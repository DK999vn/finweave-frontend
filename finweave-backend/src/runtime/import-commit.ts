import type { Tx } from './uow.ts';
import type { Actor } from './identity.ts';
import { token } from './crypto.ts';
import { posting } from '../engine/posting.ts';

/**
 * Ghi các dòng đã chọn ngay trong transaction xác nhận, cho bản chạy một tiến trình (Render): quyền CSDL của web không được
 * nhận job (readiness.ts bắt buộc tách quyền), nên job nhập file sẽ nằm chờ mãi. Kết quả giống fw_business.process_import:
 * dòng hợp lệ thành giao dịch, dòng sai hoặc đã có thành việc cần xem; lỗi một dòng thì không ghi dòng nào.
 */
export async function commitImport(tx: Tx, a: Actor, w: any, account: any, rows: any[]) {
  const ready = rows.filter((r) => r.normalized), refs = ready.map((r) => r.normalized.reference).filter(Boolean);
  const byFingerprint = new Map((await tx.query('SELECT fingerprint,event_id FROM fw_business.import_dedupe WHERE workspace_id=$1 AND account_id=$2 AND fingerprint=ANY($3::text[])', [w.id, account.id, ready.map((r) => r.fingerprint)])).rows.map((r) => [r.fingerprint, r.event_id]));
  const byReference = new Map((await tx.query("SELECT DISTINCT ON (payload->>'reference') payload->>'reference' AS reference,id FROM fw_finance.event_heads WHERE workspace_id=$1 AND payload->>'accountId'=$2 AND payload->>'reference'=ANY($3::text[]) ORDER BY payload->>'reference',id", [w.id, account.id, refs])).rows.map((r) => [r.reference, r.id]));
  const at = new Date(a.now).toISOString(), events: any[] = [], groups: any[] = [], lines: any[] = [], history: any[] = [], reviews: any[] = [], prints: any[] = [];
  for (const row of rows) {
    const existing = row.normalized ? byFingerprint.get(row.fingerprint) ?? byReference.get(row.normalized.reference) ?? null : null;
    if (!row.normalized || existing) {
      reviews.push({ id: token(), payload: { type: row.normalized ? 'duplicate' : 'invalid', title: row.normalized ? 'Dòng trong file sao kê trùng với khoản đã có' : 'Dòng trong file sao kê chưa nhập được', status: 'open', eventId: existing, holdingId: null, accountId: account.id, variance: null, observed: null, rawEvidenceId: row.rawEvidenceId } });
      continue;
    }
    const id = token(), group = token(), payload = { ...row.normalized, reconciliation: 'clear', evidenceIds: [row.rawEvidenceId] }, entries = posting(payload), past = token();
    byFingerprint.set(row.fingerprint, id);
    events.push({ id, payload }); groups.push({ id: group, event_id: id }); prints.push({ fingerprint: row.fingerprint, event_id: id });
    entries.forEach((line, line_no) => lines.push({ group_id: group, line_no, ledger: line.ledger, amount: line.amount }));
    history.push({ id: past, object_id: id, payload: { id: past, at, action: 'import', reason: null, actorId: a.identity.id, version: 0, evidenceIds: [row.rawEvidenceId] } });
  }
  // Ghi theo tập, không theo từng dòng: file 100 dòng vẫn chỉ vài câu lệnh.
  const put = (sql: string, items: any[]) => items.length ? tx.query(sql, [w.id, JSON.stringify(items)]) : null;
  await put('INSERT INTO fw_finance.events SELECT $1,x.id,0,x.id,x.payload FROM jsonb_to_recordset($2::jsonb) AS x(id text,payload jsonb)', events);
  await put("INSERT INTO fw_finance.ledger_accounts SELECT DISTINCT $1,x.ledger,NULL,substr(x.ledger,9) FROM jsonb_to_recordset($2::jsonb) AS x(ledger text) WHERE x.ledger LIKE 'counter:%' ON CONFLICT DO NOTHING", lines);
  await put('INSERT INTO fw_finance.entry_groups(workspace_id,id,event_id,event_version) SELECT $1,x.id,x.event_id,0 FROM jsonb_to_recordset($2::jsonb) AS x(id text,event_id text)', groups);
  await put("INSERT INTO fw_finance.posting_lines SELECT $1,x.group_id,x.line_no,x.ledger,x.amount::numeric,'VND' FROM jsonb_to_recordset($2::jsonb) AS x(group_id text,line_no integer,ledger text,amount text)", lines);
  if (groups.length) await tx.query('UPDATE fw_finance.entry_groups SET sealed=true WHERE workspace_id=$1 AND id=ANY($2::text[])', [w.id, groups.map((g) => g.id)]);
  await put('INSERT INTO fw_finance.history SELECT $1,x.id,x.object_id,x.payload FROM jsonb_to_recordset($2::jsonb) AS x(id text,object_id text,payload jsonb)', history);
  await put('INSERT INTO fw_finance.reviews(workspace_id,id,payload) SELECT $1,x.id,x.payload FROM jsonb_to_recordset($2::jsonb) AS x(id text,payload jsonb)', reviews);
  if (prints.length) await tx.query('INSERT INTO fw_business.import_dedupe SELECT $1,$2,x.fingerprint,x.event_id FROM jsonb_to_recordset($3::jsonb) AS x(fingerprint text,event_id text)', [w.id, account.id, JSON.stringify(prints)]);
  if (events.length) await tx.query('UPDATE fw_finance.accounts SET version=version+1 WHERE workspace_id=$1 AND id=$2', [w.id, account.id]);
  await tx.query('UPDATE fw_finance.workspaces SET version=version+1 WHERE id=$1', [w.id]);
  return { committedEventIds: events.map((e) => e.id), reviewCaseIds: reviews.map((r) => r.id), version: w.version + 1 };
}
