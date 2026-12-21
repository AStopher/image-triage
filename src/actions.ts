import {selection, type ItemId, type Match, type Source, extract, mediaId} from './core.ts';

export const ACTION_LABELS = {
  review: 'No automatic action',
  queue: 'Keep visible and send to the mod queue for review',
  hold: 'Hide and send to the mod queue for review',
  remove: 'Remove and post a public comment'
} as const;
export type ActionCode = keyof typeof ACTION_LABELS;
export const DEFAULT_NOTICE = 'This item was removed under our community’s image policy. Automated checks can make mistakes. If you think this was an error, please contact the moderators of r/{subreddit} by {modmail} to request a review.';
const PREVIOUS_DEFAULT = 'This item was removed under our community’s image policy. Automated checks can make mistakes. If you think this was an error, please contact the moderators by modmail for a review.';
export const RULE_KEYS = ['postAction','commentAction'] as const;
export type Rules = Record<(typeof RULE_KEYS)[number], ActionCode> & {removalComment:string};
export type RawRules = Partial<Record<keyof Rules,unknown>>;

function action(value:unknown):ActionCode {
  const name=selection(value);
  return name==='queue'||name==='hold'||name==='remove' ? name : 'review';
}

/** Expand only trusted community metadata. Never interpolate a user, score or media URL. */
export function renderNotice(raw:unknown,subreddit:string):string|undefined {
  if(!/^[a-zA-Z0-9_]{1,32}$/.test(subreddit))return;
  if(raw!=null && typeof raw!=='string')return;
  const text=raw??'';
  if(text.length>500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text))return;
  const trimmed=text.trim();
  const template=!trimmed || trimmed===PREVIOUS_DEFAULT ? DEFAULT_NOTICE : trimmed;
  const link='[modmail](https://www.reddit.com/message/compose?to=%2Fr%2F'+subreddit+')';
  const notice=template.replaceAll('{subreddit}',subreddit).replaceAll('{modmail}',link);
  return notice.length<=500 ? notice : undefined;
}

export function readRules(raw:RawRules={},subreddit=''):Rules {
  const notice=renderNotice(raw.removalComment,subreddit);
  const resolved={} as Rules;
  // Never inherit automatic actions from an older, evidence-specific setting.
  for(const key of RULE_KEYS) {
    const choice=action(raw[key]);
    resolved[key]=!notice && choice==='remove' ? 'review' : choice;
  }
  resolved.removalComment=notice??'';
  return resolved;
}

/** Every qualifying match on a submission uses the same content-type action. */
export function chooseAction(id:ItemId,matches:Match[],rules:Rules):ActionCode {
  if(!matches.some(m=>m.reasons.length))return 'review';
  return id.startsWith('t3_') ? rules.postAction : rules.commentAction;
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
      await api.filter(id,{keep:false,reason:'ImageBouncer requested moderator review.'});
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
