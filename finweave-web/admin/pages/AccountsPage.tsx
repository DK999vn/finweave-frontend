import React, { useState } from 'react';
import { Empty } from '../../src/components/ui';
import { time, StatusBadge } from '../labels';
import type { OpsState } from '../contracts';

interface AccountsPageProps {
  state: OpsState;
}

export function AccountsPage({ state }: AccountsPageProps) {
  const [accountSearch, setAccountSearch] = useState('');

  const filtered = state.accounts.filter(
    a => !accountSearch || a.id === accountSearch || a.workspaceId === accountSearch
  );

  return (
    <section className="card stack">
      <div className="field">
        <label htmlFor="ops-account-id">
          Tìm bằng mã tài khoản SaaS hoặc workspace chính xác
        </label>
        <input
          id="ops-account-id"
          value={accountSearch}
          onChange={e => setAccountSearch(e.target.value.trim())}
          placeholder="SAAS_001 hoặc WORKSPACE_001"
        />
      </div>

      <p className="small muted">
        Chỉ mã định danh và trạng thái hỗ trợ. Không có email, số tài khoản ngân hàng, số dư hoặc giao dịch.
      </p>

      {filtered.map(a => (
        <article className="admin-record" key={a.id}>
          <div className="row between">
            <strong>{a.id}</strong>
            <StatusBadge value={a.status} />
          </div>
          <p className="small muted">Workspace {a.workspaceId}</p>
          {a.devices.map(d => (
            <div className="list-row" key={d.id}>
              <div>
                <strong>{d.id}</strong>
                <p className="small muted">
                  {d.appVersion} · báo trạng thái {time(d.lastSeen)}
                </p>
              </div>
              <StatusBadge value={d.health} />
            </div>
          ))}
        </article>
      ))}

      {accountSearch && !state.accounts.some(a => a.id === accountSearch || a.workspaceId === accountSearch) && (
        <Empty title="Không có mã khớp chính xác" />
      )}
    </section>
  );
}
