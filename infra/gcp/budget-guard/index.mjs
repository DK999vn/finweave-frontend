// P1-15: HTTP entrypoint cho Cloud Run / Cloud Functions gen2 nhan Pub/Sub push tu Billing Budget.
import { createServer } from 'node:http';
import { handleBudgetNotification } from './handler.mjs';

const port = Number(process.env.PORT || 8080);

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.byteLength;
      if (size > 65536) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'fw-budget-guard' }));
    return;
  }

  if (req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const result = await handleBudgetNotification(body);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'BUDGET_GUARD_FAILED';
      const status = message.startsWith('INVALID_') || message === 'PAYLOAD_TOO_LARGE' ? 400 : 500;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: message }));
    }
    return;
  }

  res.writeHead(405, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }));
});

server.listen(port, '0.0.0.0', () => {
  console.log(JSON.stringify({ event: 'budget_guard_listening', port }));
});
