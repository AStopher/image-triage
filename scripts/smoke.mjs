import {deflateSync,crc32} from 'node:zlib';
import assert from 'node:assert/strict';
import {offline} from './offline.mjs';
import {replay} from '../test/integration.ts';
const uint32=value=>{const b=Buffer.alloc(4);b.writeUInt32BE(value);return b;};
function chunk(name,body){
  const a=Buffer.from(name);
  return Buffer.concat([uint32(body.length),a,body,uint32(crc32(Buffer.concat([a,body])))]);
}
function fixture(){
  const data=Buffer.alloc(64*(1+64*3));
  for(let i=0;i<data.length;i++)if(i%193)data[i]=(i*137+(i>>>3)*11)%256;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([uint32(64),uint32(64),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
}
let attempts=0;
globalThis.fetch=async()=>{attempts++;throw Error('Outbound networking blocked');};
const {detectImage}=await offline();
const png=fixture();
const first=await replay(detectImage,png,'image/png',false);
const next=await replay(detectImage,png,'image/png',true);
assert.deepEqual(next,first);
assert.equal(first.recordStatus,'absent');
assert.equal(first.records.length,0);
const only=await replay((x,t)=>detectImage(x,t,true),png,'image/png',true,'signed');
assert.equal(only.pixel,null);
assert.equal(only.review,false);
await assert.rejects(detectImage(png.subarray(0,21),'image/png'));
await assert.rejects(detectImage(png,'image/jpeg'));
assert.equal(attempts,0);
console.log('Passed simulated post, comment, signed-only, repeated inference, invalid input and network isolation.',first);
