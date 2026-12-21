import {packedAssets} from './pack-assets.mjs';
import {build} from 'esbuild';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
export async function offline(){
  const out=resolve('local-tests/detector.mjs');
  await build({write:false,plugins:[packedAssets],entryPoints:['src/local/detect.ts'],bundle:true,platform:'node',format:'esm',
    minify:true,legalComments:'inline',target:'node24',outfile:out,loader:{'.wasm':'base64','.bin':'base64'}});
  return import(pathToFileURL(out).href);
}
