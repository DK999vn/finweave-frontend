import type { Delivery } from './replay.ts';
import { ApiError } from './errors.ts';

export class EmailDeliveryError extends ApiError {
  reason: string;
  constructor(reason: string, message: string) {
    super('SERVICE_UNAVAILABLE', 503);
    this.reason = reason;
    this.message = message;
  }
}

export function emailContent(mail:NonNullable<Delivery['mail']>,origin:string){
  return {
    subject:mail.code?'Mã xác thực FinWeave':'Đặt lại mật khẩu FinWeave',
    text:mail.code
      ?`Mã xác thực FinWeave của bạn là ${mail.code}. Mã có hiệu lực trong 10 phút. FinWeave không bao giờ hỏi mã này qua điện thoại.`
      :`Đặt lại mật khẩu FinWeave tại ${origin}/auth/reset?token=${encodeURIComponent(mail.resetToken||'')}`,
  };
}

export async function sendEmail(mail: NonNullable<Delivery['mail']>, options: {
  provider?: 'resend'|'gmail';
  gmail?: import('./gmail.ts').GmailOptions;
  apiKey?: string;
  from?: string;
  origin: string;
  fetch?: typeof fetch;
}) {
  if(options.provider==='gmail'){
    const {sendGmail}=await import('./gmail.ts');
    return sendGmail(mail,options.origin,options.gmail??{});
  }
  if (!options.apiKey || !options.from) throw new EmailDeliveryError('configuration', 'Máy chủ chưa được cấu hình dịch vụ gửi email.');
  try {
    const response = await (options.fetch ?? fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `finweave-${mail.challengeId ?? mail.resetToken}`,
      },
      body: JSON.stringify({ from: options.from, to: [mail.email], ...emailContent(mail,options.origin) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as {message?: string};
      const message = typeof body.message === 'string' ? body.message : '';
      if (response.status === 403 && /only send testing emails/i.test(message)) {
        throw new EmailDeliveryError('restricted_recipient', 'Dịch vụ email đang dùng miền thử nghiệm Resend, nên chưa thể gửi tới địa chỉ này. Cần cấu hình tên miền gửi đã xác minh.');
      }
      if (response.status === 403 && /domain.*not verified|verify a domain/i.test(message)) {
        throw new EmailDeliveryError('unverified_sender', 'Tên miền gửi email chưa được xác minh. Quản trị viên cần hoàn tất cấu hình dịch vụ email.');
      }
      if ([401, 403].includes(response.status)) {
        throw new EmailDeliveryError('provider_auth', 'Dịch vụ email từ chối cấu hình xác thực của máy chủ. Quản trị viên cần kiểm tra quyền gửi thư.');
      }
      if (response.status === 429) {
        throw new EmailDeliveryError('rate_limit', 'Dịch vụ email đang đạt giới hạn gửi. Vui lòng chờ rồi thử lại.');
      }
      throw new EmailDeliveryError('provider_unavailable', 'Dịch vụ gửi email đang gián đoạn. Vui lòng thử lại sau.');
    }
  } catch (error) {
    if (error instanceof EmailDeliveryError) throw error;
    throw new EmailDeliveryError('network', 'Không kết nối được dịch vụ gửi email. Vui lòng thử lại sau.');
  }
}
