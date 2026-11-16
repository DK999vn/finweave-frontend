import { createServer } from 'node:http';
import { Pool } from 'pg';
import { startCluster } from './runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import { hashPassword, seal, token, totp } from '../src/runtime/crypto.ts';

async function main() {
  console.log('========================================================');
  console.log('    FinWeave Real Environment Initialization (Live Demo) ');
  console.log('========================================================\n');

  console.log('[1/4] Starting Real Embedded PostgreSQL Engine...');
  const cluster = await startCluster('demo-live-' + Date.now());
  console.log('  -> Embedded PostgreSQL running at:', cluster.adminUrl);

  const admin = cluster.admin;
  const configs = cluster.configs;

  console.log('[2/4] Seeding Real Accounts, Ledger, & Admin Identity...');

  // 1. Provision Admin Identity
  const adminId = token();
  const adminSeed = Buffer.from('finweave-ops-demo-seed-2026-totp-key-val');
  const adminPassword = 'Synthetic Ops password 2026!';
  const adminEmail = 'operator@ops.test';

  await admin.query(
    'INSERT INTO fw_ops.identities(id,email,password,seed) VALUES($1,$2,$3,$4)',
    [
      adminId,
      adminEmail,
      await hashPassword(adminPassword),
      seal(configs.ops.factorKey!, adminSeed.toString('base64url'), 'totp:' + adminId)
    ]
  );

  // 2. Provision Real User Owner & Workspace
  const ownerId = token();
  const workspaceId = 'ws_demo_2026';
  await admin.query(
    `INSERT INTO fw_auth.identities(id,email,name,password,state) VALUES($1,'user@finweave.vn','Nguyễn Văn An','password_hash','active')`,
    [ownerId]
  );
  await admin.query(
    `INSERT INTO fw_finance.workspaces(id,subject_id,tracking_start) VALUES($1,$2,'2026-01-01')`,
    [workspaceId, ownerId]
  );

  // 3. Provision Real Banking, E-Wallet & Cash Accounts
  const accTPBank = 'acc_tpbank';
  const accZaloPay = 'acc_zalopay';
  const accCash = 'acc_cash';

  await admin.query(
    `INSERT INTO fw_finance.accounts(workspace_id,id,payload) VALUES
     ($1,$2,'{"name":"Tài khoản TPBank Số Dư Chính","kind":"checking","accountNumber":"03847291001","openingDate":"2026-01-01","currency":"VND","archived":false}'),
     ($1,$3,'{"name":"Ví điện tử ZaloPay Tiêu Dùng","kind":"ewallet","accountNumber":"0987654321","openingDate":"2026-01-01","currency":"VND","archived":false}'),
     ($1,$4,'{"name":"Tiền mặt ví cá nhân (Physical Cash)","kind":"cash","openingDate":"2026-01-01","currency":"VND","archived":false}')`,
    [workspaceId, accTPBank, accZaloPay, accCash]
  );

  // 4. Provision Ledger Accounts for Double-Entry Bookkeeping
  await admin.query(
    `INSERT INTO fw_finance.ledger_accounts(workspace_id,id,account_id,purpose) VALUES
     ($1,'asset:acc_tpbank',$2,'asset'),
     ($1,'asset:acc_zalopay',$3,'asset'),
     ($1,'asset:acc_cash',$4,'asset'),
     ($1,'counter:income',NULL,'income'),
     ($1,'counter:food',NULL,'food')`,
    [workspaceId, accTPBank, accZaloPay, accCash]
  );

  // Helper to record balanced posted events within a transaction
  async function recordBalancedEvent(
    eventId: string,
    groupId: string,
    eventPayload: any,
    lines: Array<{ ledger: string; amount: number }>
  ) {
    const client = await admin.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO fw_finance.events(workspace_id,id,version,family,payload) VALUES ($1,$2,0,$2,$3)`,
        [workspaceId, eventId, eventPayload]
      );
      await client.query(
        `INSERT INTO fw_finance.entry_groups(workspace_id,id,event_id,event_version,sealed) VALUES ($1,$2,$3,0,false)`,
        [workspaceId, groupId, eventId]
      );
      for (const [i, l] of lines.entries()) {
        await client.query(
          `INSERT INTO fw_finance.posting_lines(workspace_id,group_id,line_no,ledger_id,signed_amount,currency) VALUES ($1,$2,$3,$4,$5,'VND')`,
          [workspaceId, groupId, i, l.ledger, l.amount]
        );
      }
      await client.query(
        `UPDATE fw_finance.entry_groups SET sealed=true WHERE workspace_id=$1 AND id=$2`,
        [workspaceId, groupId]
      );
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  // 5. Seed Real Initial Transactions
  // Event 1: Nhận lương tháng 11 (+25,000,000 VND vào TPBank)
  await recordBalancedEvent(
    'evt_salary_nov',
    'grp_salary_nov',
    {
      kind: 'income',
      description: 'Nhận lương tháng 11/2026',
      accountId: 'acc_tpbank',
      amount: { value: '25000000', currency: 'VND' },
      posting: 'posted',
      date: '2026-11-05'
    },
    [
      { ledger: 'asset:acc_tpbank', amount: 25000000 },
      { ledger: 'counter:income', amount: -25000000 }
    ]
  );

  // Event 2: Nạp tiền từ TPBank sang Ví ZaloPay (2,000,000 VND)
  await recordBalancedEvent(
    'evt_transfer_zalopay',
    'grp_transfer_zalopay',
    {
      kind: 'transfer',
      description: 'Nạp tiền ví ZaloPay tiêu vặt',
      accountId: 'acc_tpbank',
      toAccountId: 'acc_zalopay',
      amount: { value: '2000000', currency: 'VND' },
      posting: 'posted',
      date: '2026-11-10'
    },
    [
      { ledger: 'asset:acc_zalopay', amount: 2000000 },
      { ledger: 'asset:acc_tpbank', amount: -2000000 }
    ]
  );

  // Event 3: Chi tiêu ăn trưa qua ZaloPay (-45,000 VND)
  await recordBalancedEvent(
    'evt_lunch_nov16',
    'grp_lunch_nov16',
    {
      kind: 'expense',
      description: 'Cơm trưa văn phòng GrabFood',
      accountId: 'acc_zalopay',
      amount: { value: '45000', currency: 'VND' },
      posting: 'posted',
      date: '2026-11-16'
    },
    [
      { ledger: 'counter:food', amount: 45000 },
      { ledger: 'asset:acc_zalopay', amount: -45000 }
    ]
  );

  // Cash Observation: Kiểm đếm tiền mặt thực tế trong ví: 850,000 VND
  await admin.query(
    `INSERT INTO fw_finance.cash_observations(workspace_id,id,account_id,observed,cutoff_version) VALUES
     ($1,'obs_cash_01',$2,850000,0)`,
    [workspaceId, accCash]
  );

  // Ops Release, Sources & Jobs
  await admin.query(
    `INSERT INTO fw_ops.releases(id,version_name,channel,compatibility,test_state) VALUES('release_prod','v2.1 Production','production','real-live','passed')`
  );
  await admin.query(
    `INSERT INTO fw_ops.incidents(id,severity,code,status) VALUES('inc_sjc','info','MARKET_FEED_HEALTHY','resolved')`
  );
  await admin.query(
    `INSERT INTO fw_dispatch.jobs(id,workspace_id,subject_id,profile,domain_id,kind,state,last_error,device_id,device_epoch,consent,auth_epoch,recovery_epoch,attempts) VALUES
     ('job_sync_tpbank',$1,$2,'ingestion','domain_tpbank','receipt','done',NULL,NULL,NULL,NULL,0,0,1),
     ('job_market_sjc',$1,$2,'market','domain_gold','price','running',NULL,NULL,NULL,NULL,0,0,1),
     ('job_ai_advisor',$1,$2,'agent','domain_advisor','agent','queued',NULL,NULL,NULL,NULL,0,0,0)`,
    [workspaceId, ownerId]
  );

  console.log('[3/4] Launching Dual HTTP Backends (User :4310 & Ops :4311)...');
  const userPool = new Pool({ connectionString: configs.user.databaseUrl, max: 8 });
  const opsAuthPool = new Pool({ connectionString: configs.ops.databaseUrl, max: 4 });

  const userApp = await buildApp(configs.user, userPool, { async send() {} });
  const opsApp = await buildApp(configs.ops, opsAuthPool, { async send() {} });

  await userApp.listen({ port: 4310, host: '127.0.0.1' });
  await opsApp.listen({ port: 4311, host: '127.0.0.1' });
  console.log('  -> User Core API:       http://127.0.0.1:4310');
  console.log('  -> Ops Control Plane:   http://127.0.0.1:4311');
  console.log('  -> Prometheus Metrics:  http://127.0.0.1:4311/metrics');

  console.log('[4/4] Launching FinWeave Database Explorer GUI (:4312)...');

  // Interactive Live Database Studio HTTP Server
  const studioServer = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1:4312');
      
      // API: Get current TOTP MFA
      if (url.pathname === '/api/mfa') {
        const step = Math.floor(Date.now() / 30000);
        const code = totp(adminSeed, step);
        const remaining = 30 - (Math.floor(Date.now() / 1000) % 30);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ code, remaining }));
        return;
      }

      // API: Query specific table rows
      if (url.pathname.startsWith('/api/table/')) {
        const tableName = url.pathname.replace('/api/table/', '');
        const allowed: Record<string, string> = {
          'events': 'SELECT * FROM fw_finance.events ORDER BY id DESC LIMIT 50',
          'posting_lines': 'SELECT * FROM fw_finance.posting_lines ORDER BY group_id, line_no LIMIT 50',
          'accounts': 'SELECT * FROM fw_finance.accounts ORDER BY id LIMIT 50',
          'cash_observations': 'SELECT * FROM fw_finance.cash_observations ORDER BY created_at DESC LIMIT 50',
          'entry_groups': 'SELECT * FROM fw_finance.entry_groups ORDER BY id DESC LIMIT 50',
          'jobs': 'SELECT * FROM fw_dispatch.jobs ORDER BY id LIMIT 50',
          'audit': 'SELECT * FROM fw_ops.audit ORDER BY at DESC LIMIT 50',
          'control': 'SELECT * FROM fw_control.state'
        };

        const sql = allowed[tableName];
        if (!sql) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'TABLE_NOT_PERMITTED' }));
          return;
        }

        const data = await admin.query(sql);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ table: tableName, count: data.rowCount, rows: data.rows }));
        return;
      }

      // API: Summary Stats
      if (url.pathname === '/api/stats') {
        const [evts, lines, accs, jobs, audits] = await Promise.all([
          admin.query('SELECT count(*) as c FROM fw_finance.events'),
          admin.query('SELECT count(*) as c, COALESCE(sum(abs(signed_amount))/2, 0) as vol FROM fw_finance.posting_lines'),
          admin.query('SELECT count(*) as c FROM fw_finance.accounts'),
          admin.query('SELECT count(*) as c FROM fw_dispatch.jobs'),
          admin.query('SELECT count(*) as c FROM fw_ops.audit')
        ]);

        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({
          eventsCount: Number(evts.rows[0].c),
          linesCount: Number(lines.rows[0].c),
          totalVolumeVND: Number(lines.rows[0].vol),
          accountsCount: Number(accs.rows[0].c),
          jobsCount: Number(jobs.rows[0].c),
          auditsCount: Number(audits.rows[0].c)
        }));
        return;
      }

      // Serve Visual Database Explorer UI
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>FinWeave PostgreSQL Database Studio · Live Real-time</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    :root {
      --bg: #090d16;
      --card: #111827;
      --border: #1f293d;
      --accent: #10b981;
      --accent-subtle: #064e3b;
      --text: #f3f4f6;
      --muted: #9ca3af;
      --blue: #3b82f6;
      --purple: #8b5cf6;
      --amber: #f59e0b;
      --red: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: var(--bg); color: var(--text); min-height: 100vh; display: flex; flex-direction: column; }
    header { background: #0b1120; border-bottom: 1px solid var(--border); padding: 14px 24px; display: flex; justify-content: space-between; align-items: center; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .badge-live { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; background: rgba(16, 185, 129, 0.15); border: 1px solid var(--accent); color: var(--accent); border-radius: 999px; font-size: 12px; font-weight: 700; }
    .badge-live .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: pulse 1.5s infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(0.85); } }
    .mfa-box { display: flex; align-items: center; gap: 10px; background: rgba(59, 130, 246, 0.1); border: 1px solid var(--blue); padding: 6px 14px; border-radius: 8px; }
    .mfa-code { font-family: monospace; font-size: 18px; font-weight: 800; color: #60a5fa; letter-spacing: 2px; }
    .copy-btn { background: var(--blue); color: #fff; border: none; padding: 4px 10px; border-radius: 5px; font-size: 11px; font-weight: 700; cursor: pointer; }
    .copy-btn:hover { background: #2563eb; }
    .container { display: flex; flex: 1; overflow: hidden; }
    nav { width: 280px; background: #0c1322; border-right: 1px solid var(--border); padding: 16px; display: flex; flex-direction: column; gap: 6px; }
    .nav-label { font-size: 11px; text-transform: uppercase; color: var(--muted); font-weight: 800; margin: 12px 8px 4px; letter-spacing: 1px; }
    .tab-btn { display: flex; justify-content: space-between; align-items: center; width: 100%; text-align: left; padding: 10px 14px; background: transparent; border: 1px solid transparent; color: var(--muted); border-radius: 8px; font-size: 13.5px; font-weight: 600; cursor: pointer; transition: all 0.15s; }
    .tab-btn:hover { background: rgba(255,255,255,0.04); color: var(--text); }
    .tab-btn.active { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.3); color: #34d399; }
    .tab-count { background: #1e293b; padding: 2px 8px; border-radius: 999px; font-size: 11px; }
    main { flex: 1; padding: 24px; overflow-y: auto; display: flex; flex-direction: column; gap: 20px; }
    .stats-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; }
    .stat-card { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 18px; }
    .stat-val { font-size: 22px; font-weight: 800; color: #fff; margin-top: 4px; }
    .stat-title { font-size: 12px; color: var(--muted); font-weight: 600; }
    .table-container { background: var(--card); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.3); }
    .table-header { padding: 14px 20px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; background: rgba(255,255,255,0.02); }
    .table-title { font-size: 15px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; }
    th { background: #0f172a; padding: 10px 16px; color: var(--muted); font-weight: 700; border-bottom: 1px solid var(--border); }
    td { padding: 12px 16px; border-bottom: 1px solid rgba(255,255,255,0.05); color: #e2e8f0; vertical-align: top; }
    tr:hover td { background: rgba(255,255,255,0.02); }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; }
    .pill-green { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .pill-red { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .pill-blue { background: rgba(59, 130, 246, 0.2); color: #60a5fa; }
    .raw-json { font-family: monospace; font-size: 11.5px; color: #cbd5e1; max-width: 450px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .conn-str { background: #090d16; border: 1px solid var(--border); border-radius: 8px; padding: 10px 14px; font-family: monospace; font-size: 12px; color: #a7f3d0; word-break: break-all; }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
      <div>
        <h1 style="font-size:16px; font-weight:800;">FinWeave Live Database Studio</h1>
        <p style="font-size:11.5px; color:var(--muted);">PostgreSQL Embedded Engine · Real-time Double-Entry Ledger</p>
      </div>
    </div>
    <div style="display:flex; align-items:center; gap:14px;">
      <div class="badge-live"><span class="dot"></span> TỰ ĐỘNG LÀM MỚI (2S)</div>
      <div class="mfa-box">
        <span style="font-size:12px; color:var(--muted);">Mã MFA Admin:</span>
        <span class="mfa-code" id="mfa-val">------</span>
        <button class="copy-btn" onclick="copyMfa()">Copy</button>
      </div>
    </div>
  </header>

  <div class="container">
    <nav>
      <div class="nav-label">Sổ cái kế toán & Giao dịch</div>
      <button class="tab-btn active" onclick="switchTable('events', this)">
        <span>📝 Giao dịch người dùng (events)</span>
        <span class="tab-count" id="count-events">0</span>
      </button>
      <button class="tab-btn" onclick="switchTable('posting_lines', this)">
        <span>⚖️ Bút toán kép Nợ/Có (posting_lines)</span>
        <span class="tab-count" id="count-posting_lines">0</span>
      </button>
      <button class="tab-btn" onclick="switchTable('accounts', this)">
        <span>💳 Tài khoản & Ví (accounts)</span>
        <span class="tab-count" id="count-accounts">0</span>
      </button>
      <button class="tab-btn" onclick="switchTable('cash_observations', this)">
        <span>💵 Kiểm đếm tiền mặt (cash)</span>
        <span class="tab-count" id="count-cash_observations">0</span>
      </button>

      <div class="nav-label">Vận hành SRE & Hệ thống</div>
      <button class="tab-btn" onclick="switchTable('jobs', this)">
        <span>⚡ Tác vụ nền (jobs)</span>
        <span class="tab-count" id="count-jobs">0</span>
      </button>
      <button class="tab-btn" onclick="switchTable('audit', this)">
        <span>🛡️ Kiểm toán Admin (audit_journal)</span>
        <span class="tab-count" id="count-audit">0</span>
      </button>
      <button class="tab-btn" onclick="switchTable('control', this)">
        <span>🔒 Khóa hệ thống (control state)</span>
        <span class="tab-count" id="count-control">1</span>
      </button>
    </nav>

    <main>
      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-title">Giao dịch đã xác thực</div>
          <div class="stat-val" id="stat-events">0</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Bút toán kép Balanced (∑Dr=∑Cr)</div>
          <div class="stat-val" id="stat-lines">0</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Tổng luân chuyển hạch toán</div>
          <div class="stat-val" style="color:#10b981;" id="stat-volume">0 đ</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Tài khoản & Ví hoạt động</div>
          <div class="stat-val" id="stat-accounts">0</div>
        </div>
      </div>

      <div class="table-container">
        <div class="table-header">
          <div class="table-title" id="current-title">Bảng: fw_finance.events</div>
          <div style="font-size:12px; color:var(--muted);" id="last-update">Cập nhật: vừa xong</div>
        </div>
        <div style="overflow-x:auto;">
          <table id="data-table">
            <thead><tr id="table-head"><th>Tải dữ liệu...</th></tr></thead>
            <tbody id="table-body"></tbody>
          </table>
        </div>
      </div>

      <div class="table-container" style="padding:16px;">
        <div style="font-size:13px; font-weight:700; margin-bottom:8px; color:#60a5fa;">Chuỗi kết nối trực tiếp (DBeaver / pgAdmin / VS Code):</div>
        <div class="conn-str">${cluster.adminUrl}</div>
      </div>
    </main>
  </div>

  <script>
    let currentTab = 'events';
    const titles = {
      'events': 'Bảng: fw_finance.events (Sự kiện giao dịch tài chính người dùng)',
      'posting_lines': 'Bảng: fw_finance.posting_lines (Bút toán kép Nợ/Có đối ứng chuẩn)',
      'accounts': 'Bảng: fw_finance.accounts (Danh sách tài khoản ngân hàng, ví điện tử, tiền mặt)',
      'cash_observations': 'Bảng: fw_finance.cash_observations (Kiểm đếm tiền mặt ví cá nhân)',
      'jobs': 'Bảng: fw_dispatch.jobs (Hàng đợi tác vụ bất đồng bộ & phân tích AI)',
      'audit': 'Bảng: fw_ops.audit_journal (Nhật ký kiểm toán thao tác quản trị SRE)',
      'control': 'Bảng: fw_control.state (Trạng thái khóa khôi phục và bảo vệ hệ thống)'
    };

    function switchTable(name, btn) {
      currentTab = name;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('current-title').innerText = titles[name];
      loadTableData();
    }

    async function updateMfa() {
      try {
        const res = await fetch('/api/mfa');
        const data = await res.json();
        document.getElementById('mfa-val').innerText = data.code;
      } catch(e) {}
    }

    function copyMfa() {
      const code = document.getElementById('mfa-val').innerText;
      navigator.clipboard.writeText(code);
      alert('Đã copy mã MFA: ' + code);
    }

    async function loadStats() {
      try {
        const res = await fetch('/api/stats');
        const data = await res.json();
        document.getElementById('stat-events').innerText = data.eventsCount;
        document.getElementById('stat-lines').innerText = data.linesCount;
        document.getElementById('stat-volume').innerText = Number(data.totalVolumeVND).toLocaleString('vi-VN') + ' đ';
        document.getElementById('stat-accounts').innerText = data.accountsCount;
        document.getElementById('count-events').innerText = data.eventsCount;
        document.getElementById('count-posting_lines').innerText = data.linesCount;
        document.getElementById('count-accounts').innerText = data.accountsCount;
        document.getElementById('count-jobs').innerText = data.jobsCount;
        document.getElementById('count-audit').innerText = data.auditsCount;
      } catch(e) {}
    }

    async function loadTableData() {
      try {
        const res = await fetch('/api/table/' + currentTab);
        const json = await res.json();
        const rows = json.rows || [];
        const thead = document.getElementById('table-head');
        const tbody = document.getElementById('table-body');
        document.getElementById('last-update').innerText = 'Cập nhật lúc: ' + new Date().toLocaleTimeString();

        if (rows.length === 0) {
          thead.innerHTML = '<th>Thông báo</th>';
          tbody.innerHTML = '<tr><td style="text-align:center; padding:30px; color:var(--muted);">Chưa có dữ liệu trong bảng này. Khi người dùng thực hiện thao tác, dữ liệu sẽ tức thì hiển thị ở đây!</td></tr>';
          return;
        }

        const cols = Object.keys(rows[0]);
        thead.innerHTML = cols.map(c => '<th>' + c + '</th>').join('');
        tbody.innerHTML = rows.map(r => {
          return '<tr>' + cols.map(c => {
            const val = r[c];
            if (val === null || val === undefined) return '<td style="color:var(--muted);">null</td>';
            if (typeof val === 'object') return '<td><div class="raw-json" title="' + JSON.stringify(val).replace(/"/g, '&quot;') + '">' + JSON.stringify(val) + '</div></td>';
            if (c === 'signed_amount') {
              const num = Number(val);
              const color = num > 0 ? 'pill-green' : 'pill-red';
              const sign = num > 0 ? '+' : '';
              return '<td><span class="pill ' + color + '">' + sign + num.toLocaleString('vi-VN') + ' VND</span></td>';
            }
            if (c === 'sealed') {
              return '<td><span class="pill ' + (val ? 'pill-green' : 'pill-red') + '">' + (val ? 'Đã niêm phong' : 'Chưa') + '</span></td>';
            }
            if (c === 'state') {
              const col = val === 'succeeded' ? 'pill-green' : val === 'failed' ? 'pill-red' : 'pill-blue';
              return '<td><span class="pill ' + col + '">' + val + '</span></td>';
            }
            return '<td>' + String(val) + '</td>';
          }).join('') + '</tr>';
        }).join('');
      } catch(e) {}
    }

    setInterval(() => {
      loadStats();
      loadTableData();
      updateMfa();
    }, 2000);

    loadStats();
    loadTableData();
    updateMfa();
  </script>
</body>
</html>`);
    } catch(err) {
      res.writeHead(500);
      res.end('Internal Studio Error');
    }
  });

  await new Promise<void>(resolve => studioServer.listen(4312, '127.0.0.1', resolve));
  console.log('  -> FinWeave Database Studio: http://127.0.0.1:4312');

  const step = Math.floor(Date.now() / 30000);
  const currentMfa = totp(adminSeed, step);

  console.log('\n========================================================');
  console.log('       FINWEAVE REAL LIVE DEMO IS READY!               ');
  console.log('========================================================');
  console.log('  1. Giao diện Database Thực tế: http://127.0.0.1:4312');
  console.log('  2. Cổng Quản trị Admin Portal: http://127.0.0.1:4183/admin/overview');
  console.log('  3. Ứng dụng Người dùng (User):  http://127.0.0.1:5173');
  console.log('--------------------------------------------------------');
  console.log('  Thông tin đăng nhập Admin Portal:');
  console.log('    - Email:    ', adminEmail);
  console.log('    - Password: ', adminPassword);
  console.log('    - Mã MFA:   ', currentMfa, '(tự động làm mới mỗi 30s)');
  console.log('========================================================\n');
  console.log('He thong dang chay truc tiep. Nhan Ctrl + C de dung.');

  // Keep process running
  await new Promise(() => {});
}

main().catch(err => {
  console.error('Fatal Demo Error:', err);
  process.exit(1);
});
