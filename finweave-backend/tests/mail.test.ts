import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendEmail, EmailDeliveryError } from '../src/runtime/mail.ts';

const mail = {email:'owner@example.test',challengeId:'challenge-1',code:'123456'};
test('testing-domain rejection has an actionable message without leaking the provider account address',async()=>{
  const fetcher:typeof fetch=async()=>new Response(JSON.stringify({message:'You can only send testing emails to your own email address (private@example.test). Please verify a domain.'}),{status:403});
  await assert.rejects(sendEmail(mail,{apiKey:'test',from:'test@resend.dev',origin:'https://example.test',fetch:fetcher}),(error:unknown)=>{
    assert(error instanceof EmailDeliveryError);
    assert.equal(error.reason,'restricted_recipient');
    assert.match(error.message,/miền thử nghiệm Resend/);
    assert.equal(error.message.includes('private@example.test'),false);
    return true;
  });
});
test('delivery requires configuration and propagates rejected and failed requests',async()=>{
  await assert.rejects(sendEmail(mail,{origin:'https://example.test'}),{code:'SERVICE_UNAVAILABLE'});
  for(const fetcher of [async()=>new Response('{}',{status:403}),async()=>{throw Error('network');}]){
    await assert.rejects(sendEmail(mail,{apiKey:'test',from:'test@example.test',origin:'https://example.test',fetch:fetcher as typeof fetch}),{code:'SERVICE_UNAVAILABLE'});
  }
});
test('retries keep the provider idempotency key and omit the OTP from the subject',async()=>{
  const keys:string[]=[];
  const fetcher:typeof fetch=async(_url,init)=>{
    keys.push(new Headers(init?.headers).get('Idempotency-Key')!);
    const body=JSON.parse(init!.body as string);
    assert.equal(body.subject.includes(mail.code),false);
    assert.match(body.text,/hiệu lực trong 10 phút/);
    return new Response('{"id":"accepted"}',{status:200});
  };
  for(let i=0;i<2;i++)await sendEmail(mail,{apiKey:'test',from:'test@example.test',origin:'https://example.test',fetch:fetcher});
  assert.deepEqual(keys,['finweave-challenge-1','finweave-challenge-1']);
});
