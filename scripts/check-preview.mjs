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
assert.match(html,/<textarea\b(?=[^>]*\bid="removalComment")(?=[^>]*\bmaxlength="500")[^>]*>/);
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
    assert.notEqual(this.id,'replyText','A moderator message was inserted as HTML');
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
const edit=value=>{get('removalComment').value=value;get('removalComment').oninput();};
const codes=['review','queue','hold','remove'];
const targets=['post','comment'];
const keys=targets.map(t=>t+'Action');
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
  assert.equal(get('publicReply').hidden,code!=='remove');
  if(code!=='remove')assert.equal(get('replyText').textContent,'');
  if(code==='queue')assert.match(get('actionDetail').textContent,/stays visible.*Needs Review/);
  if(code==='hold')assert.match(get('actionDetail').textContent,/hides the item.*only under Removed/);
  if(code==='review')assert.match(get('actionDetail').textContent,/no action/);
}
try{
  runInNewContext(script,{document,window:{scrollTo(){}},Option,setTimeout(){return 1;},clearTimeout(){}},
    {timeout:5000,codeGeneration:{strings:false,wasm:false}});
  page('moderation');
  const defaultMessage=get('removalComment').value;
  assert.equal(defaultMessage,settings.removalComment.defaultValue);
  const link='[modmail](https://www.reddit.com/message/compose?to=%2Fr%2Fgarden)';
  const defaultReply=defaultMessage.replaceAll('{subreddit}','garden').replaceAll('{modmail}',link);
  assert.ok(defaultReply.includes('r/garden') && defaultReply.includes(link));
  assert.equal(get('simEvidence').list.length,10);
  assert.deepEqual(get('gate').list.map(o=>o.value),settings.gate.options.map(o=>o.value));
  assert.equal(get('gate').value,settings.gate.defaultValue);
  expectOutcome('review');
  for(const k of keys){
    assert.equal(get(k).value,'review');
    assert.deepEqual(get(k).list.map(o=>o.value),codes);
    assert.deepEqual(get(k).list.map(o=>o.label),settings[k].options.map(o=>o.label));
  }
  for(const k of keys){
    for(const code of codes){
      change(k,code);
      assert.equal(get('simTarget').value,k.startsWith('post')?'post':'comment');
      expectOutcome(code);
      assert.equal(get('pixelCaution').hidden,code!=='remove'&&code!=='hold');
      if(code==='remove')assert.equal(get('replyText').textContent,defaultReply);
    }
    change(k,'review');
  }

  // The two actions depend only on content type once the threshold is met.
  // Signed evidence always qualifies. Missing evidence and partial checks never do.
  change('postAction','queue');
  change('commentAction','hold');
  const pixelScores=[0.99,0.50,0.14];
  for(const [i,radio] of gates.entries()){
    const cutoff=get('gate').list[i].value;
    change(radio,cutoff);
    assert.equal(get('gate').value,cutoff);
    assert.equal(get('pixelCaution').hidden,cutoff==='signed');
    assert.ok(get('gateNumbers').textContent.includes(cutoff==='signed'?'No pixel check':cutoff));
    for(const id of gates)assert.equal(get(id).checked,id===radio);
    for(const target of targets){
      change('simTarget',target);
      for(const option of get('simEvidence').list){
        change('simEvidence',option.value);
        const index=Number(option.value);
        const signed=index<4||index===7;
        const hit=signed||(index>=4&&index<=6&&pixelScores[index-4]>=Number(cutoff));
        expectOutcome(hit?(target==='post'?'queue':'hold'):'review');
      }
    }
  }
  change('simEvidence','0');
  change('postAction','remove');
  const markup='<img src=x onerror=alert(1)> & **Markdown**'+String.fromCharCode(10)+'Use modmail.';
  edit(markup);
  expectOutcome('remove');
  assert.equal(get('replyText').textContent,markup);
  assert.equal(get('replyText').innerHTML,'');
  assert.ok(!Object.values(nodes).some(node=>node.innerHTML.includes(markup)));
  edit('  ');
  assert.equal(get('replyText').textContent,defaultReply);
  edit('x'.repeat(500));
  expectOutcome('remove');
  assert.equal(get('replyText').textContent.length,500);
  assert.equal(get('noticeLength').textContent,'500 / 500');
  // An overlong value can only be injected programmatically past maxlength.
  edit('x'.repeat(501));
  expectOutcome('review');
  assert.equal(get('noticeWarning').hidden,false);
  edit('x'.repeat(469)+'{modmail}');
  expectOutcome('review');
  assert.equal(get('removalComment').getAttribute('aria-invalid'),'true');
  edit('Contact r/{subreddit} via {modmail}.');
  expectOutcome('remove');
  assert.equal(get('replyText').textContent,'Contact r/garden via '+link+'.');
  assert.equal(get('noticeWarning').hidden,true);
  click('restoreComment');
  expectOutcome('remove');
  assert.equal(get('replyText').textContent,defaultReply);
  edit('A different message');
  click('resetRules');
  for(const key of keys)assert.equal(get(key).value,'review');
  assert.equal(get('removalComment').value,defaultMessage);
  assert.equal(get('simTarget').value,'post');
  assert.equal(get('simEvidence').value,'0');
  assert.equal(get('pixelCaution').hidden,true);
  expectOutcome('review');
  assert.equal(get('gate').value,'0.99');
  assert.equal(get('gateStrict').checked,true);
  console.log('Passed 8 action selections, 80 threshold and content scenarios, reply safety, length and reset.');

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
