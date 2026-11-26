import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

/**
 * Client IP for rate limiting. Behind Cloudflare Tunnel every request arrives from loopback, so the
 * edge gateway forwards the visitor IP in X-FW-Client-IP, authenticated by FW_EDGE_SHARED_SECRET.
 * The header is ignored unless the request comes from loopback and carries the shared secret.
 */
export function clientIp(http: { ip: string; headers: Record<string, string | string[] | undefined> }): string {
  const secret = process.env.FW_EDGE_SHARED_SECRET?.trim() ?? '';
  const loopback = http.ip === '127.0.0.1' || http.ip === '::1' || http.ip === '::ffff:127.0.0.1';
  const header = (name: string) => {
    const v = http.headers[name];
    return (Array.isArray(v) ? v[0] : v ?? '').trim();
  };
  if (secret.length >= 32 && loopback) {
    const given = Buffer.from(header('x-fw-edge-auth'), 'utf8');
    const want = Buffer.from(secret, 'utf8');
    const forwarded = header('x-fw-client-ip');
    if (given.length === want.length && timingSafeEqual(given, want) && isIP(forwarded)) return forwarded;
  }
  return http.ip;
}
/** /24 for IPv4, /64 for IPv6. */
export function ipBucket(http: { ip: string; headers: Record<string, string | string[] | undefined> }): string {
  const ip = clientIp(http);
  return ip.includes('.') ? ip.split('.').slice(0, 3).join('.') : ip.split(':').slice(0, 4).join(':');
}
