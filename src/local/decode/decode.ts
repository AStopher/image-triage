import {jpeg,webp} from './codecs.mjs';
import {png} from './png.ts';
import {firstGifFrame} from './gif.ts';
import {resize} from './resize.ts';

export function ensure(test:unknown): asserts test {
  if(!test)throw Error('Unsupported image');
}
export function dimensions(w:number,h:number,benchmark:boolean,streamable=false) {
  const min=benchmark?1:32;
  const max=benchmark&&streamable?30000:8192;
  const pixels=benchmark?(streamable?630_000_000:26_000_000):20_000_000;
  ensure(w>=min && h>=min && w<=max && h<=max && w*h<=pixels);
}
export function view(bytes:Uint8Array) {
  return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
}
// Only the main image's single short orientation field is relevant. Never follow
// thumbnails, other directories or nested vendor metadata.
export function orientation(exif:Uint8Array):number {
  if(exif.length<14)return 1;
  const d=view(exif), order=d.getUint16(0),le=order===0x4949;
  if((!le&&order!==0x4d4d)||d.getUint16(2,le)!==42)return 1;
  const pos=d.getUint32(4,le);
  if(pos<8 || pos+2>exif.length)return 1;
  const n=d.getUint16(pos,le);
  if(pos+2+12*n>exif.length)return 1;
  for(let j=0;j<n;j++){
    const i=pos+2+12*j;
    if(d.getUint16(i,le)===0x112 && d.getUint16(i+2,le)===3 && d.getUint32(i+4,le)===1) {
      const o=d.getUint16(i+8,le);
      return o>=1&&o<=8?o:1;
    }
  }
  return 1;
}
function jpegInfo(bytes:Uint8Array,benchmark:boolean) {
  const d=view(bytes);
  ensure(d.getUint16(0)===0xffd8);
  let w=0,h=0,o=1;
  for (let p=2;p+4<=bytes.length;) {
    ensure(bytes[p]===255);
    while(bytes[p]===255)p++;
    const marker=bytes[p++]!;
    if(marker===0xda) {
      ensure(w&&h);
      if(!benchmark){
        let last=bytes.length-2;
        while(last>p && (bytes[last]!==255||bytes[last+1]!==0xd9))last--;
        ensure(last>p);
      }
      return {w,h,o};
    }
    ensure(marker!==0 && marker!==0xd8 && marker!==0xd9);
    const size=d.getUint16(p);
    ensure(size>=2 && p+size<=bytes.length);
    if(marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker)) {
      ensure(!w && size>=8 && bytes[p+2]===8);
      w=d.getUint16(p+5);h=d.getUint16(p+3);
      dimensions(w,h,benchmark);
    }else if(marker===0xe1 && size>=8 && d.getUint32(p+2)===0x45786966 && !d.getUint16(p+6)){
      o=orientation(bytes.subarray(p+8,p+size));
    }else if(!benchmark && marker===0xe2 && size>=6 && d.getUint32(p+2)===0x4d504600){
      // Multi-picture objects are not supported in the review workflow.
      throw Error('Unsupported image');
    }
    p+=size;
  }
  throw Error('Unsupported image');
}
function webpInfo(bytes:Uint8Array,benchmark:boolean) {
  const d=view(bytes),size=d.getUint32(4,true)+8;
  ensure(d.getUint32(0)===0x52494646 && d.getUint32(8)===0x57454250 && size<=bytes.length);
  let w=0,h=0,vw=0,vh=0,o=1;
  for (let p=12;p+8<=size;) {
    const chunk=d.getUint32(p),n=d.getUint32(p+4,true);
    p+=8;
    ensure(p+n<=size);
    if(chunk===0x56503858){
      ensure(p===20 && n===10 && !(bytes[p]!&2));
      vw=1+(d.getUint32(p+3,true)>>>8); vh=1+(d.getUint32(p+6,true)>>>8);
      dimensions(vw,vh,benchmark);
    }else if(chunk===0x56503820){
      ensure(!w && n>=10 && (d.getUint32(p+2) & 0xffffff)===0x9d012a);
      w=d.getUint16(p+6,true)&16383;h=d.getUint16(p+8,true)&16383;
    }else if(chunk===0x5650384c){
      ensure(!w && n>=5 && bytes[p]===0x2f);
      const dims=d.getUint32(p+1,true);
      w=1+(dims&16383);h=1+((dims>>>14)&16383);
    }else if(chunk===0x45584946){
      const start=n>=6 && d.getUint32(p)===0x45786966 && d.getUint16(p+4)===0?p+6:p;
      o=orientation(bytes.subarray(start,p+n));
    }else ensure(chunk!==0x414e494d && chunk!==0x414e4d46);
    p+=n+(n&1);
  }
  ensure(!vw || (w===vw && h===vh));
  dimensions(w,h,benchmark);
  return {w,h,o};
}

async function processBytes(bytes:Uint8Array,mime:string,benchmark:boolean) {
  ensure(bytes instanceof Uint8Array && bytes.length>=12 && bytes.length<=12*1024*1024);
  if(mime==='image/png') return png(bytes,benchmark);
  ensure(mime==='image/jpeg'||mime==='image/webp');
  const isJPEG=mime==='image/jpeg';
  const {w,h,o}=isJPEG?jpegInfo(bytes,benchmark):webpInfo(bytes,benchmark);
  const frame=isJPEG?await jpeg(bytes,false):await webp(bytes,null);
  ensure(frame.width===w && frame.height===h && frame.data.length===w*h*4);
  return resize(frame.data,w,h,o);
}
/** Production input limits. */
export function decode(bytes:Uint8Array,mime:string):Promise<Uint8Array> {
  return processBytes(bytes,mime,false);
}
/** Offline replay only. Never use for live media. */
export function decodeBenchmark(bytes:Uint8Array,mime:string):Promise<Uint8Array> {
  if(bytes[0]===71)return Promise.resolve().then(()=>firstGifFrame(bytes));
  return processBytes(bytes,mime,true);
}
