import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

// Devvit counts UTF-8 bytes including the framework and its source map.
// Each seven bits cost one byte. Characters unsafe in a JS string instead
// share a two-byte UTF-8 code point with the following seven bits.
const reserved=[0,10,13,34,39,92,96,127];

export function pack(bytes){
  const words=Buffer.allocUnsafe(Math.ceil(bytes.length*8/7)*2);
  let pending=-1,bits=0,value=0,pos=0;
  function emit(digit){
    if(pending>=0){
      words.writeUInt16LE(256+pending*128+digit,pos);
      pos+=2;
      pending=-1;
    }else{
      pending=reserved.indexOf(digit);
      if(pending<0){
        words.writeUInt16LE(digit,pos);
        pos+=2;
      }
    }
  }
  for(const byte of bytes){
    value=(value<<8)|byte;
    bits+=8;
    while(bits>=7)emit((value>>>(bits-=7))&127);
  }
  if(bits)emit((value<<(7-bits))&127);
  if(pending>=0)emit(0);
  return words.toString('utf16le',0,pos);
}

// This function is embedded in the generated bundle. Its only inputs are
// trusted build assets. The original loaders still verify their hashes.
export function unpack(text,length,escapes){
  const out=Buffer.alloc(length);
  let bits=0,value=0,pos=0;
  function feed(digit){
    value=(value<<7)|digit;
    bits+=7;
    if(bits>=8){
      bits-=8;
      if(pos<length)out[pos++]=(value>>>bits)&255;
    }
  }
  for(let i=0;i<text.length;i++){
    const code=text.charCodeAt(i);
    if(code>=256)feed(escapes[(code-256)>>>7]);
    feed(code&127);
  }
  if(pos!==length)throw Error('Incomplete embedded asset');
  return out.toString('base64');
}

export function compact(code){
  const helper='__imageTriageAsset';
  if(code.includes(helper))throw Error('Packing helper name in use');
  const packed=code.replace(/"([A-Za-z0-9+/]+=*)"/g,(literal,data)=>{
    if(data.length<16384)return literal;
    const bytes=Buffer.from(data,'base64');
    const text=pack(bytes);
    if(unpack(text,bytes.length,reserved)!==data)
      throw Error('Embedded file failed lossless packing check');
    return helper+'("'+text+'",'+bytes.length+')';
  });
  return packed+'\nfunction '+helper+'(s,n){return ('+unpack.toString()+')(s,n,'+
    JSON.stringify(reserved)+')}\n';
}

// Run after minification so esbuild cannot escape the compact literals.
// Apply the same transformation to the server, watch build and offline tests.
export const packedAssets={
  name:'pack-embedded-files',
  setup(build){
    build.onEnd(result=>{
      if(result.errors.length)return;
      for(const file of result.outputFiles){
        const code=compact(file.text);
        mkdirSync(dirname(file.path),{recursive:true});
        writeFileSync(file.path,code);
      }
    });
  }
};
