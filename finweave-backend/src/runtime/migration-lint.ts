// P9-05 (test-strategy §4.2, data-design §4): Lint SQL migration (bat buoc lock_timeout,
// chan CREATE/DROP INDEX khong CONCURRENTLY, ADD COLUMN NOT NULL khong DEFAULT, ALTER TYPE, LOCK TABLE...).
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export interface MigrationLintViolation {
  file: string;
  rule: string;
  message: string;
}

export interface MigrationLintResult {
  file: string;
  ok: boolean;
  skippedLegacy: boolean;
  violations: MigrationLintViolation[];
}

export interface DirectoryLintResult {
  ok: boolean;
  checkedFiles: number;
  legacySkipped: number;
  violations: MigrationLintViolation[];
}

const DEFAULT_MIN_ENFORCED_ID = 19;

export function stripSqlComments(sql: string): string {
  // Remove single-line -- comments and /* ... */ block comments while keeping dollar/string quotes intact.
  let out = '';
  let i = 0;
  let inSingle = false;
  while (i < sql.length) {
    const ch = sql[i]!;
    const next = sql[i + 1] ?? '';
    if (!inSingle && ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (!inSingle && ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }
    if (ch === "'") {
      if (inSingle && next === "'") {
        out += "''";
        i += 2;
        continue;
      }
      inSingle = !inSingle;
    }
    out += ch;
    i++;
  }
  return out;
}

function parseMigrationNumber(filename: string): number | null {
  const m = /^(\d{3})_[a-z0-9_]+\.sql$/i.exec(filename);
  return m ? Number(m[1]) : null;
}

function collectCreatedTables(normalized: string): Set<string> {
  const tables = new Set<string>();
  const re = /\bCREATE\s+(?:UNLOGGED\s+|TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z0-9_."]+)/gi;
  for (const m of normalized.matchAll(re)) {
    const name = m[1]!.replace(/"/g, '').toLowerCase();
    tables.add(name);
    const shortName = name.includes('.') ? name.split('.').pop()! : name;
    tables.add(shortName);
  }
  return tables;
}

function parseLockTimeoutMs(sql: string): number | null {
  const m = /\bSET\s+(?:LOCAL\s+)?lock_timeout\s*(?:=|\s+TO)\s*'?(\d+)\s*(ms|s|min)?'?/i.exec(sql);
  if (!m) return null;
  const num = Number(m[1]);
  const unit = (m[2] ?? 'ms').toLowerCase();
  if (unit === 's') return num * 1000;
  if (unit === 'min') return num * 60_000;
  return num;
}

export function lintMigrationSql(
  filename: string,
  sql: string,
  opts: { minEnforcedId?: number } = {},
): MigrationLintResult {
  const minEnforcedId = opts.minEnforcedId ?? DEFAULT_MIN_ENFORCED_ID;
  const violations: MigrationLintViolation[] = [];
  const num = parseMigrationNumber(filename);

  if (num === null) {
    violations.push({
      file: filename,
      rule: 'INVALID_MIGRATION_FILENAME',
      message: 'Migration filename must match NNN_snake_case.sql.',
    });
    return { file: filename, ok: false, skippedLegacy: false, violations };
  }

  if (num < minEnforcedId) {
    return { file: filename, ok: true, skippedLegacy: true, violations: [] };
  }

  const allowContract = /--\s*lint-allow:\s*contract-migration/i.test(sql);
  const stripped = stripSqlComments(sql);
  const collapsed = stripped.replace(/\s+/g, ' ').trim();
  const createdTables = collectCreatedTables(collapsed);

  // 1. Must set lock_timeout <= 10s before any DDL statement.
  const lockTimeoutMs = parseLockTimeoutMs(collapsed);
  const firstDdlIdx = collapsed.search(/\b(ALTER|CREATE|DROP|TRUNCATE|LOCK)\b/i);
  const lockStmtIdx = collapsed.search(/\bSET\s+(?:LOCAL\s+)?lock_timeout\b/i);
  if (lockTimeoutMs === null || lockTimeoutMs <= 0 || lockTimeoutMs > 10_000) {
    violations.push({
      file: filename,
      rule: 'MISSING_LOCK_TIMEOUT',
      message: "Migration >= 019 must set lock_timeout (e.g. SET lock_timeout = '5s'; <= 10s).",
    });
  } else if (firstDdlIdx >= 0 && lockStmtIdx > firstDdlIdx) {
    violations.push({
      file: filename,
      rule: 'LOCK_TIMEOUT_AFTER_DDL',
      message: 'SET lock_timeout must appear before the first DDL statement.',
    });
  }

  // 2. CREATE [UNIQUE] INDEX on existing tables must use CONCURRENTLY.
  const createIndexRe =
    /\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!CONCURRENTLY\b)(?:IF\s+NOT\s+EXISTS\s+)?(?:[a-z0-9_."]+\s+)?ON\s+([a-z0-9_."]+)/gi;
  for (const m of collapsed.matchAll(createIndexRe)) {
    const target = m[1]!.replace(/"/g, '').toLowerCase();
    const shortTarget = target.includes('.') ? target.split('.').pop()! : target;
    if (!createdTables.has(target) && !createdTables.has(shortTarget)) {
      violations.push({
        file: filename,
        rule: 'NON_CONCURRENT_INDEX',
        message: `CREATE INDEX on existing table "${target}" must use CONCURRENTLY.`,
      });
    }
  }

  // 3. DROP INDEX on existing tables must use CONCURRENTLY.
  const dropIndexRe = /\bDROP\s+INDEX\s+(?!CONCURRENTLY\b)(?:IF\s+EXISTS\s+)?([a-z0-9_."]+)/gi;
  for (const m of collapsed.matchAll(dropIndexRe)) {
    violations.push({
      file: filename,
      rule: 'NON_CONCURRENT_DROP_INDEX',
      message: `DROP INDEX "${m[1]}" must use CONCURRENTLY.`,
    });
  }

  // 4. ALTER TABLE ... ADD COLUMN ... NOT NULL without DEFAULT locks/rewrites or breaks running N-1 code.
  const statements = collapsed.split(';').map(s => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    if (/\bALTER\s+TABLE\b/i.test(stmt) && /\bADD\s+(?:COLUMN\s+)?/i.test(stmt)) {
      if (/\bNOT\s+NULL\b/i.test(stmt) && !/\bDEFAULT\b/i.test(stmt)) {
        violations.push({
          file: filename,
          rule: 'ADD_COLUMN_NOT_NULL_WITHOUT_DEFAULT',
          message: 'Adding a NOT NULL column without DEFAULT locks/fails on populated tables; add nullable or provide DEFAULT.',
        });
      }
    }

    if (/\bALTER\s+TABLE\b/i.test(stmt) && /\bADD\s+CONSTRAINT\b/i.test(stmt)) {
      if (/\b(CHECK|FOREIGN\s+KEY)\b/i.test(stmt) && !/\bNOT\s+VALID\b/i.test(stmt)) {
        violations.push({
          file: filename,
          rule: 'ADD_CONSTRAINT_WITHOUT_NOT_VALID',
          message: 'CHECK or FOREIGN KEY constraints on existing tables must use NOT VALID first.',
        });
      }
    }

    if (/\bALTER\s+TABLE\b/i.test(stmt) && /\bALTER\s+(?:COLUMN\s+)?[a-z0-9_."]+\s+(?:SET\s+DATA\s+)?TYPE\b/i.test(stmt)) {
      violations.push({
        file: filename,
        rule: 'ALTER_COLUMN_TYPE_LOCK',
        message: 'ALTER COLUMN ... TYPE takes an ACCESS EXCLUSIVE lock; use expand-contract instead.',
      });
    }

    if (/\b(LOCK\s+TABLE|VACUUM\s+FULL|CLUSTER|TRUNCATE)\b/i.test(stmt)) {
      violations.push({
        file: filename,
        rule: 'DANGEROUS_TABLE_LOCK',
        message: 'LOCK TABLE / VACUUM FULL / CLUSTER / TRUNCATE is forbidden in online migrations.',
      });
    }

    if (
      !allowContract &&
      (/\bDROP\s+TABLE\b/i.test(stmt) ||
        /\bALTER\s+TABLE\b[\s\S]*\bDROP\s+COLUMN\b/i.test(stmt) ||
        /\bALTER\s+TABLE\b[\s\S]*\bRENAME\s+(?:COLUMN|TO)\b/i.test(stmt))
    ) {
      violations.push({
        file: filename,
        rule: 'DESTRUCTIVE_CONTRACT_REQUIRES_ALLOW',
        message: 'DROP TABLE / DROP COLUMN / RENAME breaks N-1 compatibility unless marked with "-- lint-allow: contract-migration".',
      });
    }
  }

  return {
    file: filename,
    ok: violations.length === 0,
    skippedLegacy: false,
    violations,
  };
}

export async function lintMigrationDirectory(
  dirPath: string,
  opts: { minEnforcedId?: number } = {},
): Promise<DirectoryLintResult> {
  const entries = (await readdir(dirPath)).filter(name => name.endsWith('.sql')).sort();
  const violations: MigrationLintViolation[] = [];
  let legacySkipped = 0;

  for (const name of entries) {
    const sql = await readFile(resolve(dirPath, name), 'utf8');
    const res = lintMigrationSql(name, sql, opts);
    if (res.skippedLegacy) legacySkipped++;
    violations.push(...res.violations);
  }

  return {
    ok: violations.length === 0,
    checkedFiles: entries.length,
    legacySkipped,
    violations,
  };
}
