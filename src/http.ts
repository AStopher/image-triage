import { finding, imageUrl, MAX_BYTES, type Finding } from './core.ts';

export class ScanFailure extends Error {
  readonly retry: boolean;
  constructor(retry: boolean) {
    super(retry ? 'Temporary processing error' : 'Unsupported input or configuration');
    this.retry = retry;
  }
}

export async function bounded(response: Response, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const n = response.headers.get('content-length');
  if (!response.ok || response.redirected || !response.body || (n !== null && (!/^\d+$/.test(n) || Number(n) > max))) {
    await response.body?.cancel().catch(() => {});
    throw new ScanFailure(response.status === 429 || response.status >= 500);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let count = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > max || chunks.length >= 8192) {
        await reader.cancel().catch(() => {});
        throw new ScanFailure(false);
      }
      chunks.push(value);
    }
  } catch(e) { for(const b of chunks)b.fill(0); throw e; }
  finally { reader.releaseLock(); }
  if (count === 0) throw new ScanFailure(false);
  const result = new Uint8Array(count);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
    chunk.fill(0);
  }
  return result;
}
function mediaType(data: Uint8Array): string | undefined {
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if ([137,80,78,71,13,10,26,10].every((c, i) => data[i] === c)) return 'image/png';
  if (String.fromCharCode(...data.slice(0,4)) === 'RIFF' && String.fromCharCode(...data.slice(8,12)) === 'WEBP') return 'image/webp';
}

export type Inspector=(bytes:Uint8Array,mime:string)=>Promise<Finding>;

/** One read-only request to a Reddit CDN. The detector receives bytes in memory. */
export async function scan(url:string,inspect:Inspector,send=fetch):Promise<Finding>{
  const source=imageUrl(url);
  if(!source)throw new ScanFailure(false);
  let data:Uint8Array<ArrayBuffer>;
  let type:string|undefined;
  try{
    const from=await send(source,{method:'GET',redirect:'error',credentials:'omit',
      referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(6000)});
    type=from.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    data=await bounded(from,MAX_BYTES);
  }catch(e){
    if(e instanceof ScanFailure)throw e;
    throw new ScanFailure(true);
  }
  try{
    if(!type||mediaType(data)!==type)throw new ScanFailure(false);
    return finding(await inspect(data,type));
  }catch{
    // A decode/runtime failure never creates a flag or a successful negative result.
    throw new ScanFailure(false);
  }finally{data.fill(0);}
}
