import {crc32,createInflate,inflateSync} from 'node:zlib';
import {ensure,dimensions,view,orientation} from './decode.ts';
import {axis,resize} from './resize.ts';

function paeth(a:number,b:number,c:number):number {
  const pa=Math.abs(b-c), pb=Math.abs(a-c), pc=Math.abs(a+b-2*c);
  return pa<=pb && pa<=pc?a:pb<=pc?b:c;
}
function unfilter(row:Uint8Array,above:Uint8Array,bpp:number,kind:number) {
  const len=row.length;
  switch(kind){
    case 0: return;
    case 1:
      for(let i=bpp;i<len;i++)row[i]=row[i]!+row[i-bpp]!;
      return;
    case 2:
      for(let i=0;i<len;i++)row[i]=row[i]!+above[i]!;
      return;
    case 3:
      for(let i=0;i<bpp;i++)row[i]=row[i]!+(above[i]!>>1);
      for(let i=bpp;i<len;i++)row[i]=row[i]!+((row[i-bpp]!+above[i]!)>>1);
      return;
    case 4:
      for(let i=0;i<bpp;i++)row[i]=row[i]!+above[i]!;
      for(let i=bpp;i<len;i++)row[i]=row[i]!+paeth(row[i-bpp]!,above[i]!,above[i-bpp]!);
      return;
    default: throw Error('Unsupported PNG filter');
  }
}
const adam7=[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]] as const;

/** PNG decoder. No ancillary data is decompressed. RGB survives zero alpha. */
export async function png(bytes:Uint8Array,benchmark:boolean) {
  const d=view(bytes);
  ensure(bytes.length>=45 && d.getUint32(0)===0x89504e47 && d.getUint32(4)===0x0d0a1a0a);
  ensure(d.getUint32(8)===13 && d.getUint32(12)===0x49484452);
  const w=d.getUint32(16),h=d.getUint32(20);
  dimensions(w,h,benchmark,true);
  const depth=bytes[24]!, color=bytes[25]!, interlace=bytes[28]!;
  ensure(!bytes[26] && !bytes[27] && interlace<=1);
  const channels=[1,0,3,1,2,0,4][color];
  ensure(channels && (depth===8 || (depth===16 && color!==3) ||
    ((color===0||color===3) && (depth===1||depth===2||depth===4))));
  const bits=depth*channels,bpp=(bits+7)>>3;
  let orient=1,total=0,done=false;
  const compressed=new Uint8Array(bytes.length);
  let palette=new Uint8Array(0);
  for(let p=8;p+12<=bytes.length;) {
    const n=d.getUint32(p),type=d.getUint32(p+4),start=p+8,end=start+n;
    ensure(end+4<=bytes.length);
    if(!(bytes[p+4]!&32))ensure(crc32(bytes.subarray(p+4,end))===d.getUint32(end));
    switch(type){
      case 0x49484452: ensure(p===8);break;
      case 0x504c5445: {
        ensure(!total && !palette.length && n>0 && n<=768 && n%3===0);
        palette=new Uint8Array(bytes.buffer as ArrayBuffer,bytes.byteOffset+start,n);
        break;
      }
      case 0x49444154:
        compressed.set(bytes.subarray(start,end),total);
        total+=n;
        break;
      case 0x49454e44: ensure(n===0);done=true;break;
      case 0x65584966: orient=orientation(bytes.subarray(start,end));break;
      case 0x6163544c: ensure(benchmark);break;
      default: ensure(bytes[p+4]!&32);
    }
    if(done)break;
    p=end+4;
  }
  ensure(done && total && (color!==3||palette.length));
  const passes=(interlace?adam7:[[0,0,1,1] as const]).map(([left,top,dx,dy])=>{
    const width=Math.ceil((w-left)/dx),height=Math.ceil((h-top)/dy);
    return {left,top,dx,dy,width,height,len:Math.ceil(width*bits/8)};
  }).filter(pass=>pass.width>0 && pass.height>0);
  const size=passes.reduce((a,p)=>a+p.height*(p.len+1),0);
  // A normal, unrotated PNG can use the same two-row sampler as the
  // offline large-image path. Its vertical indices must be nondecreasing.
  const big=w*h>20_000_000 || (size>16*1024*1024 && !interlace && orient===1 && h>=1024);
  ensure(!big||(!interlace&&orient===1));
  const pixels=new Uint8Array(big?4*1024*1024:4*w*h);
  function unpack(row:Uint8Array,x:number,dst:number) {
    let v=0;
    if(depth<8){
      const bit=x*depth;
      v=(row[bit>>3]!>>(8-depth-(bit&7))) & ((1<<depth)-1);
    }else v=row[x*bpp]!;
    if(color===3) {
      const i=3*v;
      ensure(i+2<palette.length);
      pixels[dst]=palette[i]!;pixels[dst+1]=palette[i+1]!;pixels[dst+2]=palette[i+2]!;
    }else if(color===0||color===4) {
      if(depth<8)v*=255/((1<<depth)-1);
      pixels[dst]=pixels[dst+1]=pixels[dst+2]=v;
    }else{
      // 16-bit input uses the high byte of each channel as in cv2.imread.
      pixels[dst]=v;
      pixels[dst+1]=row[x*bpp+(depth>>3)]!;
      pixels[dst+2]=row[x*bpp+(depth>>2)]!;
    }
  }
  const data=compressed.subarray(0,total);
  if(big){
    // The fixed independent archive contains unusually large transparent
    // canvases. Keep only the two rows and columns feeding each output pixel.
    const len=passes[0]!.len,ix=axis(w).idx,iy=axis(h).idx;
    let line=new Uint8Array(len+1),above=new Uint8Array(len);
    let fill=0,y=0,dy=0;
    const inflater=createInflate({chunkSize:256*1024});
    inflater.end(data);
    for await(const chunk of inflater){
      for(let i=0;i<chunk.length;){
        const n=Math.min(len+1-fill,chunk.length-i);
        line.set(chunk.subarray(i,i+n),fill);
        i+=n;fill+=n;
        if(fill!==len+1)continue;
        ensure(y<h);
        const row=line.subarray(1);
        unfilter(row,above,bpp,line[0]!);
        while(dy<1024 && iy[dy]===y) {
          for(let x=0;x<1024;x++)unpack(row,ix[x]!,4*(1024*dy+x));
          dy++;
        }
        above.set(row);
        y++;fill=0;
      }
    }
    ensure(!fill && y===h && dy===1024);
    return resize(pixels,1024,1024,1,w,h);
  }
  const raw=inflateSync(data,{maxOutputLength:size});
  ensure(raw.length===size);
  let offset=0;
  for(const p of passes){
    let above:Uint8Array=new Uint8Array(p.len);
    for(let y=p.top;y<h;y+=p.dy) {
      const row=raw.subarray(offset+1,offset+p.len+1);
      unfilter(row,above,bpp,raw[offset]!);
      const start=4*(y*w+p.left);
      if(bits===32 && color===6 && p.dx===1) pixels.set(row,start);
      else if(bits===24 && color===2) {
        for(let i=0,j=start;i<row.length;i+=3,j+=4*p.dx){
          pixels[j]=row[i]!;pixels[j+1]=row[i+1]!;pixels[j+2]=row[i+2]!;
        }
      }else{
        for(let x=0;x<p.width;x++)unpack(row,x,start+x*p.dx*4);
      }
      offset+=p.len+1;
      above=row;
    }
  }
  return resize(pixels,w,h,orient);
}
