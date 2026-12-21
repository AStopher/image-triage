import {ensure,view} from './decode.ts';
import {resize} from './resize.ts';

/** Local benchmark compatibility only. OpenCV reads the first GIF frame of
 * three historical controls. GIF remains ineligible for online review. */
export function firstGifFrame(bytes:Uint8Array):Uint8Array {
  ensure(bytes.length>=20&&bytes.length<=12*1024*1024);
  const d=view(bytes);
  ensure(d.getUint32(0)===0x47494638 && [0x3761,0x3961].includes(d.getUint16(4)));
  const w=d.getUint16(6,true), h=d.getUint16(8,true);
  ensure(w&&h&&w<=8192&&h<=8192&&w*h<=20_000_000);
  let p=13;
  function table(packed:number) {
    const start=p;
    if(packed&128)p+=6<<(packed&7);
    ensure(p<=bytes.length);
    return bytes.subarray(start,p);
  }
  function blocks(collect:boolean) {
    const out=new Uint8Array(collect?bytes.length-p:0);
    let len=0;
    while(p<bytes.length) {
      const n=bytes[p++]!;
      if(n===0)return out.subarray(0,len);
      ensure(p+n<=bytes.length);
      if(collect){out.set(bytes.subarray(p,p+n),len);len+=n;}
      p+=n;
    }
    throw Error('Truncated GIF');
  }
  const global=table(bytes[10]!);
  let transparent=-1;
  while(p<bytes.length&&bytes[p]===0x21) {
    if(bytes[p+1]===0xf9 && bytes[p+2]===4){
      transparent=(bytes[p+3]!&1)?bytes[p+6]!: -1;
    }
    p+=2;blocks(false);
  }
  ensure(bytes[p++]===0x2c && p+9<=bytes.length);
  const left=d.getUint16(p,true),top=d.getUint16(p+2,true);
  const fw=d.getUint16(p+4,true),fh=d.getUint16(p+6,true),packed=bytes[p+8]!;
  ensure(fw&&fh&&left+fw<=w&&top+fh<=h);
  p+=9;
  const local=table(packed),palette=local.length?local:global;
  ensure(palette.length);
  const base=bytes[p++]!;
  ensure(base>=2&&base<=8);
  const data=blocks(true),clear=1<<base,stop=clear+1;
  const prev=new Int16Array(4096),value=new Uint8Array(4096),stack=new Uint8Array(4096);
  const indexes=new Uint8Array(fw*fh);
  let bit=0,size=base+1,next=stop+1,old=-1,start=0,dst=0;
  while(dst<indexes.length) {
    ensure(bit+size<=data.length*8);
    const at=bit>>3;
    const input=((data[at]!|(data[at+1]!<<8)|(data[at+2]!<<16))>>>(bit&7))&((1<<size)-1);
    bit+=size;
    if(input===clear){old=-1;size=base+1;next=stop+1;continue;}
    ensure(input!==stop && (input<next || (old>=0&&input===next)));
    let code=input,count=0;
    if(code===next){stack[count++]=start;code=old;}
    while(code>=clear){
      ensure(count<4095&&prev[code]!<code);
      stack[count++]=value[code]!;
      code=prev[code]!;
    }
    start=code;
    stack[count++]=start;
    ensure(dst+count<=indexes.length);
    while(count)indexes[dst++]=stack[--count]!;
    if(old>=0&&next<4096) {
      prev[next]=old;value[next++]=start;
      if(next===(1<<size)&&size<12)size++;
    }
    old=input;
  }
  const rgba=new Uint8Array(w*h*4);
  let src=0;
  const passes=(packed&64)?[[0,8],[4,8],[2,4],[1,2]] as const:[[0,1]] as const;
  for(const [y0,step] of passes){
    for(let y=y0;y<fh;y+=step) {
      for(let x=0,i=((y+top)*w+left)*4;x<fw;x++,i+=4){
        const idx=indexes[src++]!;
        if(idx===transparent)continue;
        const j=idx*3;
        ensure(j+2<palette.length);
        rgba[i]=palette[j]!;rgba[i+1]=palette[j+1]!;rgba[i+2]=palette[j+2]!;
      }
    }
  }
  return resize(rgba,w,h);
}
