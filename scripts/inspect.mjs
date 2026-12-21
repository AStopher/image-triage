import {readFile,stat} from 'node:fs/promises';
import {extname,basename} from 'node:path';
import {offline} from './offline.mjs';
if(!process.argv.slice(2).length)throw Error('Provide one or more local paths to JPEG, PNG or WebP files.');
globalThis.fetch=async()=>{throw Error('Network disabled');};
const {detectImage}=await offline();
for(const path of process.argv.slice(2)){
  const type={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.png':'image/png'}[extname(path).toLowerCase()];
  try{
    const f=await stat(path);
    if(!type||!f.isFile()||f.size>12*1024*1024)throw Error('Unsupported');
    const result=await detectImage(await readFile(path),type);
    console.log(JSON.stringify({file:basename(path),...result}));
  }catch{
    console.log(JSON.stringify({file:basename(path),unavailable:true}));
    process.exitCode=1;
  }
}
