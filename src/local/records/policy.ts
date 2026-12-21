/**
 * Rules for verified documents produced by the embedded C2PA SDK only.
 * No caller-supplied metadata is accepted by verify.ts.
 */
export type Signal='google_synthid'|'ai_created'|'ai_composite'|'google_ai_parent';
export type RecordCheck={recordStatus:'trusted'|'absent'|'unverified'|'error'; records:Signal[]};

type Status={code:string; url?:string};
type Report={success?:Status[]; failure?:Status[]};
type Validation={
  activeManifest:Report;
  ingredientDeltas?:{ingredientAssertionURI:string; validationDeltas:Report}[];
};
type Action={
  action:string; description?:string; digitalSourceType?:string;
  parameters?:{ingredients?:{url?:string}[]};
};
type Manifest={
  signature_info?:{issuer?:string; common_name?:string};
  assertions?:{label:string; data:{actions:Action[]}}[];
  ingredients?:{label?:string; relationship?:string; active_manifest?:string; validation_results?:Validation}[];
};
type Document={
  manifests:Record<string,Manifest>;
  validation_state:string;
  active_manifest:string;
  validation_results:Validation;
};
const keyChecks=['signingCredential.trusted','claimSignature.validated',
  'assertion.hashedURI.match','assertion.dataHash.match'];
const iptc='cv.iptc.org/newscodes/digitalsourcetype/';
function source(value:string|undefined,term:string) {
  return value==='http://'+iptc+term || value==='https://'+iptc+term;
}
function verified(report:Report|undefined,scope?:string) {
  if (!report || (report.failure!==undefined && (!Array.isArray(report.failure) || report.failure.length))) return false;
  const entries=report.success;
  return Array.isArray(entries) && keyChecks.every(code=>
    entries.some(entry=>entry.code===code && (!scope || entry.url?.startsWith(scope+'/'))));
}
function google(m:Manifest|undefined) {
  return m?.signature_info?.issuer==='Google LLC' &&
    m.signature_info.common_name==='Google Media Processing Services';
}
function actions(m:Manifest):Action[] {
  return (m.assertions??[]).filter(a=>a.label==='c2pa.actions' || a.label==='c2pa.actions.v2')
    .flatMap(a=>a.data.actions);
}
function applied(a:Action) {
  if (a.action!=='c2pa.created' && a.action!=='c2pa.edited') return false;
  return a.description==='Applied imperceptible SynthID watermark.' ||
    (a.action==='c2pa.edited' && a.description==='Added imperceptible SynthID watermark' &&
      source(a.digitalSourceType,'trainedAlgorithmicMedia'));
}

// The trusted Google manifest must directly open its only parent. The SDK
// must verify the binding now, and the signer must record prior validation.
// Only the source-history label is returned for these exports.
function parentRecord(doc:Document,current:string,result:Report,depth:number):boolean {
  const m=doc.manifests[current];
  if (!m || !google(m) || m.ingredients?.length!==1) return false;
  const item=m.ingredients[0]!, ref=item.active_manifest;
  if (item.relationship!=='parentOf' || item.label!=='c2pa.ingredient.v3' ||
      !ref || ref===doc.active_manifest || ref===current || !Object.hasOwn(doc.manifests,ref)) return false;
  const parent=doc.manifests[ref];
  if (!parent || !google(parent)) return false;
  const sequence=actions(m);
  if (sequence[0]?.action!=='c2pa.opened') return false;
  const link='c2pa.assertions/'+item.label;
  const refs=sequence[0].parameters?.ingredients;
  if (refs?.length!==1 || refs[0]?.url!=='self#jumbf='+link) return false;
  if (sequence.slice(1).some(a=>a.action!=='c2pa.converted' && a.action!=='c2pa.resized' &&
      !(a.action==='c2pa.edited' && a.description==='Added visible watermark'))) return false;
  const binding='self#jumbf=/c2pa/'+current+'/'+link;
  const target='self#jumbf=/c2pa/'+ref;
  if (!result.success?.some(s=>s.code==='assertion.hashedURI.match' && s.url===binding)) return false;
  const prior=item.validation_results?.activeManifest;
  if (!prior || !verified(prior,target)) return false;
  const deltas=doc.validation_results.ingredientDeltas??[];
  if (deltas.some(d=>d.validationDeltas?.failure?.length)) return false;
  const exact=deltas.filter(d=>d.ingredientAssertionURI===binding);
  if (exact.length!==1 || !exact[0]!.validationDeltas.success?.some(s=>
      s.code==='ingredient.manifest.validated' && s.url===target)) return false;
  const history=actions(parent);
  if (history[0]?.action==='c2pa.opened') return depth===0 && parentRecord(doc,ref,prior,1);
  if (parent.ingredients?.some(x=>x.relationship!=='inputTo')) return false;
  return history[0]?.action==='c2pa.created' && source(history[0].digitalSourceType,'trainedAlgorithmicMedia') &&
    history.some(applied);
}

export function classifyDocument(input:unknown):RecordCheck {
  const doc=input as Document;
  const report=doc?.validation_results?.activeManifest;
  if (doc?.validation_state!=='Trusted' || !verified(report) ||
      !doc.active_manifest || !Object.hasOwn(doc.manifests,doc.active_manifest))
    return {recordStatus:'unverified',records:[]};
  const active=doc.manifests[doc.active_manifest]!;
  const claims=actions(active);
  const records:Signal[]=[];
  if (google(active) && claims.some(applied)) records.push('google_synthid');
  if (claims.some(a=>a.action==='c2pa.created' && source(a.digitalSourceType,'trainedAlgorithmicMedia')))
    records.push('ai_created');
  if (claims.some(a=>['c2pa.created','c2pa.edited','c2pa.placed','c2pa.composited'].includes(a.action) &&
      source(a.digitalSourceType,'compositeWithTrainedAlgorithmicMedia'))) records.push('ai_composite');
  if (!records.length && parentRecord(doc,doc.active_manifest,report,0)) records.push('google_ai_parent');
  return {recordStatus:'trusted',records};
}
