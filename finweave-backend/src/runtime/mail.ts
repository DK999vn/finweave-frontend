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

const securityFooter=(origin:string)=>`\n\nKhông phải bạn? Bấm "Không phải tôi" để đặt lại mật khẩu và đăng xuất mọi thiết bị: ${origin}/auth/forgot\nBạn cũng có thể tự mở FinWeave → Tôi → Thiết bị đăng nhập. FinWeave chỉ dùng tên miền chính thức finweave.pages.dev và không bao giờ hỏi mật khẩu hay mã qua điện thoại.`;

export function emailContent(mail:NonNullable<Delivery['mail']>,origin:string){
  // FR-AUTH-04: email đã có tài khoản thì thư nói rõ, kèm link đăng nhập và đặt lại mật khẩu.
  if(mail.notice==='account_exists')return {subject:'Bạn đã có tài khoản FinWeave',text:`Có người (có thể là bạn) vừa dùng email này để đăng ký FinWeave. Email này đã có tài khoản.\n\nĐăng nhập: ${origin}/auth/login\nQuên mật khẩu: ${origin}/auth/forgot`+securityFooter(origin)};
  // FR-AUTH-12: đặt lại mật khẩu.
  if(mail.notice==='password_reset')return {subject:'Mật khẩu FinWeave vừa được đặt lại',text:'Mật khẩu tài khoản FinWeave của bạn vừa được đặt lại và mọi phiên đăng nhập cũ đã bị đăng xuất. Trong 24 giờ tới, thêm passkey và tạo lại mã khôi phục sẽ tạm khóa để bảo vệ bạn.'+securityFooter(origin)};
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
        'Idempotency-Key': `finweave-${mail.notice ? mail.notice + '-' : ''}${mail.challengeId ?? mail.resetToken ?? mail.noticeId}`,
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
