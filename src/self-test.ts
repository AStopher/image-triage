import {crc32,deflateSync} from 'node:zlib';
import {Buffer} from 'node:buffer';
import {finding,type Finding} from './core.ts';

function num(value:number){const b=Buffer.alloc(4);b.writeUInt32BE(value);return b;}
function chunk(name:string,body:Uint8Array){
  const b=Buffer.concat([Buffer.from(name),body]);
  return Buffer.concat([num(body.length),b,num(crc32(b))]);
}

/** Generate the same known-negative PNG for each invocation. No fixture file or upload. */
export async function selfTest(detect:(bytes:Uint8Array,mime:string)=>Promise<Finding>):Promise<boolean>{
  const raw=Buffer.alloc(64*193);
  for(let i=0;i<raw.length;i++)if(i%193)raw[i]=(i*137+(i>>>3)*11)%256;
  const bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([num(64),num(64),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
  raw.fill(0);
  try{
    const result=finding(await detect(bytes,'image/png'));
    return result.pixel===null && !result.records.length && result.recordStatus==='absent';
  }catch{return false;}
  finally{bytes.fill(0);}
}
