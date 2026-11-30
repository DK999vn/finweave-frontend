// HEALTHCHECK của container (P0-02, G-D-03, G-D-04): gọi /health đúng cổng của profile đang chạy,
// không cần curl trong image. Cloud Run không dùng HEALTHCHECK; nó tự probe /health.
import { listenAddress, loadConfig } from './config.ts';

try {
  const { host, port } = listenAddress(await loadConfig());
  const target = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  const response = await fetch(`http://${target}:${port}/health`, { signal: AbortSignal.timeout(4000) });
  process.exit(response.ok ? 0 : 1);
} catch {
  process.exit(1);
}
