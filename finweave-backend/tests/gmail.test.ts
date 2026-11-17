import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sendEmail,EmailDeliveryError} from '../src/runtime/mail.ts';
import type {GmailTransport} from '../src/runtime/gmail.ts';

const mail={email:'another-user@example.test',challengeId:'challenge-1',code:'123456'};
const gmail={user:'sender@gmail.com',appPassword:'abcdefghijklmnop'};
test('Gmail sends to another recipient without Resend credentials and closes the connection',async()=>{
 const messages:Parameters<GmailTransport['sendMail']>[0][]=[];
 let closed=0;
 const transport:GmailTransport={async sendMail(message){messages.push(message);return {accepted:[message.to],rejected:[]};},close(){closed++;}};
 for(let i=0;i<2;i++)await sendEmail(mail,{provider:'gmail',gmail:{...gmail,transport},origin:'https://finweave.pages.dev'});
 assert.equal(messages[0].to,mail.email);assert.equal(messages[0].from.address,gmail.user);
 assert(messages[0].text.includes(mail.code));assert.equal(messages[0].subject.includes(mail.code),false);
 assert.equal(messages[0].messageId,messages[1].messageId);assert.equal(closed,2);
});
test('Gmail reset messages use the public app URL',async()=>{
 const transport:GmailTransport={async sendMail(message){assert(message.text.startsWith('Đặt lại mật khẩu FinWeave tại https://finweave.pages.dev/auth/reset?token='));return {accepted:[message.to],rejected:[]};},close(){}};
 await sendEmail({email:mail.email,resetToken:'reset token'},{provider:'gmail',gmail:{...gmail,transport},origin:'https://finweave.pages.dev'});
});
test('Gmail authentication failures are safe and do not fall back to Resend',async()=>{
 let closed=false;
 const transport:GmailTransport={async sendMail(){throw Object.assign(new Error('private credential information'),{code:'EAUTH'});},close(){closed=true;}};
 await assert.rejects(sendEmail(mail,{provider:'gmail',gmail:{...gmail,transport},origin:'https://example.test'}),(error:unknown)=>{
  assert(error instanceof EmailDeliveryError);assert.equal(error.reason,'provider_auth');assert.equal(error.message.includes('private'),false);return true;
 });
 assert(closed);
});
test('missing Gmail configuration and rejected recipients never report successful delivery',async()=>{
 await assert.rejects(sendEmail(mail,{provider:'gmail',origin:'https://example.test'}),{reason:'configuration'});
 const transport:GmailTransport={async sendMail(){return {accepted:[],rejected:[mail.email]};},close(){}};
 await assert.rejects(sendEmail(mail,{provider:'gmail',gmail:{...gmail,transport},origin:'https://example.test'}),{reason:'recipient_rejected'});
});
