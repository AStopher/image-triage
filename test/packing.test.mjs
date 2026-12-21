import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {compact,pack,unpack} from '../scripts/pack-assets.mjs';

test('Packing preserves byte values, escape pairs and partial final groups',()=>{
  for(let n=0;n<=260;n++){
    const bytes=Buffer.from(Array.from({length:n},(_,i)=>i));
    const text=pack(bytes);
    assert.doesNotMatch(text,/[\0\r\n"\\]/);
    assert.ok(Buffer.byteLength(text)<=Math.ceil(n*8/7)+1);
    assert.equal(unpack(text,n,[0,10,13,34,39,92,96,127]),bytes.toString('base64'));
  }
});

test('Embedded asset survives JavaScript parsing and an ordinary string stays unchanged',()=>{
  const bytes=Buffer.from(Array.from({length:65536},(_,i)=>i^(i>>8)));
  const raw=bytes.toString('base64');
  const source='const label="regular";const asset="'+raw+'";label+asset;';
  const packed=compact(source);
  assert.ok(Buffer.byteLength(packed)<Buffer.byteLength(source));
  assert.equal(runInNewContext(packed,{Buffer}),'regular'+raw);
});
