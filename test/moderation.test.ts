import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {ACTION_LABELS,chooseAction,readRules,renderNotice,RULE_KEYS,DEFAULT_NOTICE,act} from '../src/actions.ts';
import {automatic,manual} from '../src/engine.ts';
import {extract,type Match} from '../src/core.ts';
import {fake,hit,signed,testUrl,no} from './fakes.ts';
import {selfTest} from '../src/self-test.ts';

const post={body:'',attachments:[],hasMedia:true};
const comment={body:'![img](testmedia)',attachments:[testUrl],hasMedia:true};
const menu={targetId:'t5_garden',location:'subreddit'};
const manifest=JSON.parse(readFileSync('devvit.json','utf8'));
const fields=manifest.settings.subreddit;

test('SDK requires the menu permission, app uses no storage, content logging or scheduler',()=>{
  assert.equal(manifest.permissions.redis,true);
  assert.equal(manifest.scheduler,undefined);
  const paths=readdirSync('src',{recursive:true,encoding:'utf8'}).filter(p=>/\.(?:mjs|ts)$/.test(p));
  for(const file of paths){
    const text=readFileSync('src/'+file,'utf8');
    const source=file==='install-test.ts'?text
      .replace("console.info('ImageBouncer install self-test passed')",'')
      .replace("console.error('ImageBouncer install self-test failed')",''):text;
    assert.equal(/\b(?:redis|scheduler|localStorage|sessionStorage|indexedDB|console)\s*[.({,]|node:fs|node:sqlite|\.writeFile\(/.test(source),false,file);
  }
  assert.equal(manifest.server.externalEndpoints,undefined);
  assert.equal(Object.keys(fields).some(name=>/imageUrl|history|retention|cache/i.test(name)),false);
});
test('Filter choices name the current Reddit tabs and distinguish hiding from a public removal reply',()=>{
  for(const key of RULE_KEYS){
    const choices=Object.fromEntries(fields[key].options.map(({value,label}:{value:string;label:string})=>[value,label]));
    assert.match(choices.queue,/Keep visible.*Needs Review/);
    assert.match(choices.hold,/Hide.*Removed/);
    assert.doesNotMatch(choices.hold,/Needs Review|for review/i);
    assert.match(fields[key].helpText,/currently.*only under Removed/);
  }
  assert.ok(fields.removalComment.helpText.includes(ACTION_LABELS.remove));
});
test('Only two actions appear in settings, each with four choices and a safe default',()=>{
  assert.deepEqual(Object.keys(fields),['mode','includePrivate','gate','postAction','commentAction','removalComment']);
  assert.deepEqual(RULE_KEYS,['postAction','commentAction']);
  for(const key of RULE_KEYS){
    assert.equal(fields[key].defaultValue,'review');
    assert.deepEqual(fields[key].options,Object.entries(ACTION_LABELS).map(([value,label])=>({label,value})));
  }
  assert.equal(fields.removalComment.defaultValue,DEFAULT_NOTICE);
  assert.equal(fields.mode.validationEndpoint,'/internal/settings/test');
  assert.equal(fields.removalComment.validationEndpoint,'/internal/settings/notice');
  assert.equal(readRules({postAction:['remove']},'garden').postAction,'remove');
  assert.equal(readRules({postAction:['remove','hold']},'garden').postAction,'review');
  assert.equal(readRules({postAction:'something'},'garden').postAction,'review');
  assert.equal(readRules({postAction:'remove',removalComment:'x'.repeat(501)},'garden').postAction,'review');
  const legacy={postPixel:'remove',commentCreated:'hold',removalComment:'Test'};
  assert.deepEqual(readRules(legacy,'garden'),{postAction:'review',commentAction:'review',removalComment:'Test'});
});
test('Removal template renders the correct community, respects custom replies and rejects unsafe input',()=>{
  const name='My_garden';
  const link='[modmail](https://www.reddit.com/message/compose?to=%2Fr%2FMy_garden)';
  const standard=readRules({},name).removalComment;
  assert.ok(standard.includes('moderators of r/'+name+' by '+link+' to request a review.'));
  assert.equal(renderNotice('  ',name),standard);
  assert.equal(renderNotice('This item was removed under our community’s image policy. Automated checks can make mistakes. If you think this was an error, please contact the moderators by modmail for a review.',name),standard);
  assert.equal(renderNotice('**Appeal** via {modmail} in r/{subreddit}.',name),'**Appeal** via '+link+' in r/My_garden.');
  assert.equal(renderNotice('Custom reply',name),'Custom reply');
  assert.equal(renderNotice('x'.repeat(500),name)?.length,500);
  for(const text of [false,4,'x'.repeat(490)+'{modmail}','Please appeal.\u0001']){
    assert.equal(renderNotice(text,name),undefined);
    assert.equal(readRules({commentAction:'remove',removalComment:text},name).commentAction,'review');
  }
  for(const invalid of ['','garden/other','garden?x=y','garden](bad)']){
    assert.equal(renderNotice('',invalid),undefined);
    assert.equal(readRules({postAction:'remove'},invalid).postAction,'review');
  }
});
test('Any qualifying match uses a single action per item regardless of evidence type or gallery order',()=>{
  const p:Match={image:1,reasons:['possible_synthid']};
  const g:Match={image:2,reasons:['google_ai_parent','ai_composite']};
  const a:Match={image:3,reasons:['google_synthid','ai_created']};
  const r=readRules({postAction:'queue',commentAction:'hold'},'garden');
  for(const matches of [[p],[a],[g],[p,g],[p,g,a],[a,g,p]]){
    assert.equal(chooseAction('t3_abc',matches,r),'queue');
    assert.equal(chooseAction('t1_xyz',matches,r),'hold');
  }
  assert.equal(chooseAction('t3_abc',[],r),'review');
  assert.equal(chooseAction('t1_xyz',[{image:1,reasons:[]}],r),'review');
});
for(const target of ['post','comment'] as const){
  const id=target==='comment'?'t1_xyz':'t3_abc';
  const hints=target==='comment'?comment:post;
  const key=target==='post'?'postAction':'commentAction';
  for(const action of ['queue','hold','remove'] as const){
    test(target+' native '+action+' uses the right full ID and reply identity',async()=>{
      const {scope,cfg,log,call}=fake();
      cfg.rules[key]=action;
      cfg.rules.removalComment='See our rule on generated imagery.';
      const payload=target==='post'?{post:{id,url:testUrl}}:
        {comment:{id,body:comment.body,mediaUrls:comment.attachments}};
      assert.deepEqual(await call('event/'+target+'-create',payload),{});
      assert.deepEqual(log,action==='queue'?[['filter',id,{keep:true}]]:action==='hold'?
        [['filter',id,{keep:false,reason:'ImageBouncer requested moderator review.'}]]:
        [['remove',id,false],['reply',{id,text:cfg.rules.removalComment,runAs:'APP'}]]);
      assert.ok(scope);
      assert.ok(hints);
    });
  }
  test(target+' application, history and composite all use the same action',async()=>{
    for(const mark of ['google_synthid','google_ai_parent','ai_composite'] as const){
      const {cfg,scope,log}=fake();
      cfg.rules[key]='queue';
      scope.check=async()=>({...signed,records:[mark]});
      assert.equal(await automatic(scope,id,hints),'queue');
      assert.equal(log.length,1);
    }
  });
  test(target+' pixel-only actions respect signed-only and selected score threshold',async()=>{
    const {cfg,scope,log}=fake();
    cfg.rules[key]='hold';
    scope.check=async()=>({...hit,pixel:'0.50'});
    assert.equal(await automatic(scope,id,hints),'none');
    cfg.gate='signed';
    assert.equal(await automatic(scope,id,hints),'none');
    cfg.gate='0.50';
    assert.equal(await automatic(scope,id,hints),'hold');
    assert.equal(log.length,1);
  });
}
test('Default, off, manual, wrong subreddit, disabled build and unauthorised requests cannot write',async()=>{
  const {scope,cfg,log,call,requested}=fake();
  assert.equal(await automatic(scope,'t3_abc',post),'none');
  cfg.rules.postAction='remove';
  cfg.mode='manual';
  assert.equal(await automatic(scope,'t3_abc',post),'none');
  cfg.mode='off';
  assert.equal(await automatic(scope,'t3_abc',post),'none');
  assert.equal(await manual(scope,'t3_abc'),undefined);
  cfg.mode='auto';
  await call('event/post-create',{post:{subredditId:'elsewhere',id:'abc',url:testUrl}});
  scope.moderator=async()=>false;
  for(const [path,body] of [['menu/check',{targetId:'t3_abc',location:'post'}],['form/test',{sample:'url',kind:'post',address:testUrl}],['menu/test',menu]] as const){
    assert.match((await call(path,body)).showToast??'',/moderator/);
  }
  assert.deepEqual(log,[]);assert.deepEqual(requested,[]);
  const off=fake(false);off.cfg.rules.postAction='remove';
  await off.call('event/post-create',{post:{id:'abc',url:testUrl}});
  assert.equal(off.requested.length,0);
});
test('Default removal reply and private preview link to this community for posts and comments',async()=>{
  for(const [id,hints,location] of [['t3_abc',post,'post'],['t1_xyz',comment,'comment']] as const){
    const {cfg,call,scope,log,comment:item}=fake();
    cfg.rules=readRules({postAction:'remove',commentAction:'remove'},'garden');
    // Manual checks have no event attachment metadata. Give the comment a direct media reference.
    item.source.body='![img]('+testUrl+')';
    const preview=await call('menu/check',{targetId:id,location});
    const text=cfg.rules.removalComment;
    assert.ok(preview.showForm?.form.description?.includes(text));
    assert.ok(text.includes('r/garden by [modmail](https://www.reddit.com/message/compose?to=%2Fr%2Fgarden)'));
    assert.equal(await automatic(scope,id,location==='comment'?{...hints,body:item.source.body}:hints),'removed');
    assert.deepEqual(log,[['remove',id,false],['reply',{id,text,runAs:'APP'}]]);
  }
});
test('Manual check is private and ephemeral even with automatic removal configured',async()=>{
  const {call,cfg,requested,log}=fake();
  cfg.rules.postAction='remove';
  const first=await call('menu/check',{targetId:'t3_abc',location:'post'});
  assert.match(first.showForm?.form.description??'',/Remove and post/);
  assert.ok(!JSON.stringify(first).includes(testUrl));
  await call('menu/check',{targetId:'t3_abc',location:'post'});
  assert.equal(requested.length,2);assert.deepEqual(log,[]);
});
test('No public reply if removal fails. No repeat removal if a reply fails',async()=>{
  const {scope,log}=fake();
  const api=scope.moderation;
  const fail=async()=>{throw Error('test')};
  assert.equal(await act({...api,remove:fail},'t1_xyz','remove','Test'),'uncertain');
  assert.equal(await act({...api,filter:fail},'t1_xyz','hold','Test'),'uncertain');
  assert.deepEqual(log,[]);
  assert.equal(await act({...api,submitComment:fail},'t1_xyz','remove','Test'),'noReply');
  assert.deepEqual(log,[['remove','t1_xyz',false]]);
});
test('Multiple images and duplicate delivery during processing lead to one removal and one reply',async()=>{
  const {cfg,scope,log,post:item}=fake();
  cfg.rules.postAction='remove';
  item.source.gallery=[testUrl,'https://i.redd.it/another.jpg'];
  assert.deepEqual(extract({gallery:['https://preview.redd.it/title-v0-testmedia.png?width=900',testUrl]}),{urls:[testUrl],unavailable:0});
  const outcome=await Promise.all([automatic(scope,'t3_abc',post),automatic(scope,'t3_abc',post)]);
  assert.deepEqual(outcome.sort(),['none','removed']);
  assert.equal(log.length,2);
});
test('Stale event attachments, protected content, failed reads and partial galleries never cause a write',async()=>{
  for(const cause of ['settings','deleted','approved','self','unknown','late','image','partial','error','read-failed','attachment']){
    const {scope,cfg,log,post:item}=fake();
    cfg.rules.postAction='remove';
    if(cause==='self')item.authorId='t2_app';
    if(cause==='unknown')scope.appId=async()=>undefined;
    if(cause==='attachment')item.source={body:''};
    if(cause==='partial')item.source.gallery=['unsupported'];
    scope.check=async()=>{
      if(cause==='settings')cfg.rules.postAction='hold';
      if(cause==='deleted')scope.current=async()=>undefined;
      if(cause==='approved')item.actionable=false;
      if(cause==='image')item.source.url='https://i.redd.it/other.jpg';
      if(cause==='late')scope.now=()=>24000;
      if(cause==='read-failed')throw Error('hidden');
      if(cause==='error')return {...no,pixel:'0.99',recordStatus:'error'};
      return signed;
    };
    await automatic(scope,'t3_abc',cause==='attachment'?{...post,attachments:[testUrl]}:post);
    assert.equal(log.length,0,cause);
  }
});
test('Settings validation uses generated bytes only, clears them, and catches a bad detector',async()=>{
  const {scope,call,requested,log}=fake();
  let called=0;
  scope.selfTest=async()=>{called++;return false;};
  for(const value of [['off'],['manual'],['auto'],undefined,false]){
    assert.equal((await call('settings/test',{value,isEditing:true})).success,false);
  }
  assert.equal(called,5);
  scope.selfTest=async()=>{called++;return true;};
  assert.deepEqual(await call('settings/test',{value:'off'}),{success:true});
  assert.equal(called,6);
  scope.selfTest=async()=>{throw Error('test failure');};
  assert.equal((await call('settings/test',{})).success,false);
  assert.equal((await call('settings/notice',{value:'x'.repeat(501)})).success,false);
  assert.equal((await call('settings/notice',{value:'x'.repeat(490)+'{modmail}'})).success,false);
  assert.equal((await call('settings/notice',{value:DEFAULT_NOTICE})).success,true);
  assert.equal((await call('settings/notice',{value:''})).success,true);
  const seen:Uint8Array[]=[];
  for(const f of [no,hit,signed]){
    assert.equal(await selfTest(async(data)=>{seen.push(data);return f;}),f===no);
  }
  assert.ok(seen.every(bytes=>bytes.length>0 && bytes.every(x=>x===0)));
  assert.equal(requested.length+log.length,0);
});
test('Examples and test URL never moderate, accept only Reddit images, and enforce permissions',async()=>{
  const {cfg,call,log,requested}=fake();
  cfg.rules.postAction='remove';
  assert.equal((await call('menu/test',menu)).showForm?.name,'test');
  assert.match((await call('menu/test',{...menu,targetId:'t5_other'})).showToast??'',/moderator/);
  for(const sample of ['self','ai_created','google_synthid','ai_composite','google_ai_parent','0.99','0.50','0.14']){
    const v=await call('form/test',{sample:[sample],kind:['post']});
    assert.ok(v.showToast||v.showForm);
    if(sample==='ai_created')assert.match(v.showForm?.form.description??'',/Remove and post/);
  }
  const body={sample:'url',kind:'post',address:testUrl};
  await call('form/test',{...body,address:'https://external.invalid/file.png'});
  assert.deepEqual(requested,[]);
  assert.equal((await call('form/test',body)).showForm?.name,'detail');
  cfg.mode='off';
  assert.ok((await call('form/test',body)).showToast);
  assert.equal(requested.length,1);assert.deepEqual(log,[]);
});
