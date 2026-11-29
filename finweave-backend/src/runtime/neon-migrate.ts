import { Client, Pool } from 'pg';
import { migrateRuntime, RUNTIME_MIGRATION_FILES } from './migrate.ts';
import { validatePgDuration } from './uow.ts';

export const DEFAULT_MIGRATION_LOCK_KEY = 'fw-runtime-migration-ci';
const REQUIRED_SCHEMAS = ['fw_auth', 'fw_control', 'fw_finance', 'fw_dispatch', 'fw_ops'] as const;

export interface MigrationRunResult {
  changed: boolean;
  appliedIds: string[];
  totalMigrations: number;
  elapsedMs: number;
}

export interface SchemaVerifyResult {
  ok: boolean;
  migrationCount: number;
  schemas: string[];
  unbalancedGroups: number;
}

export interface RehearsalResult {
  branchId: string;
  deleted: boolean;
  migration: MigrationRunResult;
  verification: SchemaVerifyResult;
}

export function assertDirectPostgresEndpoint(connectionString: string): URL {
  const raw = connectionString?.trim();
  if (!raw) throw Error('NEON_DIRECT_DATABASE_URL_REQUIRED');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw Error('NEON_DATABASE_URL_INVALID');
  }
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname) {
    throw Error('NEON_DATABASE_URL_INVALID');
  }
  if (/-pooler\./i.test(url.hostname)) {
    throw Error('DIRECT_ENDPOINT_REQUIRED: Neon pooler hostname cannot be used for CI migrations');
  }
  return url;
}

async function listAppliedMigrationIds(pool: Pool): Promise<string[]> {
  try {
    const res = await pool.query('SELECT id FROM fw_runtime_meta.migrations ORDER BY id');
    return res.rows.map(r => String(r.id));
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === '42P01' || code === '3F000') return [];
    throw err;
  }
}

export async function runLockedRuntimeMigration(
  connectionString: string,
  opts: { lockTimeout?: string; statementTimeout?: string; lockKey?: string } = {},
): Promise<MigrationRunResult> {
  assertDirectPostgresEndpoint(connectionString);
  const lockTimeout = validatePgDuration(opts.lockTimeout ?? '5s', '5s');
  const statementTimeout = validatePgDuration(opts.statementTimeout ?? '120s', '120s');
  const lockKey = opts.lockKey ?? DEFAULT_MIGRATION_LOCK_KEY;
  const startedAt = Date.now();

  const lockClient = new Client({ connectionString, connectionTimeoutMillis: 10000 });
  lockClient.on('error', () => {});
  await lockClient.connect();
  let lockHeld = false;

  try {
    await lockClient.query(`SET lock_timeout = '${lockTimeout}'`);
    await lockClient.query(`SET statement_timeout = '${statementTimeout}'`);
    await lockClient.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [lockKey]);
    lockHeld = true;

    const workPool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10000 });
    try {
      const before = new Set(await listAppliedMigrationIds(workPool));
      const changed = await migrateRuntime(workPool, { lockTimeout, statementTimeout });
      const after = await listAppliedMigrationIds(workPool);
      const appliedIds = after.filter(id => !before.has(id));
      return {
        changed,
        appliedIds,
        totalMigrations: after.length,
        elapsedMs: Math.max(0, Date.now() - startedAt),
      };
    } finally {
      await workPool.end().catch(() => {});
    }
  } finally {
    if (lockHeld) {
      await lockClient.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [lockKey]).catch(() => {});
    }
    await lockClient.end().catch(() => {});
  }
}

export async function verifySchemaPostMigration(connectionString: string): Promise<SchemaVerifyResult> {
  assertDirectPostgresEndpoint(connectionString);
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10000 });
  try {
    const migRows = await listAppliedMigrationIds(pool);
    if (migRows.length < RUNTIME_MIGRATION_FILES.length) {
      throw Error(`SCHEMA_VERIFY_MISSING_MIGRATIONS:${migRows.length}/${RUNTIME_MIGRATION_FILES.length}`);
    }
    const schemaRes = await pool.query(
      'SELECT schema_name FROM information_schema.schemata WHERE schema_name = ANY($1) ORDER BY schema_name',
      [Array.from(REQUIRED_SCHEMAS)],
    );
    const schemas = schemaRes.rows.map(r => String(r.schema_name));
    if (schemas.length !== REQUIRED_SCHEMAS.length) {
      throw Error('SCHEMA_VERIFY_MISSING_REQUIRED_SCHEMAS');
    }
    const unbalancedRes = await pool.query(`
      SELECT count(*)::int AS count FROM (
        SELECT p.workspace_id, p.group_id
        FROM fw_finance.posting_lines p
        JOIN fw_finance.entry_groups g
          ON g.workspace_id = p.workspace_id AND g.id = p.group_id
        WHERE g.sealed = true
        GROUP BY p.workspace_id, p.group_id
        HAVING sum(p.signed_amount) <> 0
      ) t
    `);
    const unbalancedGroups = Number(unbalancedRes.rows[0]?.count ?? 0);
    if (unbalancedGroups !== 0) {
      throw Error(`SCHEMA_VERIFY_UNBALANCED_LEDGER:${unbalancedGroups}`);
    }
    return {
      ok: true,
      migrationCount: migRows.length,
      schemas,
      unbalancedGroups,
    };
  } finally {
    await pool.end().catch(() => {});
  }
}

