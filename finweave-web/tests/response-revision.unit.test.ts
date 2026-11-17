import {it,expect} from 'vitest';
import {assertResponseRevision} from '../src/services/response-revision';
const revision='FW-API-T1-D1J2-005';
it.each([502,503,504,530])('reports an upstream outage for HTTP %s instead of asking the user to update',status=>{try{assertResponseRevision(new Response('error code: 1033',{status}),revision,true);throw Error('expected rejection');}catch(e){expect(e).toMatchObject({code:'SERVICE_UNAVAILABLE',status,retryable:true,outcome:'unknown'});}});
it('accepts FinWeave errors with the expected revision for normal error parsing',()=>expect(()=>assertResponseRevision(new Response('{}',{status:401,headers:{'X-FW-Contract-Revision':revision}}),revision,false)).not.toThrow());
it('still rejects a genuine version mismatch',()=>{try{assertResponseRevision(new Response('{}',{headers:{'X-FW-Contract-Revision':'FW-API-OLD'}}),revision,false);}catch(e){expect(e).toMatchObject({code:'UPDATE_REQUIRED',retryable:false});}});
