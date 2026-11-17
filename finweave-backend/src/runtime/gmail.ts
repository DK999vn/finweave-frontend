import nodemailer from 'nodemailer';
import {createHash} from 'node:crypto';
import type {Delivery} from './replay.ts';
import {EmailDeliveryError, emailContent} from './mail.ts';

type Message = {from:{name:string;address:string};to:string;subject:string;text:string;messageId:string};
export interface GmailTransport {
  sendMail(message:Message):Promise<{accepted:unknown[];rejected:unknown[]}>;
  close():void;
}
export interface GmailOptions {user?:string;appPassword?:string;transport?:GmailTransport}

export async function sendGmail(mail:NonNullable<Delivery['mail']>,origin:string,options:GmailOptions){
  const user=options.user?.trim().toLowerCase();
  const appPassword=options.appPassword?.replace(/\s/g,'');
  if(!user||!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(user)||!appPassword||appPassword.length!==16){
    throw new EmailDeliveryError('configuration','Máy chủ chưa được cấu hình Gmail và mật khẩu ứng dụng hợp lệ.');
  }
  const transport=options.transport??nodemailer.createTransport({
    host:'smtp.gmail.com',port:465,secure:true,
    auth:{user,pass:appPassword},
    connectionTimeout:5000,greetingTimeout:5000,socketTimeout:10000,
  });
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const result=await Promise.race([
      transport.sendMail({
        from:{name:'FinWeave Security',address:user},to:mail.email,...emailContent(mail,origin),
        messageId:`<${createHash('sha256').update(mail.challengeId??mail.resetToken??mail.email).digest('hex')}@${user.split('@')[1]}>`,
      }),
      new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>reject(new Error('SMTP_TIMEOUT')),15000);}),
    ]);
    if(!result.accepted.some(address=>typeof address==='string'&&address.toLowerCase()===mail.email.toLowerCase())){
      throw new EmailDeliveryError('recipient_rejected','Gmail chưa chấp nhận địa chỉ nhận email xác thực. Vui lòng kiểm tra địa chỉ email.');
    }
  }catch(error){
    if(error instanceof EmailDeliveryError)throw error;
    if((error as {code?:string})?.code==='EAUTH'){
      throw new EmailDeliveryError('provider_auth','Gmail từ chối xác thực. Quản trị viên cần kiểm tra mật khẩu ứng dụng của hộp thư gửi.');
    }
    throw new EmailDeliveryError('network','Chưa gửi được email qua Gmail. Vui lòng thử lại sau.');
  }finally{
    clearTimeout(timer);
    transport.close();
  }
}