export async function rehearseOnNeonBranch(opts: {
  apiKey: string;
  projectId: string;
  parentBranchId?: string;
  databaseName?: string;
  roleName?: string;
  apiBaseUrl?: string;
  fetchImpl?: typeof fetch;
  migrateFn?: (connStr: string) => Promise<MigrationRunResult>;
  verifyFn?: (connStr: string) => Promise<SchemaVerifyResult>;
}): Promise<RehearsalResult> {
  const apiKey = opts.apiKey?.trim();
  const projectId = opts.projectId?.trim();
  if (!apiKey || !projectId) {
    throw Error('NEON_API_CREDENTIALS_REQUIRED');
  }

  const baseUrl = (opts.apiBaseUrl ?? 'https://console.neon.tech/api/v2').replace(/\/+$/, '');
  const fetchFn = opts.fetchImpl ?? globalThis.fetch;
  const authHeaders = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const branchName = `ci-rehearsal-${Date.now()}`;
  const createRes = await fetchFn(`${baseUrl}/projects/${encodeURIComponent(projectId)}/branches`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      endpoints: [{ type: 'read_write' }],
      branch: {
        name: branchName,
        ...(opts.parentBranchId ? { parent_id: opts.parentBranchId } : {}),
      },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!createRes.ok) {
    throw Error(`NEON_BRANCH_CREATE_FAILED:${createRes.status}`);
  }

  const created = (await createRes.json()) as {
    branch?: { id?: string };
    connection_uris?: Array<{ connection_uri?: string; connection_parameters?: { pooler?: boolean } }>;
  };
  const branchId = created.branch?.id;
  if (!branchId) {
    throw Error('NEON_BRANCH_ID_MISSING');
  }

  let deleted = false;
  try {
    let connUri = created.connection_uris?.find(u => u.connection_uri && !/-pooler\./i.test(u.connection_uri))
      ?.connection_uri;

    if (!connUri) {
      const dbName = encodeURIComponent(opts.databaseName ?? 'neondb');
      const roleName = encodeURIComponent(opts.roleName ?? 'neondb_owner');
      const uriRes = await fetchFn(
        `${baseUrl}/projects/${encodeURIComponent(projectId)}/connection_uri?branch_id=${encodeURIComponent(branchId)}&database_name=${dbName}&role_name=${roleName}&pooled=false`,
        {
          method: 'GET',
          headers: authHeaders,
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!uriRes.ok) {
        throw Error(`NEON_BRANCH_URI_FAILED:${uriRes.status}`);
      }
      const uriJson = (await uriRes.json()) as { uri?: string };
      connUri = uriJson.uri;
    }

    if (!connUri) {
      throw Error('NEON_BRANCH_DIRECT_URI_MISSING');
    }

    assertDirectPostgresEndpoint(connUri);
    const migrateFn = opts.migrateFn ?? (uri => runLockedRuntimeMigration(uri));
    const verifyFn = opts.verifyFn ?? (uri => verifySchemaPostMigration(uri));

    const migration = await migrateFn(connUri);
    const verification = await verifyFn(connUri);

    return {
      branchId,
      deleted: true,
      migration,
      verification,
    };
  } finally {
    try {
      const delRes = await fetchFn(
        `${baseUrl}/projects/${encodeURIComponent(projectId)}/branches/${encodeURIComponent(branchId)}`,
        {
          method: 'DELETE',
          headers: authHeaders,
          signal: AbortSignal.timeout(30_000),
        },
      );
      deleted = delRes.ok;
    } catch {
      deleted = false;
    }
    if (!deleted) {
      console.error(JSON.stringify({ event: 'NEON_BRANCH_CLEANUP_FAILED', branchId }));
    }
  }
}
