import assert from 'node:assert/strict';
import test from 'node:test';
import {automatic,manual} from '../src/engine.ts';
import {fake,hit,testUrl} from './fakes.ts';

const url='https://preview.redd.it/testmedia.jpg?width=800&format=pjpg&auto=webp&s=abcdef';
const text='A test comment\n\n';
const hints={body:text+'![img](testmedia)',attachments:[testUrl],hasMedia:true};
test('Native media IDs match the currently rendered comment URL on both reads',async()=>{
  for(const caption of [false,true]){
    const {scope,cfg,comment,log}=fake();
    cfg.rules.commentAction='queue';
    comment.source.body=text+(caption?'[Caption]('+url+')':url);
    const urls:string[]=[];
    scope.check=async u=>{urls.push(u);return hit};
    const event=caption?{...hints,body:text+'![img](testmedia "Caption")'}:hints;
    assert.equal(await automatic(scope,'t1_xyz',event),'queue');
    assert.deepEqual(urls,[testUrl]);
    assert.equal(log.length,1);
    assert.equal((await manual(scope,'t1_xyz'))?.s.checked,1);
    assert.equal(urls[1],url);
    assert.equal(log.length,1);
  }
});
test('Changed comment, stale media, untrusted hosts, removed captions and arbitrary links cannot trigger a write',async()=>{
  for(const body of ['changed\n\n'+url,text+url.replace('testmedia','other'),text+url.replace('preview.redd.it','elsewhere.org'),text+'[Changed caption]('+url+')',text+'See '+url,text+url.split('&s=')[0]]){
    const {scope,cfg,comment,log}=fake();
    cfg.rules.commentAction='remove';
    comment.source.body=body;
    assert.equal(await automatic(scope,'t1_xyz',hints),'protected');
    assert.equal(log.length,0);
  }
  const {scope,cfg,comment,log}=fake();
  cfg.rules.commentAction='remove';
  comment.source.body=text+url;
  scope.check=async()=>{comment.source.body=text+url.replace('testmedia','changed');return hit;};
  assert.equal(await automatic(scope,'t1_xyz',hints),'changed');
  assert.equal(log.length,0);
});
