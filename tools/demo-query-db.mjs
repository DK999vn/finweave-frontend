#!/usr/bin/env node
/**
 * FinWeave Live Database Inspector for Technical Demos:
 * Connects directly to Neon Cloud PostgreSQL and prints live business ledger state.
 *
 * Usage:
 *   node tools/demo-query-db.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = resolve(root, 'finweave-backend');
const { Pool } = createRequire(resolve(backendDir, 'package.json'))('pg');

const secretPath = resolve(root, '.local', 'docker-user-secret.json');
let databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && existsSync(secretPath)) {
  const secret = JSON.parse(readFileSync(secretPath, 'utf8'));
  databaseUrl = secret.databaseUrl;
}

if (!databaseUrl) {
  console.error('ERROR: No database URL found.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: databaseUrl,
  connectionTimeoutMillis: 10000,
});

try {
  console.log('\n========================================================================================');
  console.log('       FINWEAVE PRODUCTION DATABASE LIVE INSPECTOR (NEON POSTGRESQL 16)         ');
  console.log('========================================================================================\n');

  // 1. Identities
  const users = await pool.query('SELECT id, email, name, state, created_at FROM fw_auth.identities ORDER BY created_at ASC');
  console.log(`[1] USERS / IDENTITIES (fw_auth.identities - ${users.rowCount} users):`);
  console.table(users.rows);

  // 2. Workspaces
  const ws = await pool.query('SELECT * FROM fw_finance.workspaces LIMIT 5');
  console.log(`\n[2] FINANCIAL WORKSPACES (fw_finance.workspaces - ${ws.rowCount} rows):`);
  console.table(ws.rows);

  // 3. Financial Accounts
  const acc = await pool.query('SELECT workspace_id, id, payload->>\'name\' as name, payload->>\'kind\' as kind, payload->>\'currency\' as currency FROM fw_finance.accounts ORDER BY id ASC');
  console.log(`\n[3] FINANCIAL ACCOUNTS (fw_finance.accounts - ${acc.rowCount} accounts):`);
  console.table(acc.rows);

  // 4. Assistant Conversations & Messages
  const conv = await pool.query('SELECT workspace_id, id, payload->>\'title\' as title, payload->>\'createdAt\' as created_at FROM fw_assistant.conversations ORDER BY id DESC LIMIT 5');
  console.log(`\n[4] AI CONVERSATIONS (fw_assistant.conversations - recent ${conv.rowCount} rows):`);
  console.table(conv.rows);

  const msgs = await pool.query('SELECT id, conversation_id, payload->>\'sender\' as sender, LEFT(payload->>\'prompt\', 35) as prompt_summary, LEFT(payload->>\'text\', 45) as ai_reply_summary, payload->>\'time\' as time FROM fw_assistant.messages ORDER BY id DESC LIMIT 5');
  console.log(`\n[5] AI AUDIT TRAIL (fw_assistant.messages - recent ${msgs.rowCount} messages):`);
  console.table(msgs.rows);

  // 5. System State & Migrations
  const mig = await pool.query('SELECT epoch, locked, maintenance FROM fw_control.state');
  const migCount = await pool.query('SELECT count(*) FROM fw_runtime_meta.migrations');
  console.log('\n[6] CONTROL PLANE STATE (fw_control.state):');
  console.log(`   Recovery Epoch: ${mig.rows[0]?.epoch} | Locked: ${mig.rows[0]?.locked} | Maintenance: ${mig.rows[0]?.maintenance} | Applied Migrations: ${migCount.rows[0]?.count}/12`);

  console.log('\n========================================================================================\n');
} finally {
  await pool.end();
}
