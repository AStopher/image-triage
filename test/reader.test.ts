import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedCommunity, instruction, itemLink, loadCurrent, type ReadApi } from '../src/reader.ts';
import { testUrl } from './fakes.ts';

function api() {
  const sub = {id:'t5_a',type:'public',nsfw:false};
  const post = {id:'t3_b',subredditId:sub.id,authorId:'t2_alex',removed:false,spam:false,
    permalink:'/r/test/comments/b/hello/',nsfw:false,quarantined:false,url:testUrl,
    gallery:[{status:1,url:testUrl},{status:2,url:'https://i.redd.it/bad.jpg'}]};
  const comment = {id:'t1_c',subredditId:sub.id,authorId:'t2_user',removed:false,spam:false,
    permalink:'/r/test/comments/b/hello/c/',body:'![img](testmedia)',postId:'t3_b' as const};
  const client:ReadApi = {
    getCurrentSubreddit:async()=>sub,
    getPostById:async()=>post,
    getCommentById:async()=>comment
  };
  return {client,sub,post,comment};
}
test('An approved comment event uses only comment attachments and rejects cross-installation data',()=>{
  const data = {post:{id:'t3_b',subredditId:'t5_a',mediaUrls:['https://i.redd.it/parent.jpg']},
    comment:{id:'t1_c',subredditId:'t5_a',body:'![img](testmedia)',hasMedia:true,mediaUrls:[testUrl]}};
  assert.deepEqual(instruction('comment-create',data,'t5_a'),
    {id:'t1_c',action:'create',hints:{body:'![img](testmedia)',attachments:[testUrl],hasMedia:true}});
  assert.equal(instruction('comment-create',data,'t5_other'),undefined);
  assert.equal(instruction('comment-submit',data,'t5_a'),undefined);
  assert.equal(instruction('post-create',{post:{id:'t1_c',url:testUrl}},'t5_a'),undefined);
  assert.deepEqual(instruction('post-create',{post:{id:'b',subredditId:'a',url:testUrl}},'t5_a'),
    {id:'t3_b',action:'create',hints:{body:'',attachments:[],hasMedia:true}});
});
test('No jobs for normal conversation. Removal of an attachment and delete events purge records.',()=>{
  const text = {comment:{id:'t1_c',body:'Plain text'}};
  assert.equal(instruction('comment-create',text,'t5_a'),undefined);
  assert.deepEqual(instruction('comment-update',text,'t5_a'),{id:'t1_c',action:'purge'});
  assert.deepEqual(instruction('comment-delete',{commentId:'t1_c'},'t5_a'),{id:'t1_c',action:'purge'});
  assert.deepEqual(instruction('post-delete',{postId:'b'},'t5_a'),{id:'t3_b',action:'purge'});
  assert.deepEqual(instruction('post-nsfw',{post:{id:'t3_b'},isNsfw:true},'t5_a'),{id:'t3_b',action:'purge'});
  assert.deepEqual(instruction('post-create',{post:{id:'t3_b',nsfw:true,url:testUrl}},'t5_a'),{id:'t3_b',action:'purge'});
});
test('Only current eligible galleries and visible comments pass',async()=>{
  const {client,post,sub,comment}=api();
  assert.deepEqual((await loadCurrent(client,sub.id,'t3_b',false))?.source.gallery,[testUrl,'']);
  assert.equal((await loadCurrent(client,sub.id,'t1_c',false))?.source.body,comment.body);
  assert.equal(await loadCurrent(client,sub.id,'t1_x',false),undefined);
  assert.equal(await loadCurrent(client,'t5_other','t3_b',false),undefined);
  for (const change of [{nsfw:true},{quarantined:true},{spam:true},{removed:true},{authorId:''},{subredditId:'t5_other'}]) {
    const modified = {...client,getPostById:async()=>({...post,...change})};
    for (const id of ['t3_b','t1_c'] as const) assert.equal(await loadCurrent(modified,sub.id,id,false),undefined);
  }
  comment.body='[deleted]';
  assert.equal(await loadCurrent(client,sub.id,'t1_c',false),undefined);
});
test('A moderation timestamp protects removed comments even if the removed flag is missing',async()=>{
  const {client,sub,comment}=api();
  const removed={...client,getCommentById:async()=>({...comment,bannedAtUtc:1700000000})};
  assert.equal(await loadCurrent(removed,sub.id,'t1_c',false),undefined);
});
test('Private communities require an additional opt-in. NSFW communities are always skipped.',async()=>{
  const {client,sub}=api();
  sub.type='private';
  assert.equal(await loadCurrent(client,sub.id,'t3_b',false),undefined);
  assert.ok(await loadCurrent(client,sub.id,'t3_b',true));
  sub.nsfw=true;
  assert.equal(await loadCurrent(client,sub.id,'t3_b',true),undefined);
});
test('Unknown communities and missing safety markers cannot admit event media',()=>{
  const {sub}=api();
  assert.equal(allowedCommunity({...sub,type:'user'},sub.id,true),false);
  assert.equal(allowedCommunity({...sub,type:'internal'},sub.id,true),false);
  assert.equal(allowedCommunity({...sub,nsfw:undefined as unknown as boolean},sub.id,true),false);
  assert.equal(allowedCommunity({...sub,type:'private'},sub.id,false),false);
  assert.equal(allowedCommunity(sub,'t5_different',true),false);
  assert.equal(allowedCommunity(sub,sub.id,false),true);
});
test('Only permalinks for the intended Reddit item and community open',()=>{
  assert.equal(itemLink('/r/test/comments/b/hello/c/','Test','t1_c'),'https://www.reddit.com/r/Test/comments/b/_/c/');
  assert.equal(itemLink('/r/test/comments/b/hello/','test','t3_b'),'https://www.reddit.com/r/test/comments/b/_/');
  for (const value of ['//example.test','/r/other/comments/b/hello/c/','/r/test/comments/b/hello/d/','/r/test/comments/b/hello/c/?x=y']) {
    assert.equal(itemLink(value,'test','t1_c'),undefined);
  }
});
