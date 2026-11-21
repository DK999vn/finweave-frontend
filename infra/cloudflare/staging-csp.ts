type Statement = {
  bind(...values: string[]): { run(): Promise<{ success?: boolean }> };
};

export type StagingCspDatabase = { prepare(sql: string): Statement };
export type StagingCspContext = { waitUntil(work: Promise<unknown>): void };

const reportLimit = 4096;
const directives = new Set([
  'base-uri', 'connect-src', 'default-src', 'font-src', 'form-action', 'frame-ancestors',
  'frame-src', 'img-src', 'media-src', 'object-src', 'script-src', 'script-src-attr',
  'script-src-elem', 'style-src', 'style-src-attr', 'style-src-elem', 'worker-src',
]);

export async function recordCspObservation(
  db: StagingCspDatabase, kind: 'html' | 'report' | 'probe', detail: string,
) {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const result = await db.prepare(
    'INSERT OR IGNORE INTO csp_observations(day, kind, detail) VALUES (?, ?, ?)',
  ).bind(day, kind, detail).run();
  if (result.success === false) throw new Error('CSP observation write failed');
}

export async function collectCspReport(request: Request, db: StagingCspDatabase): Promise<number> {
  if (!request.body) return 400;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  let payload: { 'csp-report'?: { 'effective-directive'?: string; 'document-uri'?: string }; 'qa-probe'?: boolean };
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > reportLimit) {
        await reader.cancel();
        return 413;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    payload = JSON.parse(text + decoder.decode());
  } catch {
    await reader.cancel().catch(() => {});
    return 400;
  } finally {
    reader.releaseLock();
  }

  const report = payload?.['csp-report'];
  const directive = report?.['effective-directive'] ?? '';
  if (!directives.has(directive)) return 400;
  const document = report?.['document-uri'];
  const source = typeof document === 'string' ? URL.parse(document) : null;
  const probe = payload['qa-probe'] === true || (
    source?.origin === new URL(request.url).origin && source.searchParams.get('qa-csp-report') === '1'
  );
  try {
    await recordCspObservation(db, probe ? 'probe' : 'report', directive);
    return 204;
  } catch {
    return 503;
  }
}
