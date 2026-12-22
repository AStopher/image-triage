import type {UiResponse} from '@devvit/web/shared';
import {detail,evidence,imageUrl,selection,type Gate,type ItemId,type Summary,type Finding} from './core.ts';
import {ACTION_LABELS,chooseAction,type ActionCode,type Rules} from './actions.ts';
import type {Ports} from './engine.ts';

export type Links={enabled:boolean;privacy:string;terms:string};
export interface Scope extends Ports {
  communityName?:string;
  moderator():Promise<boolean>;
  selfTest():Promise<boolean>;
}
export function toast(message:string):UiResponse{return {showToast:message};}
export const disabled='Image access is off. Use the built-in test or an example in Test image rules.';
export function about(links:Links,mode:string):UiResponse{
  const status=mode==='auto'?'Automatic checks can flag visible items in Needs Review, hide items and list them under Removed, or remove them and post a public comment.':
    mode==='manual'?'Moderators can run private checks.':'Checks are off.';
  const info=status+' Images are processed in memory inside Reddit. The app keeps no scan history. Reddit retains its own moderation records and comments. A match can be wrong.';
  if(!links.enabled)return toast(info);
  return {showForm:{name:'about',form:{title:'About image checks',description:info,acceptLabel:'Read',fields:[
    {name:'choice',label:'Community policies',type:'select',required:true,defaultValue:['privacy'],options:[
      {label:'Privacy notice',value:'privacy'},{label:'Terms of use',value:'terms'}]}
  ]}}};
}
export function showStatus(s:Summary,choice?:ActionCode,notice?:string,example=false):UiResponse{
  const action=choice && s.matches.length ? '\n\nRule preview · '+ACTION_LABELS[choice]+
    (choice==='remove'?'\nPublic reply · '+notice:'') : '';
  const message=detail(s)+action+'\n\nThis check took no action. Closing this result ends the preview.';
  return {showForm:{name:'detail',form:{title:(example?'Simulated ':'Private ')+(s.id.startsWith('t1_')?'comment':'post')+' check',
    description:message,acceptLabel:'Done',cancelLabel:'Close',fields:[
      {type:'boolean',name:'again',label:'Open the test menu',defaultValue:false}
    ]}}};
}
const options=[
  {label:'Built-in detector test',value:'self'},
  {label:'Existing Reddit image URL',value:'url'},
  {label:'Example · signed AI creation',value:'ai_created'},
  {label:'Example · signed SynthID application',value:'google_synthid'},
  {label:'Example · signed AI composite',value:'ai_composite'},
  {label:'Example · signed AI source',value:'google_ai_parent'},
  {label:'Example · strict pixels (0.99)',value:'0.99'},
  {label:'Example · balanced pixels (0.50)',value:'0.50'},
  {label:'Example · broad pixels (0.14)',value:'0.14'}
];
export function testForm():UiResponse{
  return {showForm:{name:'test',form:{title:'Test image rules',acceptLabel:'Test privately',cancelLabel:'Cancel',
    description:'No moderation actions. The built-in test runs the detector. Examples preview saved rules. To check an existing image, choose URL and paste a direct Reddit media link. No file upload or scan history.',
    fields:[
      {name:'sample',type:'select',label:'Test input',required:true,defaultValue:['self'],options},
      {name:'kind',type:'select',label:'Treat as',required:true,defaultValue:['post'],options:[
        {label:'Post',value:'post'},{label:'Comment',value:'comment'}]},
      {name:'address',type:'string',label:'Optional image URL on i.redd.it or preview.redd.it',required:false}
    ]}}};
}

export function one(id:ItemId,r:Finding,gate:Gate,rules:Rules,example:boolean):UiResponse {
  const reasons=evidence(r,gate);
  const matches=reasons.length?[{image:1,reasons}]:[];
  const s:Summary={id,gate,checked:1,skipped:0,invalidRecords:Number(['unverified','error'].includes(r.recordStatus)),matches};
  return showStatus(s,r.recordStatus==='error'?'review':chooseAction(id,matches,rules),rules.removalComment,example);
}

export async function testRules(scope:Scope,data:Record<string,unknown>,links:Links):Promise<UiResponse>{
  const sample=selection(data.sample),kind=selection(data.kind);
  if(sample==='self')return toast(await scope.selfTest() ?
    'Detector passed. The generated PNG produced no flag. No Reddit action was taken.' :
    'Detector test failed. Keep automatic checks off and inspect the build.');
  if(!['post','comment'].includes(kind))return toast('Choose a post or comment.');
  const id=kind==='post'?'t3_example':'t1_example';
  const cfg=await scope.config();
  if(sample==='url'){
    if(!links.enabled || cfg.mode==='off')return toast(disabled);
    const url=imageUrl(data.address);
    if(!url)return toast('Use a direct HTTPS link to a Reddit-hosted JPEG, PNG or WebP.');
    try{return one(id,await scope.check(url,cfg.gate),cfg.gate,cfg.rules,false);}
    catch{return toast('Image unavailable or unsupported. No action was taken.');}
  }
  if(sample==='ai_created'||sample==='google_synthid'||sample==='ai_composite'||sample==='google_ai_parent')
    return one(id,{schema:1,pixel:null,records:[sample],recordStatus:'trusted'},cfg.gate,cfg.rules,true);
  if(sample==='0.99'||sample==='0.50'||sample==='0.14')
    return one(id,{schema:1,pixel:sample,records:[],recordStatus:'absent'},cfg.gate,cfg.rules,true);
  return toast('Choose a test input.');
}
