import {test} from 'node:test';
import assert from 'node:assert/strict';
import {geminiConversation,privateText,validateModelText,type ConversationPacket} from '../src/runtime/conversation-model.ts';
const packet:ConversationPacket={question:'Ngân sách khác số dư thế nào?',history:[{role:'user',text:'Tôi muốn bớt chi tiêu.'}],screen:'plan',period:'2026-11',guidance:[],facts:[{ref:'F0',label:'Ngân sách đã phân bổ',display:'3.000.000 ₫',classification:'planned'}]};
test('model prose resolves only server-issued financial facts and rejects invented values',()=>{assert.equal(validateModelText('Mức đã phân bổ là {{F0}}; đây là dự tính.',packet),'Mức đã phân bổ là 3.000.000 ₫; đây là dự tính.');for(const value of ['Bạn có 9000000 đồng.','Bạn có {{F99}}.','Bạn có chín triệu đồng.','Hãy mở https://example.com','Bao nhiêu? Khi nào?'])assert.equal(validateModelText(value,packet),null);assert.equal(validateModelText('Chào bạn, mình có thể giải thích theo cách dễ hiểu hơn.',packet),'Chào bạn, mình có thể giải thích theo cách dễ hiểu hơn.');});
test('conversation transport sends history and accepts actual generated JSON with provenance',async()=>{let input:any;const fetcher:typeof fetch=async(_url,options)=>{input=JSON.parse(String(options?.body));return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({reply:'Ngân sách là mức bạn chủ động phân bổ: {{F0}}. Số dư là tiền đang có theo sổ.'})}]}}]}));};const answer=await geminiConversation(packet,{key:'test-only',fetcher});assert.equal(answer.status,'available');assert.equal(answer.model,'gemini-3.1-flash-lite-preview');assert.match(answer.text!,/3\.000\.000/);assert.deepEqual(JSON.parse(input.contents[0].parts[0].text).history,packet.history);assert.equal(input.generationConfig.responseMimeType,'application/json');});
test('unavailable or invalid model output never masquerades as generated prose',async()=>{let called=false;const noKey=await geminiConversation(packet,{key:'',fetcher:async()=>{called=true;throw Error('not called');}});assert.equal(noKey.status,'not_configured');assert.equal(called,false);for(const fetcher of [async()=>new Response('{}',{status:503}),async()=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{"reply":"Bạn có 999 đồng"}'}]}}]})),async()=>{throw Error('timeout');}]){const answer=await geminiConversation(packet,{key:'test-only',fetcher});assert.equal(answer.status,'unavailable');assert.equal(answer.text,null);}});
test('external context removes credentials, email and internal identifiers',()=>{const text=privateText('owner@example.com https://private.example Ju4wBJ9ZxdQ_XraeyT0-06RXmX4ID-1tmDagnyR_EXM 0901234567');assert(!text.includes('owner@example'));assert(!text.includes('Ju4w'));assert(!text.includes('0901234567'));assert(!text.includes('https://'));});
test('market_grounded mode unlocks objective market figures, percentages and citations while blocking secrets and return promises',async()=>{
 const marketPacket:ConversationPacket={...packet,mode:'market_grounded',question:'Hôm nay cổ phiếu Nvidia như thế nào?'};
 const valid=validateModelText('1. $NVDA tăng 3.5% trong phiên. Quỹ hiện có {{F0}}. Nguồn: https://finance.yahoo.com/quote/NVDA',marketPacket);
 assert.equal(valid,'1. $NVDA tăng 3.5% trong phiên. Quỹ hiện có 3.000.000 ₫. Nguồn: https://finance.yahoo.com/quote/NVDA');
 for(const bad of ['Key AIzaSyDummySecretKey123456789012','Bearer abcdef123456','SELECT * FROM fw_auth.identities','Chắc chắn lãi 50% khi mua {{F0}}','Cam kết lợi nhuận tháng này','{{F99}}']){
  assert.equal(validateModelText(bad,marketPacket),null);
 }
 let capturedBody:any;
 const fetcher:typeof fetch=async(_url,options)=>{capturedBody=JSON.parse(String(options?.body));return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({reply:'Phân tích 2 chiều $NVDA (+2.1%), tham khảo https://www.nvidia.com và dự phòng {{F0}}.'})}]}}]}));};
 const reply=await geminiConversation(marketPacket,{key:'test-only',fetcher});
 assert.equal(reply.status,'available');
 assert.match(reply.text!,/https:\/\/www\.nvidia\.com/);
 assert.equal(capturedBody.generationConfig.thinkingConfig.thinkingBudget,1024);
});
