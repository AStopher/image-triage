import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const result=await build({entryPoints:['demo/preview.ts'],platform:'browser',format:'iife',
  target:'es2022',bundle:true,write:false,minify:true,legalComments:'none'});
const js=result.outputFiles[0].text;
const css=readFileSync('demo/preview.css','utf8');
const html=readFileSync('demo/preview.html','utf8');
if (/<\/script/i.test(js)) throw Error('Unexpected script delimiter');
writeFileSync('preview.html',html.replace('/*STYLE*/',()=>css).replace('/*SCRIPT*/',()=>js),'utf8');
console.log('Offline preview written to preview.html');
