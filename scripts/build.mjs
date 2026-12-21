import {packedAssets} from './pack-assets.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isBuiltin } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import * as esbuild from 'esbuild';
import { parseAppConfigJson } from '@devvit/shared-types/schemas/config-file.v1.js';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { configure } from './configure.mjs';

const require = createRequire(import.meta.url);
const read = name => JSON.parse(readFileSync(name, 'utf8'));
const ajv = new Ajv({strict:false, allErrors:true});
addFormats(ajv);
ajv.addFormat('https-url', /^https:\/\//);
ajv.addSchema(require('@devvit/shared-types/schemas/products.json'));
const validate = ajv.compile(require('@devvit/shared-types/schemas/config-file.v1.json'));
const config = read('devvit.json');
const deploy = read('src/deployment.json');
if (!validate(config)) throw Error(ajv.errorsText(validate.errors));
const parsed = parseAppConfigJson(config, false);

const expected=configure(config,deploy.enabled?[deploy.privacy,deploy.terms]:['--off']);
if(!isDeepStrictEqual(expected,{config,deployment:deploy})||parsed.permissions.http.enable!==deploy.enabled||
   config.scheduler || config.permissions.redis !== true || config.settings.global||config.settings.subreddit.mode.defaultValue!=='off'||config.server.externalEndpoints) {
  throw Error('Unexpected permissions or host configuration.');
}
const opts = {
  write:false, plugins:[packedAssets],
  entryPoints: ['src/main.ts'], outfile:'dist/server/index.cjs',
  bundle:true, format:'cjs', platform:'node', target:'node24', loader:{'.bin':'base64','.wasm':'base64'},
  minify:true, sourcemap:false, metafile:true, legalComments:'inline',
  logLevel:'warning'
};
if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(opts);
  await ctx.watch();
} else {
  const {metafile} = await esbuild.build(opts);
  for (const output of Object.values(metafile.outputs)) {
    for (const ref of output.imports) {
      if (ref.external && !isBuiltin(ref.path)) throw Error('Unexpected external module ' + ref.path);
    }
  }
  const code=readFileSync(opts.outfile);
  const {MAX_LINKED_BUNDLE_SIZE_BYTES}=await import('@devvit/shared-types/BundleSize.js');
  const spare=MAX_LINKED_BUNDLE_SIZE_BYTES-code.length;
  if(spare<256*1024)throw Error('Too little room for Devvit linking overhead.');
  console.log('Validated the server code and config. HTTP '+(deploy.enabled?'limited to two Reddit media domains.':'disabled.'));
  console.log('Code bytes',code.length,'bytes remaining before Devvit linking',spare);
}
