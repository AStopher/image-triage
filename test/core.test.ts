import test from 'node:test';
import assert from 'node:assert/strict';
import { canReview, detail, evidence, extract, finding, imageUrl, isItem, policy } from '../src/core.ts';
import { hit, no, signed, testUrl } from './fakes.ts';

test('Only simple static Reddit CDN URLs pass',()=>{
  const valid = 'https://preview.redd.it/a-cat-v0-testmedia.png?width=900&amp;format=png&amp;s=123';
  assert.equal(imageUrl(valid),valid.replaceAll('&amp;','&'));
  assert.equal(imageUrl(testUrl+'?variant=3'),testUrl);
  for (const u of ['http://i.redd.it/a.jpg','https://i.redd.it.garden.invalid/a.jpg','https://foo@i.redd.it/a.png',
      'https://i.redd.it@outside.test/a.png','https://i.redd.it:443/a.png','https://i.redd.it/%2e%2e/a.png',
      'https://i.redd.it/../a.png','https://127.0.0.1/a.jpg','https://preview.redd.it/x.svg',
      'https://i.redd.it/x.jpg#test','https://i.redd.it/a.png\\foo','file:///a.png','https://i.redd.it/a.gif',
      'https://i.redd.it/b.jpg\n','https://i.redd.it/a.jpg?'+'a'.repeat(1800),null]) assert.equal(imageUrl(u),undefined);
});
test('Gallery, embedded and event media deduplicate. Ordinary links are ignored.',()=>{
  const png = 'https://preview.redd.it/first.png?width=640&format=png';
  const result = extract({url:testUrl,gallery:[testUrl,png],
    body:'![img](testmedia) [link](https://i.redd.it/other.jpg) ![drawing]('+png+')',
    html:'<p><img alt="x" src="https://preview.redd.it/first.png?width=640&amp;format=png"></p>',
    attached:[png,testUrl]});
  assert.deepEqual(result,{urls:[testUrl,png],unavailable:0});
  assert.deepEqual(extract({body:'https://i.redd.it/embedded.jpg'}),{urls:[],unavailable:0});
});
test('Image IDs are never turned into guessed URLs and limits are explicit',()=>{
  assert.deepEqual(extract({body:'![img](opaqueid)'}),{urls:[],unavailable:1});
  assert.deepEqual(extract({body:'![img](https://outside.test/a.png)'}),{urls:[],unavailable:1});
  const result = extract({gallery:Array.from({length:25},(_,i)=>'https://i.redd.it/'+i+'.png')});
  assert.equal(result.urls.length,20);
  assert.equal(result.unavailable,5);
});
test('unknown preferences fail closed. Select scalars and old SDK arrays are supported',()=>{
  assert.deepEqual(policy(['auto'],['0.14']),{mode:'auto',gate:'0.14'});
  assert.deepEqual(policy('manual','0.99'),{mode:'manual',gate:'0.99'});
  assert.deepEqual(policy('yes','0.2'),{mode:'off',gate:'signed'});
  assert.deepEqual(policy(['auto','manual'],{}),{mode:'off',gate:'signed'});
  for (const id of ['t2_mod','t3_../x','xyz','t1_','t1_a:b']) assert.equal(isItem(id),false);
});
test('Moderator ID and permission must match',()=>{
  assert.ok(canReview('t2_alex','t2_alex',['posts']));
  assert.ok(canReview('t2_alex','t2_alex',['all']));
  assert.ok(!canReview('t2_alex','t2_different',['all']));
  assert.ok(!canReview(undefined,undefined,['all']));
  assert.ok(!canReview('t2_alex','t2_alex',['mail']));
});
test('Credential and pixel evidence remain independent at all cutoffs',()=>{
  assert.deepEqual(evidence(finding(signed),'signed'),['google_synthid','ai_created']);
  assert.deepEqual(evidence(signed,'0.14'),['google_synthid','ai_created','possible_synthid']);
  assert.deepEqual(evidence(signed,'0.50'),['google_synthid','ai_created']);
  assert.deepEqual(evidence(hit,'signed'),[]);
  assert.deepEqual(evidence(hit,'0.99'),['possible_synthid']);
  assert.deepEqual(evidence(no,'0.14'),[]);
  assert.deepEqual(evidence({...no,pixel:'0.50'},'0.99'),[]);
  assert.deepEqual(evidence({...no,pixel:'0.50'},'0.50'),['possible_synthid']);
});
test('Unverified, contradictory or unknown fields cannot produce a new flag',()=>{
  for (const obj of [null,{}, {...no,schema:2},{...no,pixel:0.99},{...signed,recordStatus:'error'},
    {...signed,records:['ai_created','ai_created']},{...signed,records:['made_by_ai']},{...no,pixel:'1.0'}]) {
    assert.throws(()=>finding(obj));
  }
  assert.deepEqual(finding({...no,secret:'must not be persisted'}),no);
});
test('A no-match message never certifies authorship',()=>{
  const text = detail({id:'t1_a',checked:1,invalidRecords:1,skipped:2,gate:'signed',matches:[]});
  assert.match(text,/No match at this setting/);
  assert.match(text,/2 unavailable/);
  assert.match(text,/cannot establish human authorship/);
});
