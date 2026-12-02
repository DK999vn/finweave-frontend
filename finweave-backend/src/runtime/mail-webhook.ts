// Gửi thư qua HTTPS bằng relay Google Apps Script (infra/mail-relay/Code.gs): gói Free của Render chặn cổng SMTP.
// Mỗi thư được ký HMAC-SHA256 bằng MAIL_WEBHOOK_SECRET; relay từ chối chữ ký sai, tin quá 5 phút và tin trùng.
import { createHash, createHmac } from 'node:crypto';
import type { Delivery } from './replay.ts';
import { EmailDeliveryError, emailContent } from './mail.ts';

// Chỉ gửi tới web app Apps Script: cấu hình sai không được đẩy mã xác nhận sang máy chủ lạ.
const RELAY_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
export const MIN_RELAY_SECRET_LENGTH = 32;
export interface WebhookOptions { url?: string; secret?: string; fetch?: typeof fetch; now?: () => number }

export async function sendWebhook(mail: NonNullable<Delivery['mail']>, origin: string, options: WebhookOptions) {
  const url = options.url?.trim() ?? '';
  const secret = options.secret?.trim() ?? '';
  if (!RELAY_URL.test(url) || secret.length < MIN_RELAY_SECRET_LENGTH) {
    throw new EmailDeliveryError('configuration', 'Máy chủ chưa được cấu hình dịch vụ gửi email.');
  }
  const { subject, text } = emailContent(mail, origin);
  // id ổn định theo từng thư: backend thử lại cùng một thư thì relay không gửi hai lần.
  const id = createHash('sha256').update([mail.email, mail.challengeId ?? mail.resetToken ?? mail.noticeId ?? '', subject, text].join('\n')).digest('hex');
  const payload = JSON.stringify({ ts: (options.now ?? Date.now)(), id, to: mail.email, subject, text });
  const signature = createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  type RelayReply = { ok?: unknown; error?: unknown } | null;
  let reply: RelayReply = null;
  try {
    const response = await (options.fetch ?? fetch)(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload, signature }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) reply = (await response.json().catch(() => null)) as RelayReply;
  } catch {
    throw new EmailDeliveryError('network', 'Không kết nối được dịch vụ gửi email. Vui lòng thử lại sau.');
  }
  if (reply?.ok === true) return;
  if (reply?.error === 'quota') throw new EmailDeliveryError('rate_limit', 'Dịch vụ email đang đạt giới hạn gửi. Vui lòng chờ rồi thử lại.');
  if (reply?.error === 'signature' || reply?.error === 'config') {
    throw new EmailDeliveryError('provider_auth', 'Dịch vụ email từ chối cấu hình xác thực của máy chủ. Quản trị viên cần kiểm tra quyền gửi thư.');
  }
  throw new EmailDeliveryError('provider_unavailable', 'Dịch vụ gửi email đang gián đoạn. Vui lòng thử lại sau.');
}
