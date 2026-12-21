/** Fixed 512x512 OpenCV-compatible INTER_LINEAR sampling of 8-bit pixels. */
export function axis(length: number) {
  const idx = new Int32Array(1024), weight = new Int32Array(512);
  for (let d=0; d<512; d++) {
    // Half-pixel centers. Both weights are exactly representable in 1/1024.
    const u=(2*d+1)*length-512;
    const left=u>>10;
    idx[d*2]=Math.max(0,left);
    idx[d*2+1]=Math.min(length-1,left+1);
    weight[d]=u&1023;
  }
  return {idx,weight};
}

// base and strides account for all eight TIFF orientation transforms without
// a second full-resolution image. Alpha is deliberately ignored, never flattened.
export function resize(data: Uint8Array | Uint8ClampedArray, w: number, h: number,
                       orientation=1, originalW=w, originalH=h): Uint8Array {
  let sx=4, sy=w*4, base=0;
  if (orientation===2||orientation===3||orientation===7||orientation===8) {
    base+=sx*(w-1);sx=-sx;
  }
  if (orientation===3||orientation===4||orientation===6||orientation===7) {
    base+=sy*(h-1);sy=-sy;
  }
  if (orientation>=5) {
    [sx,sy]=[sy,sx];
    [originalW,originalH]=[originalH,originalW];
  }
  const {idx:ix,weight:wx}=axis(originalW);
  const {idx:iy,weight:wy}=axis(originalH);
  const sampled=(orientation>=5?originalH:originalW)!==w || (orientation>=5?originalW:originalH)!==h;
  const out=new Uint8Array(512*512*3);
  let dst=0;
  for(let y=0;y<512;y++) {
    const y0=base+(sampled?y*2:iy[y*2]!)*sy, y1=base+(sampled?y*2+1:iy[y*2+1]!)*sy;
    const b1=wy[y]!,b0=1024-b1;
    for(let x=0;x<512;x++){
      const p=(sampled?x*2:ix[x*2]!)*sx,q=(sampled?x*2+1:ix[x*2+1]!)*sx;
      const a1=wx[x]!,a0=1024-a1;
      const l=y0+p,r=y0+q,u=y1+p,v=y1+q;
      for(let c=0;c<3;c++){
        // Keep the two intermediate truncations in OpenCV's byte path.
        const top=(data[l+c]!*a0 + data[r+c]!*a1)>>>3;
        const bot=(data[u+c]!*a0 + data[v+c]!*a1)>>>3;
        out[dst++]=(((b0*top)>>>15)+((b1*bot)>>>15)+2)>>>2;
      }
    }
  }
  return out;
}
