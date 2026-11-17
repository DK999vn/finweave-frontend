import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizePnjGold} from '../src/runtime/gold-market.ts';
test('PNJ thousand VND per chi uses the ring buy price and provider timestamp',()=>{
 const now=Date.parse('2026-11-17T11:00:00+07:00');
 const quote=normalizePnjGold({updateDate:'17/11/2026 09:46:33',data:[{masp:'N24K',giamua:13240,giaban:13660}]},'00',now);
 assert.equal(quote.price,'13240000');
 assert.equal(quote.at,'2026-11-17T02:46:33.000Z');
 assert.equal(BigInt(quote.price)*6n,79440000n);
 assert.throws(()=>normalizePnjGold({updateDate:'17/11/2026 09:46:33',data:[]},'00',now));
 assert.throws(()=>normalizePnjGold({updateDate:'01/11/2026 09:46:33',data:[{masp:'N24K',giamua:13240,giaban:13660}]},'00',now));
});
