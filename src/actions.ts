import {isItem,selection,type ItemId,type Match,type Source,extract,mediaId} from './core.ts';

export const ACTION_LABELS = {
  review: 'No automatic action',
  queue: 'Keep visible and send to Needs Review'
} as const;
export type ActionCode = keyof typeof ACTION_LABELS;
export type Rules = {postAction:ActionCode};
export type RawRules = {postAction?:unknown};

// Only an explicit visible queue selection can opt in, even after a 0.4 upgrade.
export function readRules(raw:RawRules={}):Rules {
  return {postAction:selection(raw.postAction)==='queue'?'queue':'review'};
}
export function pilotPost(id:ItemId):id is `t3_${string}` {
  return isItem(id)&&id.startsWith('t3_');
}
export function chooseAction(id:ItemId,matches:Match[],rules:Rules):ActionCode {
  return pilotPost(id)&&rules.postAction==='queue'&&matches.some(m=>m.reasons.length)?'queue':'review';
}

/** Event hints may help private review, but a write must be traceable to the current item. */
export function corroborated(source:Source,urls:string[],matches:Match[]) {
  const actual=extract({...source,attached:undefined});
  const ids=new Set(actual.urls.map(mediaId));
  for(const token of (source.body??'').matchAll(/!\[[^\]\r\n]{0,180}\]\(\s*([a-zA-Z0-9_-]{2,80})(?:\s+"[^"\n]{0,180}")?\s*\)/g))ids.add(token[1]!);
  return matches.every(m=>{
    const url=urls[m.image-1];
    return !!url && ids.has(mediaId(url));
  });
}
export type Outcome='queue'|'uncertain'|'protected'|'incomplete'|'changed'|'unavailable'|'none';
export interface ModerationApi {
  filter(id:`t3_${string}`,options:{keep:true}):Promise<void>;
}

/** Only the visible filter is available. A reason could be shown publicly. */
export async function act(api:ModerationApi,id:ItemId,choice:ActionCode):Promise<Outcome>{
  if(!pilotPost(id)||choice!=='queue')return 'protected';
  try{
    await api.filter(id,{keep:true});
    return 'queue';
  }catch{return 'uncertain';}
}
