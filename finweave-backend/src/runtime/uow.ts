import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { ApiError } from './errors.ts';
export class Tx {
  private client:PoolClient;
  private cachedState: QueryResultRow | undefined;
  constructor(client: PoolClient) { this.client=client; }
  query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []) { if (/UPDATE\s+fw_control\.state/i.test(sql)) this.cachedState = undefined; return this.client.query<T>(sql,values); }
  async one(sql: string, values: unknown[] = []) {
    if (sql === 'SELECT * FROM fw_control.read_state()' && values.length === 0) {
      if (this.cachedState !== undefined) return this.cachedState;
      this.cachedState = (await this.query(sql, values)).rows[0];
      return this.cachedState;
    }
    return (await this.query(sql,values)).rows[0];
  }
  async lock(scope: string) { await this.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[scope]); }
  async context(subject: string, workspace: string|null) { await this.query("SELECT set_config('fw.subject',$1,true),set_config('fw.workspace',$2,true)",[subject,workspace??'']); }
  async now(): Promise<number> { return Number((await this.one('SELECT extract(epoch FROM clock_timestamp())*1000 AS now'))!.now); }
}

/**
 * Runs an optional PostgreSQL sub-query inside a SAVEPOINT so a missing table,
 * role restriction, or cast failure never leaves the outer unitOfWork in 25P02 aborted state.
 */
export async function safeSubquery<T>(
  tx: Tx,
  label: string,
  fn: () => Promise<T>,
  fallback: T,
): Promise<T> {
  const safeLabel = `fw_sp_${String(label || 'sub').replace(/[^a-z0-9_]/gi, '_').slice(0, 40)}`;
  let spCreated = false;
  try {
    await tx.query(`SAVEPOINT ${safeLabel}`);
    spCreated = true;
  } catch {
    spCreated = false;
  }
  try {
    const result = await fn();
    if (spCreated) {
      await tx.query(`RELEASE SAVEPOINT ${safeLabel}`).catch(() => undefined);
    }
    return result;
  } catch {
    if (spCreated) {
      await tx.query(`ROLLBACK TO SAVEPOINT ${safeLabel}`).catch(() => undefined);
      await tx.query(`RELEASE SAVEPOINT ${safeLabel}`).catch(() => undefined);
    }
    return fallback;
  }
}
export interface UnitOfWorkOptions {
  lockTimeout?: string;
  statementTimeout?: string;
}

const PG_DURATION_PATTERN = /^\d+(ms|s|min)$/;

export function validatePgDuration(value: string, fallback: string): string {
  const clean = value.trim();
  if (!PG_DURATION_PATTERN.test(clean)) {
    throw Error(`INVALID_UOW_TIMEOUT:${value}`);
  }
  return clean;
}

export async function unitOfWork<T>(pool: Pool, work: (tx: Tx)=>Promise<T>,repeatableRead=false, options?: UnitOfWorkOptions): Promise<T> {
  const lockTimeout = validatePgDuration(options?.lockTimeout ?? '5s', '5s');
  const statementTimeout = validatePgDuration(options?.statementTimeout ?? '15s', '15s');
  for(let attempt=0;;attempt++) {
    const client=await pool.connect(); let committing=false,broken=false;
    const connectionError=()=>{broken=true;};client.on('error',connectionError);
    try {
      await client.query(repeatableRead?'BEGIN ISOLATION LEVEL REPEATABLE READ':'BEGIN'); await client.query(`SET LOCAL lock_timeout='${lockTimeout}'; SET LOCAL statement_timeout='${statementTimeout}'`);
      const result=await work(new Tx(client)); committing=true; await client.query('COMMIT'); return result;
    } catch(e) {
      await client.query('ROLLBACK').catch(()=>{broken=true;});
      const code=(e as {code?:string}).code;
      // Serialization/deadlock conflicts never committed anything: retry with jittered backoff so a burst of
      // concurrent requests on the same rows (e.g. parallel retries from one session) converges instead of failing.
      if (!committing && ['40001','40P01'].includes(code??'') && attempt<5) { await new Promise(r=>setTimeout(r,(attempt+1)*(10+Math.floor(Math.random()*40)))); continue; }
      if(committing && !['40001','40P01','23514','23505'].includes(code??'')) {broken=true;throw new ApiError('OUTCOME_UNKNOWN',503,'unknown');}
      throw e;
    } finally { client.release(broken);client.removeListener('error',connectionError); }
  }
}
