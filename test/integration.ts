import assert from 'node:assert/strict';
import {fake} from './fakes.ts';
import {evidence,type Finding,type Gate} from '../src/core.ts';
import {scan,type Inspector} from '../src/http.ts';
import {selfTest} from '../src/self-test.ts';

export async function replay(inspect:Inspector,bytes:Uint8Array,type:string,comment:boolean,gate:Gate='0.99'){
  const {scope,post,comment:reply,cfg,call,log}=fake();
  cfg.gate=gate;
  cfg.rules.postCreated=cfg.rules.commentCreated=cfg.rules.postPixel=cfg.rules.commentPixel='remove';
  const url='https://i.redd.it/testmedia.'+type.split('/')[1];
  post.source={url};reply.source={body:'![img]('+url+')'};
  const seen:Finding[]=[];
  scope.check=async u=>{
    assert.equal(u,url);
    const result=await scan(u,inspect,async()=>new Response(new Uint8Array(bytes),{headers:{'Content-Type':type}}));
    seen.push(result);
    return result;
  };
  const response=await call('menu/check',{location:comment?'comment':'post',targetId:comment?'t1_xyz':'t3_abc'});
  assert.equal(response.showForm?.name,'detail');
  assert.equal(seen.length,1);
  scope.selfTest=()=>selfTest(inspect);
  assert.deepEqual(await call('settings/test',{value:true,isEditing:true}),{success:true});
  assert.deepEqual(log,[]);
  return {...seen[0],review:evidence(seen[0]!,gate).length>0};
}
