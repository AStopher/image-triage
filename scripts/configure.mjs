import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isIP } from 'node:net';

export function checkedUrl(value) {
  if(typeof value!=='string'||!/^https:\/\/[a-zA-Z0-9.-]+(?:\/[^\s\\?#]*)?$/.test(value))throw Error('Provide an HTTPS policy page.');
  const u=new URL(value),host=u.hostname;
  if(host.length>253||isIP(host)||!host.includes('.')||
    host.split('.').some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))||
    /(?:^|\.)(local|localhost|internal|invalid|test|example|example\.com|example\.net|example\.org|redd\.it)$/.test(host))throw Error('Unsupported policy hostname');
  return u.href;
}
export function configure(base,values) {
  const config=structuredClone(base);
  if(config.name!=='image-triage')throw Error('Unexpected project name');
  const off=values.length===1&&values[0]==='--off';
  if(!off&&values.length!==2)throw Error('Use two HTTPS policy links or --off');
  const deployment=off?{enabled:false,privacy:'',terms:''}:{enabled:true,privacy:checkedUrl(values[0]),terms:checkedUrl(values[1])};
  if(!off&&deployment.privacy===deployment.terms)throw Error('Separate privacy and terms links are required');
  config.permissions.http={enable:!off,domains:off?[]:['i.redd.it','preview.redd.it']};
  return {config,deployment};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {config,deployment}=configure(JSON.parse(readFileSync('devvit.json','utf8')),process.argv.slice(2));
  writeFileSync('devvit.json',JSON.stringify(config,null,2)+'\n');
  writeFileSync('src/deployment.json',JSON.stringify(deployment,null,2)+'\n');
  console.log('Local files updated. Build to validate the configuration.');
}
