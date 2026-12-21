import {readEmbedded} from './sdk.mjs';
import {classifyDocument,type RecordCheck} from './policy.ts';

// Presence is only a fast path for skipping files that have no C2PA marker.
function hasMarker(data:Uint8Array) {
  for (let i=0,end=data.length-3; i<end; i++) {
    if ((data[i]!|32)===99 && data[i+1]===50 && (data[i+2]!|32)===112 && (data[i+3]!|32)===97) return true;
  }
  return false;
}

/** Read supported, size-checked still images locally. Never accept an external manifest. */
export async function verify(bytes:Uint8Array,mime:string):Promise<RecordCheck> {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length>12*1024*1024 ||
      !['image/jpeg','image/png','image/webp'].includes(mime)) return {recordStatus:'error',records:[]};
  if (!hasMarker(bytes)) return {recordStatus:'absent',records:[]};
  try {
    const doc=await readEmbedded(bytes,mime);
    return classifyDocument(doc);
  } catch {
    // No disclosure of metadata, certificate details or invalid file contents.
    return {recordStatus:'error',records:[]};
  }
}
