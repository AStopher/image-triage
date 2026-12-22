/**
 * Compare the offline preview against the installation manifest.
 * Tests DOM interactions and branching, without a browser, network or accounts.
 */
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync('preview.html','utf8');
const settings=JSON.parse(readFileSync('devvit.json','utf8')).settings.subreddit;
assert.doesNotMatch(html,/ModQueue|testOnSave|(?:post|comment)(?:Created|Other|Pixel)/);
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length,1);
assert.match(html,/connect-src 'none'/);
assert.doesNotMatch(html,/<script\b[^>]*\bsrc=|\b(?:sessionStorage|localStorage|indexedDB)\b/i);
assert.doesNotMatch(html,/commentAction|removalComment|publicReply|replyText|Hide and list|Remove and post/);
const script=scripts[0][1];
const nodes=Object.create(null);
class Element {
  constructor(id='',hidden=false){
    this.id=id;
    this.hidden=hidden;
    this.value='';
    this.attrs=new Map();
    this.list=[];
    this.textContent='';
    this.markup='';
    this.open=false;
  }
  setAttribute(key,value){this.attrs.set(key,String(value));}
  getAttribute(key){return this.attrs.get(key);}
  replaceChildren(...nodes){this.list=[...nodes];}
  appendChild(node){this.list.push(node);return node;}
  add(option){if(!this.list.length)this.value=option.value;this.list.push(option);}
  focus(){}
  querySelector(){return this.list.find(el=>el.getAttribute?.('aria-pressed')==='true');}
  showModal(){this.open=true;}
  get innerHTML(){return this.markup;}
  set innerHTML(value){
    this.markup=String(value);
    if(this.id==='inspect'){
      for(const id of ['form','dismiss','again'])delete nodes[id];
      for(const m of this.markup.matchAll(/<button\b[^>]*\bid="([\w-]+)"/g))nodes[m[1]]=new Element(m[1]);
    }
  }
}
class Option {
  constructor(label,value){this.label=String(label);this.value=String(value);}
}
const staticHTML=html.slice(0,html.indexOf('<script>'));
for(const match of staticHTML.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bid="([\w-]+)"[^>]*>/gi)){
  const id=match[1];
  assert.ok(!nodes[id],'Duplicate DOM identifier '+id);
  nodes[id]=new Element(id,/\bhidden\b/.test(match[0]));
}
const get=id=>{
  assert.ok(nodes[id],'Missing DOM target '+id);
  return nodes[id];
};
for(const m of staticHTML.matchAll(/<select\b[^>]*\bid="([\w-]+)"[^>]*>([\s\S]*?)<\/select>/gi)){
  const el=get(m[1]);
  for(const opt of m[2].matchAll(/<option\b[^>]*\bvalue="([^"]+)"[^>]*>([^<]+)<\/option>/gi)){
    el.add(new Option(opt[2],opt[1]));
    if(/\bselected\b/.test(opt[0]))el.value=opt[1];
  }
}
get('rate').value='10';
const document={getElementById:get,createElement:()=>new Element()};
const click=id=>get(id).onclick();
const change=(id,value)=>{const el=get(id);el.value=String(value);el.onchange();};
const codes=['review','queue'];
const targets=['post','comment'];
const gates=['gateSigned','gateStrict','gateBalanced','gateBroad'];
const pageMap={inbox:'queue',moderation:'rules',results:'metrics'};
function page(tab){
  click(tab);
  for(const [id,panel]of Object.entries(pageMap)){
    assert.equal(get(panel).hidden,tab!==id);
    assert.equal(get(id).getAttribute('aria-pressed'),String(tab===id));
  }
}
function expectOutcome(code){
  assert.equal(get('scenarioResult').getAttribute('data-action'),code);
  assert.equal(get('actionName').textContent,get('postAction').list.find(o=>o.value===code).label);
  if(code==='queue')assert.match(get('actionDetail').textContent,/stays visible.*Needs Review/);
  assert.ok(get('actionDetail').textContent.trim().length);
}
try{
  runInNewContext(script,{document,window:{scrollTo(){}},Option,setTimeout(){return 1;},clearTimeout(){}},
    {timeout:5000,codeGeneration:{strings:false,wasm:false}});
  page('moderation');
  for(const name of ['gate','mode','postAction']){
    assert.deepEqual(get(name).list.map(o=>o.value),settings[name].options.map(o=>o.value));
    assert.equal(get(name).value,settings[name].defaultValue);
  }
  assert.equal(settings.commentAction,undefined);
  assert.equal(settings.removalComment,undefined);
  assert.deepEqual(get('postAction').list.map(o=>o.value),codes);
  assert.deepEqual(get('postAction').list.map(o=>o.label),settings.postAction.options.map(o=>o.label));
  assert.equal(get('simEvidence').list.length,10);
  expectOutcome('review');
  assert.match(get('actionDetail').textContent,/checks are off/);

  // Only automatic mode with visible review can send a matching post to moderators.
  change('postAction','queue');
  for(const mode of ['off','manual','auto','off']){
    change('mode',mode);
    expectOutcome(mode==='auto'?'queue':'review');
    assert.equal(get('pixelCaution').hidden,mode!=='auto');
  }
  change('mode','auto');
  for(const obsolete of ['remove','hold','unknown']){
    change('postAction',obsolete);
    expectOutcome('review');
  }

  // Signed evidence always meets the threshold. A missing image blocks the whole post.
  const pixelScores=[0.99,0.50,0.14];
  let scenarios=0;
  for(const code of codes){
    change('postAction',code);
    for(const [i,radio] of gates.entries()){
      const cutoff=get('gate').list[i].value;
      change(radio,cutoff);
      assert.equal(get('gate').value,cutoff);
      assert.equal(get('pixelCaution').hidden,cutoff==='signed'||code!=='queue');
      assert.ok(get('gateNumbers').textContent.includes(cutoff==='signed'?'No pixel check':cutoff));
      for(const id of gates)assert.equal(get(id).checked,id===radio);
      for(const target of targets){
        change('simTarget',target);
        for(const option of get('simEvidence').list){
          change('simEvidence',option.value);
          const index=Number(option.value);
          const signed=index<4||index===7;
          const hit=signed||(index>=4&&index<=6&&pixelScores[index-4]>=Number(cutoff));
          expectOutcome(hit&&target==='post'?code:'review');
          if(target==='comment')assert.match(get('actionDetail').textContent,/manual only/);
          if(target==='comment'||code==='review')assert.match(get('ruleUsed').textContent,/No automatic check/);
          else if(index===9)assert.match(get('actionDetail').textContent,/incomplete/);
          else if(!hit)assert.match(get('actionDetail').textContent,/No evidence/);
          scenarios++;
        }
      }
    }
  }
  assert.equal(scenarios,160);
  click('resetRules');
  assert.equal(get('mode').value,'off');
  assert.equal(get('postAction').value,'review');
  assert.equal(get('simTarget').value,'post');
  assert.equal(get('simEvidence').value,'0');
  assert.equal(get('pixelCaution').hidden,true);
  expectOutcome('review');
  assert.equal(get('gate').value,'0.99');
  assert.equal(get('gateStrict').checked,true);
  console.log('Passed 160 pilot scenarios, manual-only comments, shutdown, obsolete actions and reset.');

  page('inbox');
  assert.equal(get('items').list.length,4);
  change('gate','signed');
  assert.equal(get('gateSigned').checked,true);
  assert.equal(get('gateStrict').checked,false);
  assert.equal(get('items').list.length,3);
  click('form');
  assert.equal(get('native').open,true);
  assert.ok(get('formtitle').textContent.trim().length);
  assert.ok(get('formcopy').textContent.trim().length);
  assert.doesNotMatch(get('formcopy').textContent,/NaN|undefined/);
  get('native').open=false;
  click('dismiss');
  assert.equal(get('items').list.length,2);
  click('reset');
  assert.equal(get('gate').value,'0.99');
  assert.equal(get('items').list.length,4);
  change('gate','0.14');
  assert.equal(get('gateBroad').checked,true);
  assert.equal(get('items').list.length,6);
  get('items').list[2].onclick();
  click('tryRules');
  assert.equal(get('rules').hidden,false);
  assert.equal(get('simTarget').value,'comment');
  assert.equal(get('simEvidence').value,'0');
  page('inbox');
  for(let i=0;i<6;i++)click('dismiss');
  assert.equal(get('items').list.length,0);
  click('again');
  assert.equal(get('items').list.length,4);
  console.log('Passed manual form, simulated dismissal, sample reset and tab visibility.');

  page('results');
  assert.equal(get('dataset').list.length,10);
  assert.match(get('table').innerHTML,/Port 0.99/);
  assert.match(get('table').innerHTML,/0.068%/);
  const positives={fresh:[174,141,63],prior:[71,66,25],unique:[11,11,4]};
  const negatives=[[142,94,41],[142,94,41],[32,15,3],[14,5,0],[2,2,0],
    [84,63,35],[24,14,3],[145,95,42],[118,52,5],[263,147,47]];
  for(const option of get('dataset').list)for(const [kind,hits] of Object.entries(positives)){
    change('dataset',option.value);
    change('positive',kind);
    const result=get('table').innerHTML;
    assert.doesNotMatch(result+get('totals').innerHTML,/NaN|undefined|Infinity/);
    assert.equal(result.split('<tr').length,9);
    assert.equal(get('totals').innerHTML.split('class="total"').length,5);
    const rows=result.split('<tr').slice(-3);
    for(let i=0;i<3;i++){
      const counts=[...rows[i].matchAll(/<span>(\d+) · /g)].map(m=>Number(m[1]));
      assert.deepEqual(counts,[negatives[Number(option.value)][i],hits[i]]);
    }
  }
  get('rate').value='200';
  get('rate').oninput();
  assert.equal(get('pc').textContent,'20.0%');
  console.log('Passed all 30 paired metric combinations and the prevalence slider.');
}catch(e){
  console.error(e.message,String(e.stack).split('\n').filter(line=>line.includes(' at ')).slice(0,3));
  process.exitCode=1;
}
