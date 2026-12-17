import { readFile,lstat } from 'node:fs/promises';
import { edgeSecrets } from './edge-auth.ts';
export type Profile = 'user'|'ops'|'ingestion'|'market'|'forecast'|'agent'|'retention';
export type RuntimeMode = 'synthetic-local'|'production';
export interface Config { profile: Profile; mode?: RuntimeMode; databaseUrl: string; opsBusinessDatabaseUrl?:string; origin: string; pepper: Buffer; replayKey: Buffer; factorKey?:Buffer; recoveryEpoch:number; local: boolean; /** P1-10: có giá trị thì mọi request trừ /health phải mang X-FW-Edge-Auth khớp một secret. */ edgeSecrets?: string[]; }
// P0-03 (G-02): mã hóa trường nhạy cảm fail closed. Ở production, profile ghi dữ liệu người dùng
// (user, và agent chạy riêng) không khởi động khi thiếu khóa, thay vì âm thầm lưu bản rõ.
export const dataEncryptionProfiles: readonly Profile[] = ['user','agent'];
export function requireDataEncryptionKey(raw: string | undefined): void {
  const key = raw?.trim() ?? '';
  if (!key) throw Error('DATA_ENCRYPTION_KEY_REQUIRED');
  if (!/^[0-9a-f]{64}$/i.test(key) && key.length < 32) throw Error('DATA_ENCRYPTION_KEY_WEAK');
}
export async function loadConfig(): Promise<Config> {
  const allowedEnv=['FW_PROFILE','FW_MODE','FW_SECRET_FILE','FW_MODEL_MANIFEST','FW_BIND_HOST','FW_CORS_ORIGIN','FW_BANK_WEBHOOK_SECRET','FW_DATA_ENCRYPTION_KEY','FW_ENABLE_DEMO_SANDBOX','FW_VIETQR_BANK_BIN','FW_VIETQR_ACCOUNT_NO','FW_EDGE_SHARED_SECRET','FW_EDGE_SHARED_SECRET_PREVIOUS','FW_TURNSTILE_SECRET','FW_AI_DAILY_LIMIT','FW_AI_WEEKLY_LIMIT','FW_AI_UNLIMITED_EMAILS','FW_AI_AGENT','FW_AGENT_DEADLINE_MS','FW_AGENT_REASONING','FW_AGENT_MODEL'];
  if(Object.keys(process.env).some(k=>k.startsWith('FW_')&&!allowedEnv.includes(k)))throw Error('UNKNOWN_RUNTIME_ENVIRONMENT');
  const profile = process.env.FW_PROFILE as Profile;
  if (!['user','ops','ingestion','market','forecast','agent','retention'].includes(profile)) throw Error('FW_PROFILE_REQUIRED');
  const rawMode = process.env.FW_MODE;
  if (rawMode !== 'synthetic-local' && rawMode !== 'production') throw Error('REAL_PROFILE_NOT_ENABLED');
  const mode: RuntimeMode = rawMode;
  const path = process.env.FW_SECRET_FILE;
  if (!path) throw Error('FW_SECRET_FILE_REQUIRED');
  const file=await lstat(path);
  if(!file.isFile()||file.isSymbolicLink()||file.size>16384)throw Error('SECRET_FILE_INVALID');
  const secret = JSON.parse(await readFile(path, 'utf8'));
  const fields=['profile','databaseUrl','opsBusinessDatabaseUrl','origin','pepper','replayKey','factorKey','recoveryEpoch','local'];
  if(!secret||typeof secret!=='object'||Array.isArray(secret)||Object.keys(secret).some(k=>!fields.includes(k)))throw Error('UNKNOWN_SECRET_FIELD');
  if(mode==='synthetic-local'&&secret.local!==true)throw Error('SYNTHETIC_SECRET_REQUIRED');
  if(typeof secret.local!=='boolean')throw Error('SYNTHETIC_SECRET_REQUIRED');
  if(profile!=='ops'&&(secret.factorKey!==undefined||secret.opsBusinessDatabaseUrl!==undefined))throw Error('SECRET_PURPOSE_MISMATCH');
  if(secret.profile!==profile||!Number.isInteger(secret.recoveryEpoch)||secret.recoveryEpoch<0)throw Error('PROFILE_SECRET_MISMATCH');
  const rawCorsOrigin = process.env.FW_CORS_ORIGIN?.trim();
  const url = new URL(secret.databaseUrl);
  const origin = mode === 'production' && rawCorsOrigin ? new URL(rawCorsOrigin) : new URL(secret.origin);
  if(mode==='synthetic-local') {
    if(url.protocol!=='postgresql:'||origin.protocol!=='http:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('LOCAL_CONFIG_INVALID');
    if(profile==='ops'&&(!secret.opsBusinessDatabaseUrl||secret.opsBusinessDatabaseUrl===secret.databaseUrl||new URL(secret.opsBusinessDatabaseUrl).protocol!=='postgresql:'||!['127.0.0.1','localhost'].includes(new URL(secret.opsBusinessDatabaseUrl).hostname)))throw Error('OPS_BUSINESS_POOL_REQUIRED');
    if (!['127.0.0.1','localhost'].includes(url.hostname) || !['127.0.0.1','localhost'].includes(origin.hostname)) throw Error('LOCAL_LOOPBACK_REQUIRED');
  } else {
    if(url.protocol!=='postgresql:'||!url.hostname||!['https:','http:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('PRODUCTION_CONFIG_INVALID');
    if(profile==='ops'&&(!secret.opsBusinessDatabaseUrl||secret.opsBusinessDatabaseUrl===secret.databaseUrl||new URL(secret.opsBusinessDatabaseUrl).protocol!=='postgresql:'))throw Error('OPS_BUSINESS_POOL_REQUIRED');
    if(dataEncryptionProfiles.includes(profile))requireDataEncryptionKey(process.env.FW_DATA_ENCRYPTION_KEY);
    // P1-10: production chỉ nhận request đi qua gateway; thiếu secret thì không khởi động (fail closed).
    if(!edgeSecrets(process.env).length)throw Error('EDGE_SHARED_SECRET_REQUIRED');
  }
  const pepper = Buffer.from(secret.pepper, 'base64url'), replayKey = Buffer.from(secret.replayKey, 'base64url');
  if (pepper.length !== 32 || replayKey.length !== 32 || pepper.equals(replayKey)) throw Error('SEPARATE_256BIT_KEYS_REQUIRED');
  const factorKey=profile==='ops'?Buffer.from(secret.factorKey??'','base64url'):undefined;
  if(profile==='ops'&&(!factorKey||factorKey.length!==32||factorKey.equals(replayKey)||factorKey.equals(pepper)))throw Error('OPS_FACTOR_KEY_REQUIRED');
  return { profile, mode, databaseUrl: secret.databaseUrl, ...(profile==='ops'?{opsBusinessDatabaseUrl:secret.opsBusinessDatabaseUrl}:{}),origin: origin.origin, pepper, replayKey, factorKey,recoveryEpoch:secret.recoveryEpoch,local: secret.local, ...(mode==='production'?{edgeSecrets:edgeSecrets(process.env)}:{}) };
}

// Địa chỉ nghe của process; main.ts và HEALTHCHECK của container dùng chung để không lệch cổng (G-D-04).
export function listenAddress(config: Pick<Config,'mode'|'origin'|'profile'>, env: NodeJS.ProcessEnv = process.env): { host: string; port: number } {
  const origin = new URL(config.origin);
  const host = env.FW_BIND_HOST || (config.mode === 'production' || !['127.0.0.1','localhost'].includes(origin.hostname) ? '0.0.0.0' : '127.0.0.1');
  return { host, port: Number(origin.port || env.PORT || (config.profile === 'ops' ? 4311 : 4310)) };
}
