import type { Delivery } from './replay.ts';
import { ApiError } from './errors.ts';

export async function sendEmail(mail: NonNullable<Delivery['mail']>, options: {
  apiKey?: string;
  from?: string;
  origin: string;
  fetch?: typeof fetch;
}) {
  if (!options.apiKey || !options.from) throw new ApiError('SERVICE_UNAVAILABLE', 503);
  const code = mail.code;
  const text = code
    ? `Mã xác thực FinWeave của bạn là ${code}. Mã có hiệu lực trong 5 phút.`
    : `Đặt lại mật khẩu FinWeave tại ${options.origin}/auth/reset?token=${encodeURIComponent(mail.resetToken || '')}`;
  try {
    const response = await (options.fetch ?? fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `finweave-${mail.challengeId ?? mail.resetToken}`,
      },
      body: JSON.stringify({ from: options.from, to: [mail.email], subject: code ? 'Mã xác thực FinWeave' : 'Đặt lại mật khẩu FinWeave', text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('MAIL_REJECTED');
  } catch {
    throw new ApiError('SERVICE_UNAVAILABLE', 503);
  }
}
