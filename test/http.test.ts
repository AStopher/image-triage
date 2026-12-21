import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_BYTES} from '../src/core.ts';
import {bounded,scan,ScanFailure} from '../src/http.ts';
import {signed,testUrl} from './fakes.ts';

const raw=Uint8Array.of(255,216,255,0,7);
const image=()=>new Response(raw.slice(),{headers:{'Content-Type':'image/jpeg'}});
test('One anonymous Reddit GET, no second request, exact bytes inspected and released',async()=>{
  let calls=0;
  const checked:Uint8Array[]=[];
  const report=await scan(testUrl,async(data,mime)=>{
    assert.equal(mime,'image/jpeg');
    assert.deepEqual(data,raw);
    checked.push(data);
    return signed;
  },async(input,init)=>{
    calls++;
    assert.equal(input,testUrl);
    assert.equal(init?.method,'GET');
    assert.equal(init?.redirect,'error');
    assert.equal(init?.credentials,'omit');
    assert.equal(init?.headers,undefined);
    assert.equal(init?.body,undefined);
    return image();
  });
  assert.equal(calls,1);
  assert.deepEqual(report,signed);
  assert.deepEqual(checked,[new Uint8Array(raw.length)]);
});
test('Other origins and invalid media paths make no requests',async()=>{
  let calls=0;
  for (const u of ['https://out.invalid/a.jpg','https://i.redd.it/a.png#3','http://i.redd.it/a.png',
    'https://i.redd.it/a/a.jpg','https://i.redd.it.test/a.jpg','https://i.redd.it/a.exe']) {
    await assert.rejects(scan(u,async()=>signed,async()=>{calls++;return image();}),ScanFailure);
  }
  assert.equal(calls,0);
});
test('Bounded headers, actual bytes, empty bodies and redirects are checked before processing',async()=>{
  const stream = new ReadableStream({start(c){c.enqueue(new Uint8Array(MAX_BYTES));c.enqueue(new Uint8Array(4));c.close();}});
  for (const response of [new Response(stream),new Response(null),new Response('1',{headers:{'Content-Length':String(MAX_BYTES+1)}}),
      new Response('x',{status:302}),new Response('x',{headers:{'Content-Type':'image/jpeg'}}),
      new Response(raw.slice(),{headers:{'Content-Type':'image/png'}})]) {
    let n=0;
    await assert.rejects(scan(testUrl,async()=>{n++;return signed;},async()=>response),ScanFailure);
    assert.equal(n,0);
  }
  await assert.rejects(bounded(new Response('unsafe',{headers:{'content-length':'1'}}),3),ScanFailure);
});
test('Only transient Reddit errors are retried',async()=>{
  for(const [code,retry] of [[400,false],[413,false],[415,false],[429,true],[503,true]] as const){
    await assert.rejects(scan(testUrl,async()=>signed,async()=>new Response('{}',{status:code})),
      (e:unknown)=>e instanceof ScanFailure&&e.retry===retry);
  }
  await assert.rejects(scan(testUrl,async()=>signed,async()=>{throw Error(testUrl);}),
    (e:unknown)=>e instanceof ScanFailure&&e.retry&&!e.message.includes(testUrl));
});
test('Malformed outputs, failed decoder and model exceptions all give unavailable',async()=>{
  const checked:Uint8Array[]=[];
  for(const bad of [null,{}, {schema:1,...{pixel:'0.99',records:['ai_created'],recordStatus:'absent'}}]){
    await assert.rejects(scan(testUrl,async data=>{checked.push(data);return bad as typeof signed;},async()=>image()),
      (e:unknown)=>e instanceof ScanFailure&&!e.retry);
  }
  await assert.rejects(scan(testUrl,async data=>{checked.push(data);throw Error(testUrl);},async()=>image()),
    (e:unknown)=>e instanceof ScanFailure&&!e.retry&&!e.message.includes(testUrl));
  assert.ok(checked.every(b=>b.every(x=>x===0)));
});
