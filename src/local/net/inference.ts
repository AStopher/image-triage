/** Pure CPU engine for one image per job. The model and WASM are build-time imports. */
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';

export type PixelReport = {score:number; margin:number; gate:'0.14'|'0.50'|'0.99'|null};
export type Network = (input:Float32Array)=>PixelReport;
type Native = WebAssembly.Exports & {
  memory:WebAssembly.Memory; weights():number; input():number; size():number; infer():number;
};
const expectedLength=22096984;
function verified(data:Uint8Array,hash:string) {
  if(createHash('sha256').update(data).digest('hex')!==hash) throw Error('Detector asset integrity check failed');
}
export function createNetwork(code:Uint8Array,stream:Uint8Array):Network {
  verified(code,'1a2ef6219354ecf7b9101be57237f40db33592fb18c90048ace043ef04e19f59');
  verified(stream,'b5d6ec8511b0ab4d99a87b2e9c1322e8266c4af770c22adb3a068e3dfa2c6c2e');
  if(new Uint8Array(new Uint16Array([1]).buffer)[0]!==1) throw Error('Requires little-endian typed arrays');
  const instance=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(code)));
  const runner=instance.exports as Native;
  const memory=runner.memory.buffer;
  const unpacked=inflateSync(stream,{maxOutputLength:expectedLength});
  if(unpacked.length!==expectedLength)throw Error('Truncated detector parameters');
  new Uint8Array(memory,runner.weights(),expectedLength).set(unpacked);
  const view=new Float32Array(memory,runner.input(),512*512*6);
  return (input:Float32Array)=>{
    if(input.length!==view.length)throw Error('Invalid model input shape');
    view.set(input);
    try{
      const out=new Float64Array(memory,runner.infer(),2);
      if(!Number.isFinite(out[0])||!Number.isFinite(out[1])||runner.size()!==expectedLength)
        throw Error('Invalid detector output');
      // Compare the unrounded float32 sigmoid with each cutoff, then the independent margin.
      const score=Math.fround(1/(1+Math.exp(-out[0]!))),margin=out[1]!;
      const gate=margin<0?null:score>=0.99?'0.99':score>=0.5?'0.50':score>=0.14?'0.14':null;
      return {score,margin,gate};
    }finally{
      // Clear all mutable tensor storage between requests. Weights are read-only.
      const start=runner.weights(),end=start+expectedLength;
      // Globals used for computation follow the weight block in this linked module.
      new Uint8Array(memory,end).fill(0);
      view.fill(0);
    }
  };
}
