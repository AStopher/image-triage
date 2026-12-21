/**
 * OpenSynthID's six input planes. RGB pixels must already be resized to 512x512.
 * This file uses only JavaScript typed arrays. No image bytes leave this call.
 */
const side = 512;
const area = side * side;
const f = Math.fround;

// Daubechies 4 synthesis taps and matching analysis filter bank.
const low = [0.2303778133088965, 0.7148465705529157, 0.6308807679298589,
  -0.027983769416859854, -0.18703481171909309, 0.030841381835560764,
  0.0328830116668852, -0.010597401785069032];
const high = low.map((_,i) => low[7-i]! * (i % 2 ? -1 : 1));
type Plane = Float32Array | Float64Array;
type Level = { n:number; m:number; offsets:Int32Array; weights:Float32Array };

// The reference uses symmetric extension with the endpoint repeated.
// At the far boundary, reflected terms accumulate in reverse order.
function filters(n:number):Level {
  const m = (n+7) >> 1;
  const offsets = new Int32Array(m*8);
  const weights = new Float32Array(m*16);
  for (let i=0; i<m; i++) {
    const reflected = 2*i+2-n;
    for (let t=0; t<8; t++) {
      const k = t<reflected ? reflected-1-t : t;
      const p = 2*i+1-k;
      offsets[i*8+t] = p<0 ? -1-p : p<n ? p : 2*n-1-p;
      weights[i*16+t]=low[7-k]!;
      weights[i*16+t+8]=high[7-k]!;
    }
  }
  return {n,m,offsets,weights};
}
const levels = [filters(512),filters(259),filters(133)];

// Convolve the vertical axis and return transposed planes for the next pass.
// Explicit float32 operations matter to the median and to zero-valued coefficients.
function split(x:Float32Array, bank:Level, width:number, a:Float32Array, d:Float32Array) {
  const {m,offsets:o,weights:h}=bank;
  for (let j=0; j<m; j++) {
    const p=j*8, k=j*16;
    const p0=o[p]!*width, p1=o[p+1]!*width, p2=o[p+2]!*width, p3=o[p+3]!*width;
    const p4=o[p+4]!*width, p5=o[p+5]!*width, p6=o[p+6]!*width, p7=o[p+7]!*width;
    const a0=h[k]!,a1=h[k+1]!,a2=h[k+2]!,a3=h[k+3]!,a4=h[k+4]!,a5=h[k+5]!,a6=h[k+6]!,a7=h[k+7]!;
    const d0=h[k+8]!,d1=h[k+9]!,d2=h[k+10]!,d3=h[k+11]!,d4=h[k+12]!,d5=h[k+13]!,d6=h[k+14]!,d7=h[k+15]!;
    for (let i=0,q=j; i<width; i++,q+=m) {
      const v0=x[p0+i]!, v1=x[p1+i]!, v2=x[p2+i]!, v3=x[p3+i]!;
      const v4=x[p4+i]!, v5=x[p5+i]!, v6=x[p6+i]!, v7=x[p7+i]!;
      let l=f(f(v0*a0)+f(v1*a1)), r=f(f(v0*d0)+f(v1*d1));
      l=f(l+f(v2*a2)); r=f(r+f(v2*d2));
      l=f(l+f(v3*a3)); r=f(r+f(v3*d3));
      l=f(l+f(v4*a4)); r=f(r+f(v4*d4));
      l=f(l+f(v5*a5)); r=f(r+f(v5*d5));
      l=f(l+f(v6*a6)); r=f(r+f(v6*d6));
      a[q]=f(l+f(v7*a7)); d[q]=f(r+f(v7*d7));
    }
  }
}

// Each previous level is reconstructed in double precision after soft thresholding.
// Truncate an extra row/column as in waverec2 for odd lengths.
function merge(a:Plane,d:Float64Array,bank:Level,width:number,out:Float64Array) {
  const {n,m}=bank;
  for (let y=0; y<width; y++) {
    let k=y*m;
    for (let x=0; x<n; x+=2,k++) {
      const v0=a[k+3]!,v1=a[k+2]!,v2=a[k+1]!,v3=a[k]!;
      const w0=d[k+3]!,w1=d[k+2]!,w2=d[k+1]!,w3=d[k]!;
      out[x*width+y] = (v0*low[0]!+v1*low[2]!+v2*low[4]!+v3*low[6]!) +
        (w0*high[0]!+w1*high[2]!+w2*high[4]!+w3*high[6]!);
      if (x+1<n) out[(x+1)*width+y] = (v0*low[1]!+v1*low[3]!+v2*low[5]!+v3*low[7]!) +
        (w0*high[1]!+w1*high[3]!+w2*high[5]!+w3*high[7]!);
    }
  }
}

function soft(x:Float32Array, threshold:number, out:Float64Array) {
  // For 0/0 PyWavelets propagates NaN through reconstruction. Clean it only
  // after reducing the three residual channels to grey, like the original.
  for (let i=0; i<x.length; i++) {
    const v=x[i]!;
    out[i]=v*Math.max(0,1-threshold/Math.abs(v));
  }
}

// The finest detail band is always 259x259. Select its median directly.
// A deterministic bound and sort fallback avoid worst-case quadratic selection.
function absMedian(input:Float32Array):number {
  const values = new Float32Array(input.length);
  for (let i=0; i<input.length; i++) values[i]=Math.abs(input[i]!);
  let left=0, right=values.length-1;
  const k=right>>1;
  for (let t=0; t<48 && left<right; t++) {
    const pivot=values[(left+right)>>1]!;
    let i=left, j=right;
    while (i<=j) {
      while (values[i]!<pivot) i++;
      while (values[j]!>pivot) j--;
      if (i<=j) {
        const v=values[i]!;
        values[i++]=values[j]!;
        values[j--]=v;
      }
    }
    if (k<=j) right=j;
    else if (k>=i) left=i;
    else return values[k]!;
  }
  if (left<right) values.subarray(left,right+1).sort();
  return values[k]!;
}

