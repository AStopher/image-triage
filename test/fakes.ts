import {readRules} from '../src/actions.ts';
import type {Finding,ItemId} from '../src/core.ts';
import type {Config,Current} from '../src/engine.ts';
import type {Scope} from '../src/ui.ts';
import {createRouter} from '../src/router.ts';

export const testUrl='https://i.redd.it/testmedia.jpg';
export const no:Finding={schema:1,pixel:null,records:[],recordStatus:'absent'};
export const hit:Finding={...no,pixel:'0.99'};
export const signed:Finding={schema:1,pixel:'0.14',records:['google_synthid','ai_created'],recordStatus:'trusted'};
export function fake(enabled=true){
  const cfg:Config={mode:'auto',gate:'0.99',includePrivate:false,rules:readRules({},'garden')};
  const post:Current={source:{url:testUrl},permalink:'/r/garden/comments/abc/test/',actionable:true,authorId:'t2_member'};
  const comment:Current={source:{body:'![img](testmedia)'},permalink:'/r/garden/comments/abc/test/xyz/',actionable:true,authorId:'t2_member'};
  const log:unknown[][]=[];
  const requested:string[]=[];
  const scope:Scope={
    now:()=>100,communityName:'garden',sub:'t5_garden',moderator:async()=>true,config:async()=>structuredClone(cfg),
    appId:async()=>'t2_app',current:async(id:ItemId)=>structuredClone(id==='t1_xyz'?comment:post),
    check:async url=>{requested.push(url);return signed;},selfTest:async()=>true,
    moderation:{
      filter:async(id,o)=>{log.push(['filter',id,o]);},
      remove:async(id,spam)=>{log.push(['remove',id,spam]);},
      submitComment:async o=>{log.push(['reply',o]);}
    }
  };
  const router=createRouter(()=>scope,{enabled,privacy:'https://operator.sample.dev/p',terms:'https://operator.sample.dev/t'});
  const call=async(path:string,data:unknown)=>{
    const res=await router.request('/internal/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
    if(res.status!==200)throw Error('Status '+res.status);
    return await res.json() as {success?:boolean;error?:string;showToast?:string;showForm?:{name:string;form:{description:string}}};
  };
  return {cfg,post,comment,scope,log,requested,call,router};
}
