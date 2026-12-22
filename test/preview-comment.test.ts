import assert from 'node:assert/strict';
import test from 'node:test';
import {automatic,manual} from '../src/engine.ts';
import {fake,hit,testUrl} from './fakes.ts';

const url='https://preview.redd.it/testmedia.jpg?width=800&format=pjpg&auto=webp&s=abcdef';
const text='A test comment\n\n';
const hints={body:text+'![img](testmedia)',attachments:[testUrl],hasMedia:true};
test('Manual checks can read native comment previews, with or without captions',async()=>{
  for(const caption of [false,true]){
    const {scope,cfg,comment,log}=fake();
    cfg.rules.postAction='queue';
    comment.source.body=text+(caption?'[Caption]('+url+')':url);
    const urls:string[]=[];
    scope.check=async u=>{urls.push(u);return hit;};
    assert.equal(await automatic(scope,'t1_xyz',hints),'none');
    assert.deepEqual(urls,[]);
    const result=await manual(scope,'t1_xyz');
    assert.equal(result?.s.checked,1);
    assert.equal(result?.choice,'review');
    assert.deepEqual(urls,[url]);
    assert.deepEqual(log,[]);
  }
});
test('Manual comments skip arbitrary links, untrusted hosts and unsigned preview lines',async()=>{
  for(const body of [text+url.replace('preview.redd.it','elsewhere.org'),text+'See '+url,text+url.split('&s=')[0]]){
    const {scope,comment,requested,log}=fake();
    comment.source.body=body;
    await manual(scope,'t1_xyz');
    assert.deepEqual(requested,[]);
    assert.deepEqual(log,[]);
  }
});