function residual(out:Float32Array):void {
  const bands=levels.map(({m})=>({
    aa:new Float32Array(m*m), ad:new Float32Array(m*m),
    da:new Float32Array(m*m), dd:new Float32Array(m*m)
  }));
  const vLow=new Float32Array(512*259), vHigh=new Float32Array(512*259);
  const hLow=new Float64Array(512*259), hHigh=new Float64Array(512*259);
  const detail=new Float64Array(259*259), lowDetail=new Float64Array(259*259);
  const restored=new Float64Array(area);
  const multiplier=Math.sqrt(2*Math.log(area));
  for (let c=0; c<3; c++) {
    const input=out.subarray(c*area,(c+1)*area);
    for (let i=0; i<levels.length; i++) {
      const bank=levels[i]!, b=bands[i]!;
      split(i===0 ? input : bands[i-1]!.aa,bank,bank.n,vLow,vHigh);
      split(vLow,bank,bank.m,b.aa,b.ad);
      split(vHigh,bank,bank.m,b.da,b.dd);
    }
    const threshold=f(absMedian(bands[0]!.da)/f(0.6745))*multiplier;
    for (let i=levels.length-1; i>=0; i--) {
      const bank=levels[i]!, b=bands[i]!;
      soft(b.ad,threshold,detail);
      merge(i===levels.length-1 ? b.aa : restored,detail,bank,bank.m,hLow);
      soft(b.da,threshold,lowDetail);
      soft(b.dd,threshold,detail);
      merge(lowDetail,detail,bank,bank.m,hHigh);
      merge(hLow,hHigh,bank,bank.n,restored);
    }
    for (let i=0; i<area; i++) {
      const value=f(out[3*area+i]!+f(input[i]!-restored[i]!));
      out[3*area+i]=c===2 ? (Number.isFinite(value) ? value/3 : 0) : value;
    }
  }
}

// NumPy's fft2 runs each axis in double precision and stores complex64
// between passes when the input is float32.
const twiddleR=new Float64Array(side/2), twiddleI=new Float64Array(side/2);
const order=new Uint16Array(side);
for (let i=0; i<side; i++) {
  let j=i, reversed=0;
  for (let n=1; n<side; n*=2) { reversed=(reversed<<1)|(j&1); j>>=1; }
  order[i]=reversed;
  if (i<side/2) {
    twiddleR[i]=i===side/4 ? 0 : Math.cos(2*Math.PI*i/side);
    twiddleI[i]=-Math.sin(2*Math.PI*i/side);
  }
}

function fft(real:Float64Array,imag:Float64Array) {
  for (let step=1; step<side; step*=2) {
    const stride=side/(2*step);
    for (let base=0; base<side; base+=2*step) {
      for (let i=base,j=base+step,k=0; i<base+step; i++,j++,k+=stride) {
        const a=real[i]!, b=imag[i]!;
        const c=real[j]!, d=imag[j]!;
        const x=twiddleR[k]!*c-twiddleI[k]!*d;
        const y=twiddleR[k]!*d+twiddleI[k]!*c;
        real[i]=a+x; imag[i]=b+y;
        real[j]=a-x; imag[j]=b-y;
      }
    }
  }
}

function spectrum(rgb:Uint8Array,out:Float32Array) {
  const re=new Float64Array(side), im=new Float64Array(side);
  const rowsR=new Float32Array(area), rowsI=new Float32Array(area);
  for (let y=0; y<side; y++) {
    im.fill(0);
    for (let x=0; x<side; x++) {
      const p=3*(y*side+x);
      const gray=(9798*rgb[p]!+19235*rgb[p+1]!+3735*rgb[p+2]!+16384)>>15;
      re[order[x]!]=f(gray/255);
    }
    fft(re,im);
    for (let x=0; x<side; x++) {
      rowsR[x*side+y]=re[x]!;
      rowsI[x*side+y]=im[x]!;
    }
  }
  let lo=Infinity, hi=-Infinity;
  for (let x=0; x<side; x++) {
    for (let y=0; y<side; y++) {
      re[order[y]!]=rowsR[x*side+y]!;
      im[order[y]!]=rowsI[x*side+y]!;
    }
    fft(re,im);
    for (let y=0; y<side; y++) {
      const a=f(re[y]!), b=f(im[y]!);
      const value=f(Math.log1p(f(Math.sqrt(a*a+b*b))));
      lo=Math.min(lo,value); hi=Math.max(hi,value);
      out[4*area+(y^256)*side+(x^256)]=value;
    }
  }
  const scale=f(f(hi-lo)+f(1e-8));
  for (let i=4*area; i<5*area; i++) out[i]=f(out[i]!-lo)/scale;
}

export function preprocess(rgb:Uint8Array):Float32Array {
  if (!(rgb instanceof Uint8Array) || rgb.length!==3*area) throw new RangeError('Expected 512x512 packed RGB pixels');
  const out=new Float32Array(6*area);
  for (let i=0; i<area; i++) {
    out[i]=rgb[3*i]!/255;
    out[i+area]=rgb[3*i+1]!/255;
    out[i+2*area]=rgb[3*i+2]!/255;
  }
  residual(out);
  spectrum(rgb,out);
  const center=5*area+256*side+256;
  for (const d of [14*side+14,126*side+14,98*side-14,128*side+128]) {
    out[center+d]=1;
    out[center-d]=1;
  }
  return out;
}
