// R2 (UAT 25/12): dòng nhập từ CSV ghi danh mục "uncategorized", nên Tổng quan báo 0 khoản chưa phân loại dù có 2 khoản.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readableCategories } from '../src/runtime/category.ts';
import { rowFingerprint } from '../src/runtime/imports.ts';
import { eventProjection } from '../src/runtime/finance-store.ts';
import { jcs, sha } from '../src/runtime/crypto.ts';

test('dòng cũ trong sổ được đọc ra là "Chưa phân loại", danh mục khác giữ nguyên', () => {
  const facts = readableCategories({ events: [{ payload: { category: 'uncategorized' } }, { payload: { category: 'Ăn uống' } }, { payload: { category: null } }] });
  assert.deepEqual(facts.events!.map(e => e.payload.category), ['Chưa phân loại', 'Ăn uống', null]);
  assert.deepEqual(readableCategories({}), {});
});

test('chi tiết một giao dịch cũ cũng hiện "Chưa phân loại"', async () => {
  const emptyDb = { one: async () => null, query: async () => ({ rows: [] }) } as any;
  const payload = { kind: 'expense', amount: { value: '1', currency: 'VND' }, date: '2026-12-01', accountId: 'a', category: 'uncategorized', posting: 'posted', reconciliation: 'clear' };
  assert.equal((await eventProjection(emptyDb, { id: 'e', version: 0, workspace_id: 'w', payload })).category, 'Chưa phân loại');
});

test('file đã nhập trước khi sửa, nhập lại vẫn bị nhận ra là trùng', () => {
  const row = { kind: 'expense', amount: { value: '250000', currency: 'VND' }, date: '2026-12-01', accountId: 'a', description: 'Tiền điện', posting: 'posted', reference: 'UAT-001' };
  assert.equal(rowFingerprint({ ...row, category: 'Chưa phân loại' }, {}), sha(jcs({ ...row, category: 'uncategorized' })));
  assert.equal(rowFingerprint(null, { date: 'x' }), sha(jcs({ date: 'x' })));
});
