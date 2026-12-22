import {installationTest} from './install-test.ts';
import {Hono} from 'hono';
import type {MenuItemRequest,SettingsValidationResponse} from '@devvit/web/shared';
import {isItem,selection} from './core.ts';
import {automatic,manual} from './engine.ts';
import {instruction,isComment,type Event} from './reader.ts';
import {about,disabled,showStatus,toast,testForm,testRules,type Scope,type Links} from './ui.ts';

export function createRouter(getScope:()=>Scope,links:Links) {
  const app=new Hono();
  const denied=toast('This tool requires moderator permission to manage posts here.');
  app.onError((_error,c)=>{
    if(c.req.path.startsWith('/internal/settings/'))return c.json({success:false,error:'Validation failed. Try again.'});
    if(c.req.path.startsWith('/internal/event/'))return c.json({});
    return c.json(toast('Image checks are temporarily unavailable.'));
  });
  for(const name of ['install','upgrade']){
    app.post('/internal/lifecycle/'+name,async c=>{
      await installationTest(()=>getScope().selfTest());
      return c.json({});
    });
  }
  // Always exercise the generated fixture. Only an explicit Off selection
  // can be saved on detector failure. Bound the wait for a stalled check.
  app.post('/internal/settings/test',async c=>{
    const data=await c.req.json<{value?:unknown}>();
    const stopping=selection(data?.value)==='off';
    let timer:ReturnType<typeof setTimeout>|undefined;
    let passed=false;
    try{
      const check=getScope().selfTest();
      passed=stopping?await Promise.race([check,new Promise<boolean>(resolve=>{
        timer=setTimeout(()=>resolve(false),1000);
      })]):await check;
    }catch{
      // No detector exception should block an emergency stop.
    }finally{if(timer!==undefined)clearTimeout(timer);}
    const reply:SettingsValidationResponse=stopping||passed===true?{success:true}:
      {success:false,error:'The detector test failed. Choose Off to stop checks or try again after fixing the detector.'};
    return c.json(reply);
  });
  app.post('/internal/event/:kind',async c=>{
    if(!links.enabled||!['post-create','post-update'].includes(c.req.param('kind')))return c.json({});
    const scope=getScope();
    const e=instruction(c.req.param('kind'),await c.req.json<Event>(),scope.sub);
    if(e)await automatic(scope,e.id,e.hints);
    // Acknowledge even an uncertain filter result without replaying the write.
    return c.json({});
  });
  app.post('/internal/menu/about',async c=>{
    // The policy links must still be accessible if settings are unavailable.
    const cfg=await getScope().config().catch(()=>undefined);
    return c.json(about(links,cfg?.mode,cfg?.rules.postAction));
  });
  app.post('/internal/form/about',async c=>{
    const key=selection((await c.req.json<{choice:unknown}>()).choice);
    return c.json(links.enabled && (key==='terms'||key==='privacy')?{navigateTo:links[key]}:toast('No policy link is available.'));
  });
  app.post('/internal/menu/check',async c=>{
    const scope=getScope();
    if(!await scope.moderator())return c.json(denied);
    if(!links.enabled)return c.json(toast(disabled));
    const {targetId,location}=await c.req.json<MenuItemRequest>();
    if(!isItem(targetId)||location!==(isComment(targetId)?'comment':'post'))return c.json(toast('Invalid target.'));
    const result=await manual(scope,targetId);
    return c.json(result?showStatus(result.s,result.choice):toast('Checks are off or this item is unavailable.'));
  });
  app.post('/internal/menu/test',async c=>{
    const scope=getScope();
    const {targetId,location}=await c.req.json<MenuItemRequest>();
    if(!await scope.moderator()||targetId!==scope.sub||location!=='subreddit')return c.json(denied);
    return c.json(testForm());
  });
  app.post('/internal/form/test',async c=>{
    const scope=getScope();
    if(!await scope.moderator())return c.json(denied);
    return c.json(await testRules(scope,await c.req.json<Record<string,unknown>>(),links));
  });
  app.post('/internal/form/detail',async c=>{
    if(!await getScope().moderator())return c.json(denied);
    return c.json((await c.req.json<{again?:unknown}>()).again===true?testForm():toast('Check closed.'));
  });
  return app;
}
