import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendEmail } from '../src/runtime/mail.ts';

const mail = {email:'owner@example.test',challengeId:'challenge-1',code:'123456'};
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
    assert.equal(JSON.parse(init!.body as string).subject.includes(mail.code),false);
    return new Response('{"id":"accepted"}',{status:200});
  };
  for(let i=0;i<2;i++)await sendEmail(mail,{apiKey:'test',from:'test@example.test',origin:'https://example.test',fetch:fetcher});
  assert.deepEqual(keys,['finweave-challenge-1','finweave-challenge-1']);
});
