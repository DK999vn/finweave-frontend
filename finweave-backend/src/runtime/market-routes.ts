import type { FastifyInstance } from 'fastify';
import { headerValue, matchesEdgeSecret } from './edge-auth.ts';
import type { MarketBoard } from './market-data.ts';

/**
 * J04: một số nguồn giá không trả lời máy chủ (Render) nhưng trả lời cổng Cloudflare. Cổng gửi nguyên dữ liệu gốc về đây,
 * máy chủ tự đọc và kiểm. Chỉ nhận từ cổng (X-FW-Edge-Auth); máy chủ không đặt khóa cổng thì đường này không mở.
 */
export function registerMarketIngest(
  app: FastifyInstance,
  market: { ingest(raw: { btmc?: unknown; vndirect?: unknown }): MarketBoard },
  secrets: readonly string[] | undefined,
): void {
  app.post('/internal/market/sources', { bodyLimit: 512 * 1024 }, async (req, res) => {
    if (!secrets?.length || !matchesEdgeSecret(headerValue(req.headers, 'x-fw-edge-auth'), secrets)) {
      return res.code(404).send({ error: 'NOT_FOUND' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {};
    return market.ingest({ btmc: body.btmc, vndirect: body.vndirect });
  });
}
