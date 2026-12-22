import {getRequestListener} from '@hono/node-server';
import {context,createServer,getServerPort,reddit,settings} from '@devvit/web/server';
import {canReview,policy} from './core.ts';
import {readRules,type RawRules} from './actions.ts';
import {scan} from './http.ts';
import {detectImage} from './local/detect.ts';
import {allowedCommunity,loadCurrent} from './reader.ts';
import {createRouter} from './router.ts';
import {selfTest} from './self-test.ts';
import type {Scope} from './ui.ts';
import deployment from './deployment.json' with {type:'json'};

function scope():Scope{
  const sub=context.subredditId, name=context.subredditName;
  return {
    sub,communityName:name,now:Date.now,moderation:{filter:(id,options)=>reddit.filter(id,options)},
    async moderator(){
      if(!context.userId||!name)return false;
      const user=await reddit.getCurrentUser();
      return !!user && user.id===context.userId &&
        canReview(context.userId,user.id,await user.getModPermissionsForSubreddit(name));
    },
    async config(){
      const s=await settings.getAll<RawRules & {mode?:unknown;gate?:unknown;includePrivate?:boolean}>();
      const includePrivate=s.includePrivate===true;
      const candidate=policy(s.mode,s.gate);
      if(!deployment.enabled || (candidate.mode!=='off' &&
        !allowedCommunity(await reddit.getCurrentSubreddit(),sub,includePrivate)))candidate.mode='off';
      return {...candidate,rules:readRules(s),includePrivate};
    },
    async appId(){return (await reddit.getAppUser())?.id;},
    async current(id,priv){return loadCurrent(reddit,sub,id,priv);},
    async check(url,gate){
      if(!deployment.enabled)throw Error('Media access disabled');
      return scan(url,(data,mime)=>detectImage(data,mime,gate==='signed'));
    },
    selfTest:()=>selfTest(detectImage)
  };
}
const app=createRouter(scope,deployment);
createServer(getRequestListener(app.fetch)).listen(getServerPort());
