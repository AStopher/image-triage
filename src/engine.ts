import {evidence,extract,imageUrl,type Finding,type ItemId,type Policy,type Source,type Summary} from './core.ts';
import {act,chooseAction,corroborated,pilotPost,type ModerationApi,type Outcome,type Rules} from './actions.ts';

export type Current={source:Source;permalink:string;authorId?:string;actionable?:boolean};
export type Hints={body:string;attachments:string[];hasMedia:boolean};
export type Config=Policy & {rules:Rules;includePrivate:boolean};
export interface Ports {
  sub:string;
  now():number;
  config():Promise<Config>;
  current(id:ItemId,includePrivate:boolean):Promise<Current|undefined>;
  appId():Promise<string|undefined>;
  check(url:string,gate:Policy['gate']):Promise<Finding>;
  moderation:ModerationApi;
}

// A manual Reddit comment read can contain a signed preview URL on its own
// line, optionally with a caption. Never treat arbitrary prose as an image.
function commentMedia(id:ItemId,item:Current|undefined):Current|undefined {
  if(!item || !id.startsWith('t1_') || !item.source.body)return item;
  const lines=item.source.body.split('\n').map(line=>{
    const caption=/^\[([^\]\n]{1,180})\]\(([^()\s]+)\)$/.exec(line);
    const preview=imageUrl(caption?.[2]??line);
    if(!preview?.startsWith('https://preview.redd.it/') || !new URL(preview).searchParams.get('s'))return line;
    return '![img]('+preview+')';
  });
  return {...item,source:{...item.source,body:lines.join('\n')}};
}

function images(c:Current,hints?:Hints) {
  return extract({...c.source,attached:hints?.attachments,
    hasMedia:hints?.hasMedia || c.source.hasMedia});
}
function matchesEvent(c:Current,hints:Hints) {
  return (c.source.body??'')===hints.body;
}
function sameInput(a:Current,b:Current,hints:Hints) {
  return matchesEvent(b,hints) && a.authorId===b.authorId &&
    JSON.stringify(images(a,hints))===JSON.stringify(images(b,hints));
}

/** Every read, decision and action completes within a single Devvit request.
 * No scheduled jobs, persisted payloads, retries, review history or analytics.
 */
async function inspect(p:Ports,id:ItemId,c:Current,cfg:Config,start:number,hints?:Hints) {
  const {urls,unavailable}=images(c,hints);
  const s:Summary={id,gate:cfg.gate,checked:0,skipped:unavailable,invalidRecords:0,matches:[]};
  let error=false;
  for(let i=0;i<urls.length;i++){
    // Leave room for an image read, CPU inference, a fresh check and any write.
    if(p.now()-start>15500){s.skipped+=urls.length-i;break;}
    try{
      const report=await p.check(urls[i]!,cfg.gate);
      if(report.recordStatus==='error')error=true;
      if(report.recordStatus==='error'||report.recordStatus==='unverified')s.invalidRecords++;
      const reasons=evidence(report,cfg.gate);
      if(reasons.length)s.matches.push({image:i+1,reasons});
      s.checked++;
    }catch{s.skipped++;}
  }
  return {s,urls,error};
}

export async function manual(p:Ports,id:ItemId) {
  const start=p.now(),cfg=await p.config();
  if(cfg.mode==='off')return;
  const item=commentMedia(id,await p.current(id,cfg.includePrivate));
  if(!item)return;
  const {s,error}=await inspect(p,id,item,cfg,start);
  return {s,choice:cfg.mode==='auto' && !s.skipped && !error && item.actionable ? chooseAction(id,s.matches,cfg.rules) : 'review' as const};
}

// This guard exists only for concurrent invocations inside this particular worker.
// It is always released on return. Other workers rely on fresh moderation state.
const running=new Set<string>();
export async function automatic(p:Ports,id:ItemId,hints:Hints):Promise<Outcome>{
  if(!pilotPost(id))return 'none';
  const key=p.sub+'/'+id;
  if(running.has(key))return 'none';
  running.add(key);
  const start=p.now();
  try{
    const cfg=await p.config();
    if(cfg.mode!=='auto'||cfg.rules.postAction!=='queue')return 'none';
    const current=await p.current(id,cfg.includePrivate);
    if(!current?.actionable || !current.authorId || !matchesEvent(current,hints))return 'protected';
    const self=await p.appId();
    if(!self || current.authorId===self)return 'protected';
    const {s,urls,error}=await inspect(p,id,current,cfg,start,hints);
    if(!s.matches.length)return 'none';
    if(error || s.skipped || !corroborated(current.source,urls,s.matches))return 'incomplete';
    const desired=chooseAction(id,s.matches,cfg.rules);
    if(desired==='review')return 'none';
    const now=await p.current(id,cfg.includePrivate);
    if(!now?.actionable || !sameInput(current,now,hints)||!corroborated(now.source,urls,s.matches))return 'changed';
    // Check for shutdown last, after the final Reddit content read.
    const fresh=await p.config();
    if(fresh.mode!=='auto'||JSON.stringify(cfg)!==JSON.stringify(fresh))return 'changed';
    if(p.now()-start>22000)return 'incomplete';
    return await act(p.moderation,id,desired);
  }catch{return 'unavailable';}
  finally{running.delete(key);}
}
