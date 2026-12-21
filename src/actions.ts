import {selection, type ItemId, type Match, type Source, extract, mediaId} from './core.ts';

export const ACTION_LABELS = {
  review: 'No automatic action',
  queue: 'ModQueue · keep visible',
  hold: 'ModQueue · hide for review',
  remove: 'Remove and post a comment'
} as const;
export type ActionCode = keyof typeof ACTION_LABELS;
export const DEFAULT_NOTICE = 'This item was removed under our community’s image policy. Automated checks can make mistakes. If you think this was an error, please contact the moderators by modmail for a review.';
export const RULE_KEYS = ['postCreated','postOther','postPixel','commentCreated','commentOther','commentPixel'] as const;
export type Rules = Record<(typeof RULE_KEYS)[number], ActionCode> & {removalComment:string};
export type RawRules = Partial<Record<keyof Rules,unknown>>;

function action(value:unknown):ActionCode {
  const name=selection(value);
  return name==='queue'||name==='hold'||name==='remove' ? name : 'review';
}
export function readRules(raw:RawRules={}):Rules {
  const text=typeof raw.removalComment==='string' ? raw.removalComment.trim() : '';
  // A malformed setting can never enable removal. A blank notice restores the default.
  const invalid=(raw.removalComment!=null && typeof raw.removalComment!=='string') ||
    text.length>500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text);
  const resolved={} as Rules;
  for(const key of RULE_KEYS) {
    const choice=action(raw[key]);
    resolved[key]=invalid && choice==='remove' ? 'review' : choice;
  }
  resolved.removalComment=invalid||!text ? DEFAULT_NOTICE : text;
  return resolved;
}

/** Choose by provenance, never by the severity of the configured action. */
export function chooseAction(id:ItemId,matches:Match[],rules:Rules):ActionCode {
  const all=new Set(matches.flatMap(m=>m.reasons));
  const post=id.startsWith('t3_');
  if(all.has('ai_created'))return post ? rules.postCreated : rules.commentCreated;
  if(all.has('google_synthid')||all.has('ai_composite')||all.has('google_ai_parent'))
    return post ? rules.postOther : rules.commentOther;
  if(all.has('possible_synthid'))return post ? rules.postPixel : rules.commentPixel;
  return 'review';
}

/** Event hints may help private review, but a write must be traceable to the current item. */
export function corroborated(source:Source,urls:string[],matches:Match[]) {
  const actual=extract({...source,attached:undefined});
  const ids=new Set(actual.urls.map(mediaId));
  for(const token of (source.body??'').matchAll(/!\[[^\]\r\n]{0,180}\]\(\s*([a-zA-Z0-9_-]{2,80})\s*\)/g))ids.add(token[1]!);
  return matches.every(m=>{
    const url=urls[m.image-1];
    return !!url && ids.has(mediaId(url));
  });
}
export type Outcome='queue'|'hold'|'removed'|'noReply'|'uncertain'|'protected'|'incomplete'|'changed'|'unavailable'|'none';
export type WriteAction=Exclude<ActionCode,'review'>;
export interface ModerationApi {
  filter(id:ItemId,options:{keep:boolean;reason?:string}):Promise<void>;
  remove(id:ItemId,isSpam:boolean):Promise<void>;
  submitComment(options:{id:ItemId;text:string;runAs:'APP'}):Promise<unknown>;
}

/** No fallback from filtering to removal. Never retry an ambiguous write. */
export async function act(api:ModerationApi,id:ItemId,choice:WriteAction,notice:string):Promise<Outcome>{
  try{
    if(choice==='queue'){
      // With keep=true Reddit can show the reason publicly. Do not supply one.
      await api.filter(id,{keep:true});
      return 'queue';
    }
    if(choice==='hold'){
      await api.filter(id,{keep:false,reason:'Image Triage requested moderator review.'});
      return 'hold';
    }
    if(choice!=='remove'||!notice.trim()||notice.length>500)return 'protected';
    await api.remove(id,false);
  }catch{return 'uncertain';}
  try{
    await api.submitComment({id,text:notice,runAs:'APP'});
    return 'removed';
  }catch{return 'noReply';}
}
