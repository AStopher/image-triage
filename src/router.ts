import {renderNotice} from './actions.ts';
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
  // The mode is present even when checks are off. Test every time Devvit validates settings.
  app.post('/internal/settings/test',async c=>{
    const success=await getScope().selfTest();
    const reply:SettingsValidationResponse=success?{success:true}:
      {success:false,error:'The detector failed its test image. Check the build before saving.'};
    return c.json(reply);
  });
  app.post('/internal/settings/notice',async c=>{
    const {value}=await c.req.json<{value?:unknown}>();
    // Some validation contexts omit the community name. Budget for the longest supported name.
    const notice=renderNotice(value,getScope().communityName||'x'.repeat(32));
    return c.json(notice?{success:true}:{success:false,error:'Use a valid removal comment of at most 500 characters after expanding the community name and modmail link.'});
  });
  app.post('/internal/event/:kind',async c=>{
    if(!links.enabled)return c.json({});
    const scope=getScope();
    const e=instruction(c.req.param('kind'),await c.req.json<Event>(),scope.sub);
    if(e&&e.action!=='purge')await automatic(scope,e.id,e.hints);
    // Return a plain acknowledgement even for ambiguous writes. Do not replay a removal.
    return c.json({});
  });
  app.post('/internal/menu/about',async c=>c.json(about(links,(await getScope().config()).mode)));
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
    return c.json(result?showStatus(result.s,result.choice,result.notice):toast('Checks are off or this item is unavailable.'));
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
