import { Buffer } from 'node:buffer';
import { decode } from './decode/decode.ts';
import { preprocess } from './pre/pre.ts';
import { createNetwork, type Network } from './net/inference.ts';
import { verify } from './records/verify.ts';
import { finding, type Finding } from '../core.ts';
import wasm from './net/model.wasm';
import parameters from './net/params.bin';

let engine:Network|undefined;
function instance():Network {
  return engine ??= createNetwork(Buffer.from(wasm,'base64'),Buffer.from(parameters,'base64'));
}

/** Everything from decode to the two-stage decision runs in this Devvit server.
 * Keep scores out of the moderator UI. No inference keys, remote URLs or disk I/O.
 * The network call is synchronous and its input/scratch tensors are cleared on return.
 */
export async function detectImage(bytes:Uint8Array,mime:string,signedOnly=false):Promise<Finding> {
  const rgb=await decode(bytes,mime);
  try{
    const record=await verify(bytes,mime);
    if(signedOnly){
      if(record.recordStatus==='error') throw Error('Credential reader unavailable');
      return finding({schema:1,pixel:null,...record});
    }
    const input=preprocess(rgb);
    try{
      const {gate}=instance()(input);
      return finding({schema:1,pixel:gate,...record});
    }finally{input.fill(0);}
  }finally{rgb.fill(0);}
}
