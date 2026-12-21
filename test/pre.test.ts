import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preprocess} from '../src/local/pre/pre.ts';

const N=512*512;

test('preprocessing rejects unexpected image dimensions',()=>{
  assert.throws(()=>preprocess(new Uint8Array(512*512*4)), RangeError);
  assert.throws(()=>preprocess(new Uint8Array(0)), RangeError);
});

test('black image has zero RGB, finite residual and FFT, and eight symmetric carriers',()=>{
  const out=preprocess(new Uint8Array(N*3));
  assert.equal(out.length,6*N);
  assert.ok(out.subarray(0,5*N).every(x=>x===0));
  const mask=out.subarray(5*N);
  assert.equal(mask.reduce((a,b)=>a+b),8);
  for (const d of [14*512+14,126*512+14,98*512-14,128*512+128]) {
    assert.equal(mask[256*512+256+d],1);
    assert.equal(mask[256*512+256-d],1);
  }
});

test('the six planes follow the original OpenSynthID preprocessing order and values',()=>{
  const rgb=new Uint8Array(N*3);
  for(let i=0;i<rgb.length;i++) rgb[i]=i*73 ^ (i>>>3)*19 ^ (i>>>13)*23;
  const out=preprocess(rgb);
  assert.ok(out.every(Number.isFinite));
  assert.equal(out[4*N+256*512+256],1);
  // Fixed reference points from the Python pipeline, including boundary cases.
  for (const [p,d,m] of [
    [0,-0.2142727971,0.1540118307],
    [1,-0.0274444520,0.1963686198],
    [510,0.2214964181,0.1472839415],
    [511,-0.1756931394,0.1963686198],
    [1023,-0.0938431919,0.2334660292],
    [1031,-0.0530068912,0.3115154207],
    [14045,0.0493007302,0.1446792930],
    [34565,0.1400469393,0.1977834702],
    [114034,0.1229686514,0.1744934022],
    [131330,0.0014638106,0.1570850909],
    [145149,-0.2143262625,0.2177550495],
    [262143,-0.1025939807,0.3109037280]
  ] as const) {
    for (let c=0;c<3;c++) assert.equal(out[c*N+p],Math.fround(rgb[3*p+c]!/255));
    assert.ok(Math.abs(out[3*N+p]!-d)<1e-6);
    assert.ok(Math.abs(out[4*N+p]!-m)<1e-6);
  }
});
