import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {FastifyRequest} from 'fastify';
import {Identity} from '../src/runtime/identity.ts';
import {ApiError} from '../src/runtime/errors.ts';
import {hashPassword,token} from '../src/runtime/crypto.ts';
import type {Config} from '../src/runtime/config.ts';
import type {Tx} from '../src/runtime/uow.ts';
import type {Envelope} from '../src/runtime/contracts.ts';

const password='Valid test password 2026!';
const passwordHash=await hashPassword(password);
const config:Config={profile:'user',mode:'production',databaseUrl:'',origin:'https://example.test',pepper:Buffer.alloc(32,1),replayKey:Buffer.alloc(32,2),local:true,recoveryEpoch:0};
const identity=new Identity(config,passwordHash);
const http={headers:{'x-fw-client':'web'}} as unknown as FastifyRequest;
function setup(state?:string){
 const writes:string[]=[];
 const tx={
  async one(sql:string){
   if(sql.includes('read_state'))return {epoch:0,locked:false};
   if(sql.includes('fw_auth.rates'))return {count:1};
   if(sql.includes('fw_auth.identities'))return state?{id:'owner',email:'owner@example.test',password:passwordHash,state,epoch:0}:undefined;
   return undefined;
  },
  async query(sql:string){writes.push(sql);return {rows:[]};},
  async lock(){},async now(){return Date.now();},
 } as unknown as Tx;
 return {tx,writes};
}
function request(operationId='signIn',value=password):Envelope{
 return {contractVersion:'2.0.0',requestId:token(),operationId,workspaceId:null,input:{email:'owner@example.test',name:'Owner',password:value,passwordConfirmation:value,syntheticAcknowledgement:true,installationPublicKey:null},mutation:{idempotencyKey:token(),expectedWorkspaceVersion:null,expectedObjectVersions:{},previewToken:null}};
}
test('missing accounts and wrong passwords return a generic error without an OTP challenge',async()=>{
 for(const [state,value] of [[undefined,password],['active','Incorrect test password 2026!'],['pending','Incorrect test password 2026!'],['blocked',password]]){
  const {tx,writes}=setup(state),result=await identity.start(tx,request('signIn',value),http);
  assert(result instanceof ApiError);assert.equal(result.code,'INVALID_CREDENTIALS');
  assert.equal(writes.some(sql=>sql.includes('INSERT INTO fw_auth.challenges')),false);
 }
});
test('pending accounts can resume verification by signing in with the original password',async()=>{
 const {tx,writes}=setup('pending'),result=await identity.start(tx,request(),http);
 assert(!(result instanceof ApiError));assert.equal(result.mail?.email,'owner@example.test');
 assert.equal(result.data.synthetic,false);assert.equal(writes.some(sql=>sql.includes('INSERT INTO fw_auth.challenges')),true);
});
test('registration can resend verification for an existing pending account with the same password',async()=>{
 const {tx,writes}=setup('pending'),result=await identity.start(tx,request('registerIdentity'),http);
 assert(!(result instanceof ApiError));assert.equal(result.mail?.email,'owner@example.test');
 assert.equal(writes.some(sql=>sql.includes('INSERT INTO fw_auth.identities')),false);
});
