import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {ACTION_LABELS,chooseAction,readRules,act,type Rules} from '../src/actions.ts';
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
test('Pilot settings and triggers allow only visible post review',()=>{
  assert.deepEqual(Object.keys(fields),['mode','includePrivate','gate','postAction']);
  assert.equal(fields.postAction.defaultValue,'review');
  assert.deepEqual(Object.keys(ACTION_LABELS),['review','queue']);
  assert.deepEqual(fields.postAction.options,Object.entries(ACTION_LABELS).map(([value,label])=>({label,value})));
  assert.match(ACTION_LABELS.queue,/Keep visible.*Needs Review/);
  assert.equal(fields.mode.validationEndpoint,'/internal/settings/test');
  assert.deepEqual(Object.keys(manifest.triggers).sort(),['onAppInstall','onAppUpgrade','onPostCreate','onPostUpdate']);
  assert.equal(manifest.settings.subreddit.mode.defaultValue,'off');
});
test('Retired, missing and malformed settings cannot grant a write',async()=>{
  const {scope,cfg,log,requested}=fake();
  const prior={commentAction:'remove',removalComment:'legacy',postPixel:'queue'};
  for(const postAction of ['remove','hold',true,null,{},undefined,'bad',['queue','remove'],['hold'],['remove']]){
    cfg.rules=readRules({...prior,postAction});
    assert.deepEqual(cfg.rules,{postAction:'review'});
    assert.equal(await automatic(scope,'t3_abc',post),'none');
  }
  for(const postAction of ['queue',['queue']])assert.deepEqual(readRules({...prior,postAction}),{postAction:'queue'});
  assert.deepEqual(log,[]);assert.deepEqual(requested,[]);
});
test('A stale or forged action cannot hide a post, reply or act on a comment',async()=>{
  const {scope,cfg,log,requested}=fake();
  for(const value of ['hold','remove','reply','bogus',undefined]){
    const choice=value as Rules['postAction'];
    cfg.rules.postAction=choice;
    assert.equal(await automatic(scope,'t3_abc',post),'none');
    assert.equal(await act(scope.moderation,'t3_abc',choice),'protected');
  }
  assert.equal(await act(scope.moderation,'t1_xyz','queue'),'protected');
  assert.equal(await act(scope.moderation,'t3_','queue'),'protected');
  assert.deepEqual(log,[]);assert.deepEqual(requested,[]);
});
test('Queue selection cannot act on comments, non-matches or empty reasons',()=>{
  const match:Match={image:1,reasons:['possible_synthid']};
  const rules=readRules({postAction:'queue'});
  assert.equal(chooseAction('t3_abc',[match],rules),'queue');
  assert.equal(chooseAction('t1_xyz',[match],rules),'review');
  assert.equal(chooseAction('t3_abc',[],rules),'review');
  assert.equal(chooseAction('t3_abc',[{image:1,reasons:[]}],rules),'review');
});
for(const kind of ['create','update']){
  test('Post '+kind+' sends only the post ID and keep true on a match',async()=>{
    const {cfg,log,call}=fake();
    cfg.rules.postAction='queue';
    await call('event/post-'+kind,{post:{id:'t3_abc',url:testUrl}});
    assert.deepEqual(log,[['filter','t3_abc',{keep:true}]]);
  });
  test('Even a stale comment '+kind+' trigger never fetches or filters',async()=>{
    const {cfg,log,call,requested,scope}=fake();
    Object.assign(cfg.rules,{postAction:'queue',commentAction:'queue'});
    await call('event/comment-'+kind,{comment:{id:'t1_xyz',body:comment.body,mediaUrls:comment.attachments}});
    assert.equal(await automatic(scope,'t1_xyz',comment),'none');
    assert.deepEqual(log,[]);assert.deepEqual(requested,[]);
  });
}
test('Each supported signed declaration can only request visible post review',async()=>{
  for(const mark of ['ai_created','google_synthid','google_ai_parent','ai_composite'] as const){
    const {cfg,scope,log}=fake();
    cfg.rules.postAction='queue';
    scope.check=async()=>({...signed,records:[mark]});
    assert.equal(await automatic(scope,'t3_abc',post),'queue');
    assert.deepEqual(log,[['filter','t3_abc',{keep:true}]]);
  }
});
test('Pixel matching respects signed-only mode and the chosen threshold',async()=>{
  const {cfg,scope,log}=fake();cfg.rules.postAction='queue';
  scope.check=async()=>({...hit,pixel:'0.50'});
  assert.equal(await automatic(scope,'t3_abc',post),'none');
  cfg.gate='signed';
  assert.equal(await automatic(scope,'t3_abc',post),'none');
  cfg.gate='0.50';
  assert.equal(await automatic(scope,'t3_abc',post),'queue');
  assert.deepEqual(log,[['filter','t3_abc',{keep:true}]]);
});
test('Default, off, manual, wrong subreddit, disabled build and unauthorised requests cannot write',async()=>{
  const {scope,cfg,log,call,requested}=fake();
  assert.equal(await automatic(scope,'t3_abc',post),'none');
  cfg.rules.postAction='queue';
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
  const off=fake(false);off.cfg.rules.postAction='queue';
  await off.call('event/post-create',{post:{id:'abc',url:testUrl}});
  assert.equal(off.requested.length,0);
});
test('Uncertain filter calls are never retried or replaced by another write',async()=>{
  const {cfg,scope}=fake();
  cfg.rules.postAction='queue';
  let calls=0;
  scope.moderation.filter=async()=>{calls++;throw Error('unavailable');};
  assert.equal(await automatic(scope,'t3_abc',post),'uncertain');
  assert.equal(calls,1);
});
test('The About menu exposes policy links even with unavailable settings',async()=>{
  const {scope,call,log}=fake();
  scope.config=async()=>{throw Error('unavailable');};
  assert.equal((await call('menu/about',menu)).showForm?.name,'about');
  assert.deepEqual(await call('form/about',{choice:['privacy']}),{navigateTo:'https://operator.sample.dev/p'});
  assert.deepEqual(await call('form/about',{choice:['terms']}),{navigateTo:'https://operator.sample.dev/t'});
  assert.deepEqual(log,[]);
});
test('Manual check is private and ephemeral even with automatic visible review configured',async()=>{
  const {call,cfg,requested,log}=fake();
  cfg.rules.postAction='queue';
  const first=await call('menu/check',{targetId:'t3_abc',location:'post'});
  assert.match(first.showForm?.form.description??'',/Keep visible.*Needs Review/);
  assert.ok(!JSON.stringify(first).includes(testUrl));
  await call('menu/check',{targetId:'t3_abc',location:'post'});
  assert.equal(requested.length,2);assert.deepEqual(log,[]);
});
test('Multiple images and duplicate delivery during processing lead to one visible filter per worker',async()=>{
  const {cfg,scope,log,post:item}=fake();
  cfg.rules.postAction='queue';
  item.source.gallery=[testUrl,'https://i.redd.it/another.jpg'];
  assert.deepEqual(extract({gallery:['https://preview.redd.it/title-v0-testmedia.png?width=900',testUrl]}),{urls:[testUrl],unavailable:0});
  const outcome=await Promise.all([automatic(scope,'t3_abc',post),automatic(scope,'t3_abc',post)]);
  assert.deepEqual(outcome.sort(),['none','queue']);
  assert.deepEqual(log,[['filter','t3_abc',{keep:true}]]);
});
test('Stale event attachments, protected content, failed reads and partial galleries never cause a write',async()=>{
  for(const cause of ['settings','deleted','approved','self','unknown','late','image','partial','error','read-failed','attachment']){
    const {scope,cfg,log,post:item}=fake();
    cfg.rules.postAction='queue';
    if(cause==='self')item.authorId='t2_app';
    if(cause==='unknown')scope.appId=async()=>undefined;
    if(cause==='attachment')item.source={body:''};
    if(cause==='partial')item.source.gallery=['unsupported'];
    scope.check=async()=>{
      if(cause==='settings')cfg.rules.postAction='review';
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
for(const outcome of ['failure','exception','pass']){
  test('Settings always test the detector and Off is available on '+outcome,async()=>{
    const {scope,call,requested,log}=fake();
    let called=0;
    scope.selfTest=async()=>{called++;if(outcome==='exception')throw Error('failed');return outcome==='pass';};
    const values=['off',['off'],'manual',['manual'],'auto',['auto'],['off','auto'],undefined,false];
    for(const value of values){
      const stop=value==='off'||Array.isArray(value)&&value.length===1&&value[0]==='off';
      assert.equal((await call('settings/test',{value,isEditing:true})).success,stop||outcome==='pass');
    }
    assert.equal(called,values.length);
    assert.equal(requested.length+log.length,0);
  });
}
test('Off is available even if the detector promise stalls',{timeout:3500},async()=>{
  const {scope,call}=fake();
  scope.selfTest=()=>new Promise(()=>{});
  assert.equal((await call('settings/test',{value:['off']})).success,true);
});
test('An emergency stop during a scan cancels the pending queue action',async()=>{
  const {cfg,scope,log}=fake();
  cfg.rules.postAction='queue';
  scope.check=async()=>{cfg.mode='off';return hit;};
  assert.equal(await automatic(scope,'t3_abc',post),'changed');
  assert.deepEqual(log,[]);
});
test('Shutdown during the final content read also cancels filtering',async()=>{
  const {cfg,scope,log}=fake();
  cfg.rules.postAction='queue';
  const read=scope.current;
  let count=0;
  scope.current=async(id,priv)=>{
    if(++count===2)cfg.mode='off';
    return read(id,priv);
  };
  assert.equal(await automatic(scope,'t3_abc',post),'changed');
  assert.equal(count,2);assert.deepEqual(log,[]);
});
test('A detector check uses a generated fixture and clears its bytes',async()=>{
  const seen:Uint8Array[]=[];
  for(const f of [no,hit,signed]){
    assert.equal(await selfTest(async(data)=>{seen.push(data);return f;}),f===no);
  }
  assert.ok(seen.every(bytes=>bytes.length>0 && bytes.every(x=>x===0)));
});
test('Examples and test URL never moderate, accept only Reddit images, and enforce permissions',async()=>{
  const {cfg,call,log,requested}=fake();
  cfg.rules.postAction='queue';
  assert.equal((await call('menu/test',menu)).showForm?.name,'test');
  assert.match((await call('menu/test',{...menu,targetId:'t5_other'})).showToast??'',/moderator/);
  for(const sample of ['self','ai_created','google_synthid','ai_composite','google_ai_parent','0.99','0.50','0.14']){
    const v=await call('form/test',{sample:[sample],kind:['post']});
    assert.ok(v.showToast||v.showForm);
    if(sample==='ai_created')assert.match(v.showForm?.form.description??'',/Keep visible.*Needs Review/);
  }
  const body={sample:'url',kind:'post',address:testUrl};
  await call('form/test',{...body,address:'https://external.invalid/file.png'});
  assert.deepEqual(requested,[]);
  assert.equal((await call('form/test',body)).showForm?.name,'detail');
  cfg.mode='off';
  assert.ok((await call('form/test',body)).showToast);
  assert.equal(requested.length,1);assert.deepEqual(log,[]);
});
