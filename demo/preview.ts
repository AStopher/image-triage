import {evidence, labels, type Finding, type Gate, type Evidence, type Summary} from '../src/core.ts';
import {chooseAction, DEFAULT_NOTICE, renderNotice, ACTION_LABELS, readRules, RULE_KEYS, type ActionCode, type Rules} from '../src/actions.ts';
import {showStatus} from '../src/ui.ts';

const byId = <T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const button = (id:string)=>byId<HTMLButtonElement>(id);
const select = (id:string)=>byId<HTMLSelectElement>(id);
const count = (n:number)=>n.toLocaleString('en-US');
const attr = (element:HTMLElement,on:boolean)=>element.setAttribute('aria-pressed',String(on));
const chips = ['#173f35','#1f6657','#a94837','#e8ca8a','#f3e8ce'];
const circle = (x:number,y:number,r:number,color:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
const rect = (x:number,y:number,w:number,h:number,c:string)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>';
const repeat = (n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('');
function art(i:number) {
  let shapes='';
  if (i===0) {
    shapes=rect(0,0,660,210,'#ecd9ad') + circle(371,68,43,'#dc704c')+
      '<path fill="#99b6ad" d="M0 55 92 83 148 53 222 93 303 45 459 112 502 61 580 72 660 38V210H0"/> '+
      '<path fill="#47726b" d="M0 78 42 56 100 70 162 116 215 92 286 130 379 96 473 109 527 76 603 100 660 84V210H0"/>'+
      '<path fill="#90bdb6" d="M0 129Q340 139 660 129V210H0"/>'+
      repeat(9,n=>rect(335+(n%3)*14,137+7*n,75-(n%4)*13,2,'#eadab7'))+
      '<path fill="#143e36" d="M0 108 225 159 143 168 278 185 334 210H0M660 132 500 153 595 164 430 210H660"/>'+
      repeat(33,n=>{const x=n<19?n*11:660-(n-19)*11;const h=29+((n*51)%43);const y=n<19?126+n*2.3:139+(n-19)*1.65;return '<path fill="#143e36" d="M'+(x-15)+' '+y+'l15 -'+h+' 15 '+h+'Z"/>';});
  } else if (i===1 || i===5) {
    const colors=i===1?['#f2d9ac','#973d2d','#d57749','#233f46']:['#eaddc1','#605f93','#ded3ba','#d2866c'];
    shapes=rect(0,0,660,210,colors[0]!)+repeat(14,n=>repeat(5,j=>{
      const x=55*n,y=55*j,fill=colors[(n+j)%2?3:1];
      return '<g transform="translate('+x+' '+y+')"><path d="M0 0Q55 0 55 55Q0 55 0 0Z" fill="'+fill+'"/>'+
        '<path d="M0 55Q0 0 55 0Q55 55 0 55Z" fill="'+colors[2]+'" opacity=".75"/>'+circle(27.5,27.5,7,colors[0]!)+'</g>';
    }));
  } else if(i===2) {
    shapes=rect(0,0,660,210,'#e8e0c8')+repeat(13,n=>{
      const x=10+53*n,y=80+(n*17)%84;
      return '<g transform="translate('+x+' '+y+') rotate('+(n%2?17:-17)+')">'+
        '<path stroke="#1a5c43" stroke-width="4" d="M0 0v160"/><path fill="#40775f" d="M0 77Q-55 50 -43 33Q-10 28 0 77M0 55Q9 10 38 16Q48 40 0 55"/>'+
        repeat(8,k=>'<ellipse cy="-22" rx="12" ry="24" transform="rotate('+45*k+')" fill="'+(n%2?'#cb6241':'#eeaf57')+'"/>')+circle(0,0,10,'#633726')+'</g>';
    });
  } else if(i===3) {
    shapes=rect(0,0,660,210,'#acbfca') + circle(298,83,53,'#f3d6b3') + repeat(23,n=>{
      const y=45+(n*59)%90;
      return rect(31*n,y,30,210,chips[n%3]!)+repeat(8,k=>rect(31*n+6,y+12+k*15,14,5,k%2?'#eca872':'#e6cfaa'));
    }) + rect(0,192,660,18,'#204845');
  } else {
    shapes=rect(0,0,660,210,'#dd9c73')+repeat(18,n=>'<path d="M-30 '+(n*16)+'Q225 '+(n*13-110)+' 362 '+(n*17)+'T720 '+(n*16-4)+'" stroke="'+chips[n%5]+'" fill="none" stroke-width="14"/>');
  }
  return '<svg viewBox="0 0 660 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+shapes+'</svg>';
}
type Sample = {name:string; kind:'Post'|'Comment';media:string;position:number; checked:number; skipped:number; result:Finding};
const cases:Sample[]=[
  {name:'Dawn at the lake',kind:'Post',media:'Single image',position:1,checked:1,skipped:0,
    result:{schema:1,pixel:'0.14',records:['google_synthid','ai_created'],recordStatus:'trusted'}},
  {name:'Terracotta tile study',kind:'Post',media:'Image 2 of 3',position:2,checked:2,skipped:1,
    result:{schema:1,pixel:'0.99',records:[],recordStatus:'absent'}},
  {name:'Wildflower print',kind:'Comment',media:'Inline image',position:1,checked:1,skipped:0,
    result:{schema:1,pixel:null,records:['ai_created'],recordStatus:'trusted'}},
  {name:'City in the evening',kind:'Post',media:'Single image',position:1,checked:1,skipped:0,
    result:{schema:1,pixel:null,records:['google_ai_parent'],recordStatus:'trusted'}},
  {name:'Festival poster',kind:'Comment',media:'Inline image',position:1,checked:1,skipped:0,
    result:{schema:1,pixel:'0.50',records:[],recordStatus:'absent'}},
  {name:'Pattern in plum',kind:'Post',media:'Single image',position:1,checked:1,skipped:0,
    result:{schema:1,pixel:'0.14',records:[],recordStatus:'unverified'}}
];
const descriptions:Record<Evidence,string>={
  google_synthid:'The active, file-bound record says Google applied its invisible watermark. A watermark can also be applied during editing.',
  ai_created:'A verified creation action declares that a trained generative model produced the image.',
  google_ai_parent:'The signed source record describes AI creation and watermark application before a later export. It does not establish what survived in the final pixels.',
  ai_composite:'The signed edit record declares AI content in a composite. It may affect only part of the work.',
  possible_synthid:'The original score passed the chosen cutoff and the second classifier agreed. The score cannot establish how likely it is that AI generated this image.'
};
const trade:Record<Gate,string>={
  signed:'Only signed claims of AI use qualify. Unsigned images can be missed.',
  '0.99':'Signed records and the strongest pixel matches. Fewer false alarms, more missed watermarks.',
  '0.50':'Signed records and more pixel matches. More genuine images may be flagged than at 0.99.',
  '0.14':'Signed records and the widest range of pixel matches. This setting produced the most false alarms.'
};
const counts:Record<Gate,string>={
  signed:'No pixel check. A missing signature cannot establish who created the image.',
  '0.99':'Pixel test at 0.99 flagged 41 of 59,891 controls and detected 63 of 279 images with signed watermark records.',
  '0.50':'Pixel test at 0.50 flagged 94 of 59,891 controls and detected 141 of 279 images with signed watermark records.',
  '0.14':'Pixel test at 0.14 flagged 142 of 59,891 controls and detected 174 of 279 images with signed watermark records.'
};
const thresholdInputs:Record<Gate,string>={signed:'gateSigned','0.99':'gateStrict','0.50':'gateBalanced','0.14':'gateBroad'};
const dismissed = new Set<number>();
let active=0;
let timer:ReturnType<typeof setTimeout>;
function notify(message:string) {
  const notice=byId('notice');notice.textContent=message;notice.hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,2800);
}
function segment(tab:'inbox'|'moderation'|'results') {
  byId('queue').hidden=tab!=='inbox';byId('metrics').hidden=tab!=='results';
  byId('rules').hidden=tab!=='moderation';attr(button('moderation'),tab==='moderation');
  attr(button('inbox'),tab==='inbox');attr(button('results'),tab==='results');
  window.scrollTo({top:0});
}
const gate=()=>select('gate').value as Gate;
function reset() {
  dismissed.clear();active=0;setThreshold('0.99');
  byId('items').scrollLeft=0;notify('Examples restored');
}
function draw() {
  const g=gate();
  byId('trade').textContent=trade[g];
  const visible=cases.map((s,i)=>({s,i,reasons:evidence(s.result,g)})).filter(v=>v.reasons.length&&!dismissed.has(v.i));
  if (!visible.some(v=>v.i===active)) active=visible[0]?.i ?? -1;
  const list=byId('items'), panel=byId('inspect');
  list.replaceChildren();
  for (const {s,i,reasons} of visible) {
    const btn=document.createElement('button');btn.className='item';attr(btn,active===i);
    const pixel=reasons[0]==='possible_synthid';
    const txt=pixel?'Pixel match':reasons[0]==='google_ai_parent'?'Signed AI source':reasons[0]==='ai_created'?'Signed AI generation':'Signed Google record';
    btn.innerHTML='<span class="mini">'+art(i)+'</span><span><span class="kind">Example '+s.kind.toLowerCase()+'</span><span class="title">'+s.name+'</span><span class="e '+(pixel?'warn':'')+'">'+txt+'</span></span>';
    btn.onclick=()=>{active=i;draw();list.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({preventScroll:true});};
    list.appendChild(btn);
  }
  if (!visible.length) {
    panel.innerHTML='<div class="empty"><h2>No examples to show</h2><p>All matches for this setting have been hidden.</p><button class="light" id="again">Start again</button></div>';
    button('again').onclick=reset;return;
  }
  const {s,i,reasons}=visible.find(v=>v.i===active)!;
  const pixel=reasons[0]==='possible_synthid';
  const details = reasons.map(reason=>{
    const flag=reason==='possible_synthid';
    return '<div class="reason"><span aria-hidden="true" class="'+(flag?'warn':'')+'">'+(flag?'?':'✓')+'</span><div><h3>'+labels[reason]+'</h3><p>'+descriptions[reason]+'</p></div></div>';
  }).join('');
  const warn=pixel?'Repeating patterns can trigger false alarms. Check the image and context before drawing conclusions.':
    'The record describes an operation on the image. It cannot tell you who posted it or whether a community rule was broken.';
  panel.innerHTML='<div class="row head"><div><p class="meta">'+s.kind+' · Manual example</p><h2>'+s.name+'</h2></div>'+
    '<span class="badge '+(pixel?'warn':'')+'">'+(pixel?'Unconfirmed pattern':'Signed evidence')+'</span></div>'+
    '<div class="art">'+art(i)+'<span class="index">'+s.media+'</span></div><div class="caption">Illustrative artwork · '+s.checked+' checked · '+s.skipped+' unavailable</div>'+
    details+'<div class="caveat '+(pixel?'warn':'')+'">'+warn+'</div>'+
    '<div class="actions"><button id="form" class="light">View form text</button><button id="dismiss" class="primary">Dismiss example</button></div>';
  button('dismiss').onclick=()=>{dismissed.add(i);draw();notify('Example hidden on this page only');};
  button('form').onclick=()=>{
    const record:Summary={id:s.kind==='Comment'?'t1_example':'t3_example',checked:s.checked,skipped:s.skipped,
      invalidRecords:s.result.recordStatus==='unverified'?1:0,gate:g,matches:[{image:s.position,reasons}]};
    const response=showStatus(record),form=response.showForm?.form;
    byId('formtitle').textContent=form?.title ?? 'Manual check';
    byId('formcopy').textContent=form?.description ?? (typeof response.showToast==='string'?response.showToast:'');
    const first=form?.fields?.[0];
    const options=byId('formoptions');
    options.replaceChildren();
    options.hidden=first?.type!=='select';
    if(first?.type==='select')for(const row of first.options){
      const option=document.createElement('span');
      option.textContent=row.label;
      options.appendChild(option);
    }
    byId<HTMLDialogElement>('native').showModal();
  };
}
button('reset').onclick=reset;
button('inbox').onclick=()=>segment('inbox');
button('results').onclick=()=>{segment('results');compare();};
// These scenarios use the same threshold and action logic as the app. Some
// share the sample findings so switching tabs preserves the exact example.
type Scenario = {name:string; art:number; finding:Finding; skipped?:number};
const scenarios:Scenario[]=[
  {name:'Signed creation',art:2,finding:cases[2]!.result},
  {name:'Signed watermark',art:0,finding:{schema:1,pixel:null,records:['google_synthid'],recordStatus:'trusted'}},
  {name:'Signed composite',art:4,finding:{schema:1,pixel:null,records:['ai_composite'],recordStatus:'trusted'}},
  {name:'Signed AI source',art:3,finding:cases[3]!.result},
  {name:'Pixels · strict',art:1,finding:{schema:1,pixel:'0.99',records:[],recordStatus:'absent'}},
  {name:'Pixels · balanced',art:4,finding:cases[4]!.result},
  {name:'Pixels · broad',art:5,finding:cases[5]!.result},
  {name:'Signed + pixels',art:0,finding:cases[0]!.result},
  {name:'No evidence',art:3,finding:{schema:1,pixel:null,records:[],recordStatus:'absent'}},
  {name:'Incomplete check',art:1,finding:cases[1]!.result,skipped:cases[1]!.skipped}
];
const codes:ActionCode[]=['review','queue','hold','remove'];
const textBox=byId<HTMLTextAreaElement>('removalComment');
const sampleTarget=select('simTarget');
const sampleSignal=select('simEvidence');
const community='garden';
const consequences:Record<ActionCode,string>={
  review:'The app takes no action. The item stays visible and the result is discarded.',
  queue:'Reddit adds the item to the mod queue. It stays visible and no reply is posted.',
  hold:'Reddit hides the item and sends it to the mod queue for review. No reply is posted.',
  remove:'After removing the item, ImageBouncer posts the public reply below.'
};
function simulate() {
  const scenario=scenarios[Number(sampleSignal.value)] ?? scenarios[0]!;
  const isComment=sampleTarget.value==='comment';
  const g=gate();
  const rules:Rules=readRules({
    postAction:select('postAction').value,commentAction:select('commentAction').value,
    removalComment:textBox.value
  },community);
  const reasons=evidence(scenario.finding,g);
  const eligible=reasons.length>0&&!scenario.skipped;
  const code=eligible?chooseAction(isComment?'t1_example':'t3_example',[{image:1,reasons}],rules):'review';
  const risk=(a:ActionCode)=>a==='hold'||a==='remove';
  byId('pixelCaution').hidden=g==='signed'||(!risk(rules.postAction)&&!risk(rules.commentAction));
  const reply=renderNotice(textBox.value,community);
  byId('noticeWarning').hidden=reply!==undefined;
  textBox.setAttribute('aria-invalid',String(reply===undefined));
  byId('noticeLength').textContent=reply===undefined?'Check reply':reply.length+' / 500';
  byId('scenarioArt').innerHTML=art(scenario.art);
  const signal=scenario.skipped?'Check incomplete':!eligible?'No match':reasons.includes('possible_synthid')?
    (reasons.length>1?'Signed + pixels':'Pixel match'):'Signed record';
  byId('ruleUsed').textContent=(isComment?'Comment':'Post')+' · '+signal;
  byId('scenarioResult').setAttribute('data-action',code);
  byId('actionName').textContent=ACTION_LABELS[code];
  const invalidReply=reply===undefined&&select(isComment?'commentAction':'postAction').value==='remove';
  byId('actionDetail').textContent=scenario.skipped?'One image was unavailable. ImageBouncer takes no action when a check is incomplete.':
    !eligible?'No evidence qualified at this threshold. ImageBouncer takes no action.':
    invalidReply?'Edit the removal comment before continuing. The app takes no action.':consequences[code];
  byId('publicReply').hidden=code!=='remove';
  byId('replyText').textContent=code==='remove'?rules.removalComment:'';
}
function setThreshold(value:Gate) {
  select('gate').value=value;
  for(const [g,id] of Object.entries(thresholdInputs))byId<HTMLInputElement>(id).checked=value===g;
  byId('gateNumbers').textContent=counts[value];
  draw();
  simulate();
}
function restoreRules(){
  for(const key of RULE_KEYS)select(key).value='review';
  sampleTarget.value='post';sampleSignal.value='0';textBox.value=DEFAULT_NOTICE;
  setThreshold('0.99');
}
for(const key of RULE_KEYS){
  const picker=select(key);
  for(const code of codes)picker.add(new Option(ACTION_LABELS[code],code));
  picker.onchange=()=>{
    sampleTarget.value=key==='commentAction'?'comment':'post';
    simulate();
  };
}
select('gate').onchange=()=>setThreshold(gate());
for(const value of Object.keys(thresholdInputs) as Gate[]){
  byId<HTMLInputElement>(thresholdInputs[value]).onchange=()=>setThreshold(value);
}
scenarios.forEach((s,i)=>sampleSignal.add(new Option(s.name,String(i))));
sampleTarget.onchange=simulate;
sampleSignal.onchange=simulate;
textBox.oninput=simulate;
button('restoreComment').onclick=()=>{textBox.value=DEFAULT_NOTICE;simulate();};
button('moderation').onclick=()=>segment('moderation');
button('tryRules').onclick=()=>{
  const sample=cases[active];
  if(sample){
    sampleTarget.value=sample.kind==='Post'?'post':'comment';
    sampleSignal.value=String(Math.max(0,scenarios.findIndex(s=>s.finding===sample.result)));
    simulate();
  }
  segment('moderation');
};
button('resetRules').onclick=()=>{restoreRules();notify('Settings restored. All automatic actions are off in this preview.');};
restoreRules();

// Directly generated from the verified, paired all-scored benchmark.
type Group={label:string;n:number;counts:number[];note:string};
const sets:Group[]=[
  {
    "label": "Primary controls",
    "note": "Includes 6,771 Cartoon Set avatars, which strongly affect the original baseline.",
    "n": 59891,
    "counts": [
      7246,
      139,
      92,
      41,
      142,
      94,
      41
    ]
  },
  {
    "label": "Primary without avatars",
    "note": "Removes the avatar collection from each comparison.",
    "n": 53120,
    "counts": [
      674,
      139,
      92,
      41,
      142,
      94,
      41
    ]
  },
  {
    "label": "Photographs",
    "note": "Includes Flickr8k, Imagenette, Flickr2K and FFHQ.",
    "n": 26072,
    "counts": [
      151,
      32,
      15,
      3,
      32,
      15,
      3
    ]
  },
  {
    "label": "High-resolution Flickr2K",
    "note": "High-resolution originals can behave differently from thumbnails and re-encoded uploads.",
    "n": 2591,
    "counts": [
      6,
      13,
      5,
      0,
      14,
      5,
      0
    ]
  },
  {
    "label": "Artwork and graphics",
    "note": "Historical paintings, icons and avatars.",
    "n": 20068,
    "counts": [
      6896,
      2,
      2,
      0,
      2,
      2,
      0
    ]
  },
  {
    "label": "Textures",
    "note": "Woven and repeating patterns are difficult cases.",
    "n": 5557,
    "counts": [
      142,
      83,
      61,
      35,
      84,
      63,
      35
    ]
  },
  {
    "label": "Screenshots",
    "note": "RICO mobile screenshots.",
    "n": 8194,
    "counts": [
      57,
      22,
      14,
      3,
      24,
      14,
      3
    ]
  },
  {
    "label": "Historical controls",
    "note": "Also includes historical memes and standalone clip art.",
    "n": 71731,
    "counts": [
      7655,
      142,
      93,
      42,
      145,
      95,
      42
    ]
  },
  {
    "label": "Other generators",
    "note": "A pixel flag here can misattribute a different generator to Google.",
    "n": 8906,
    "counts": [
      114,
      109,
      47,
      5,
      118,
      52,
      5
    ]
  },
  {
    "label": "All expected negatives",
    "note": "Historical controls and images from other generators.",
    "n": 80637,
    "counts": [
      7769,
      251,
      140,
      47,
      263,
      147,
      47
    ]
  }
];
const positives:Record<string,{n:number;counts:number[]}>= {
  "fresh": {
    "n": 279,
    "counts": [
      146,
      174,
      141,
      63,
      174,
      141,
      63
    ]
  },
  "prior": {
    "n": 123,
    "counts": [
      64,
      70,
      64,
      24,
      71,
      66,
      25
    ]
  },
  "unique": {
    "n": 14,
    "counts": [
      11,
      11,
      11,
      4,
      11,
      11,
      4
    ]
  }
};
sets.forEach((s,i)=>select('dataset').add(new Option(s.label+' · '+count(s.n),String(i))));
const estimate=byId<HTMLInputElement>('rate');
const settings=['0.14','0.50','0.99'];
const screenNames=['Original 0.50',...settings.map(g=>'Python '+g),...settings.map(g=>'Port '+g)];
function compare() {
  const neg=sets[Number(select('dataset').value)]!;
  const pos=positives[select('positive').value]!;
  const prevalence=Number(estimate.value)/1000;
  byId('pc').textContent=(prevalence*100).toFixed(1)+'%';
  byId('context').textContent=neg.note+' Bars show absolute percentages. Only the original and the port appear in the projection below. A signed record confirms application even when pixels no longer show a detectable mark.';
  const totals:string[]=[];
  const table=screenNames.map((name,i)=>{
    const correct=pos.counts[i]!, fp=neg.counts[i]!, fpr=100*fp/neg.n, tpr=100*correct/pos.n;
    const expectedHits=10000*prevalence*correct/pos.n;
    const expectedFalse=10000*(1-prevalence)*fp/neg.n;
    if(i===0 || i>3) totals.push('<div class="total"><h3 class="code">'+name+'</h3><span class="good"><b>'+count(Math.round(expectedHits))+'</b>true flags</span>'+
      '<span class="bad"><b>'+count(Math.round(expectedFalse))+'</b>false flags</span><small>'+count(Math.round(10000*prevalence-expectedHits))+' missed</small></div>');
    return '<tr class="'+(name==='Port '+gate()?'focus':'')+'"><td><b>'+name+'</b><small>'+(i?'With second classifier':'Original model')+'</small></td>'+
      '<td><span>'+count(fp)+' · '+fpr.toFixed(3)+'%</span><div class="bar fp"><i style="width:'+fpr+'%"></i></div></td>'+
      '<td><span>'+correct+' · '+tpr.toFixed(1)+'%</span><div class="bar"><i style="width:'+tpr+'%"></i></div></td><td>'+count(pos.n-correct)+'</td></tr>';
  }).join('');
  byId('table').innerHTML='<table><thead><tr><th>Pixel screen</th><th>False alarms</th><th>Detected</th><th>Missed</th></tr></thead><tbody>'+table+'</tbody></table>';
  byId('totals').innerHTML=totals.join('');
}
select('dataset').onchange=compare;
select('positive').onchange=compare;
estimate.oninput=compare;
compare();
