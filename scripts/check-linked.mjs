// Use the same pinned builder as devvit bundle --linked. No sign-in or network.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {parseAppConfigJson} from '@devvit/shared-types/schemas/config-file.v1.js';
import {MAX_LINKED_BUNDLE_SIZE_BYTES} from '@devvit/shared-types/BundleSize.js';

const require=createRequire(import.meta.url);
const devvit=createRequire(require.resolve('devvit/package.json'));
const cli=createRequire(devvit.resolve('@devvit/cli/package.json'));
const {ESBuildPack}=cli('@devvit/build-pack/esbuild/ESBuildPack.js');
const {DefaultBuilder}=cli('@devvit/builders/Builder.js');
const {ResolverWithPlugins}=cli('@devvit/linkers/ResolverWithPlugins.js');
const {LOCAL_HOSTNAME}=cli('@devvit/shared-types/HostnameUtil.js');
const {LinkedBundle}=cli('@devvit/protos/types/devvit/runtime/bundle.js');

const config=parseAppConfigJson(JSON.parse(readFileSync('devvit.json','utf8')),false);
const {name,version}=JSON.parse(readFileSync('package.json','utf8'));
const builder=new DefaultBuilder(new ESBuildPack({hostname:LOCAL_HOSTNAME}),new ResolverWithPlugins());
try{
  const result=await builder.build({config,root:process.cwd(),info:{name,owner:'local',version},minify:'None'});
  if(result.errors.length||!result.bundles.length)
    throw Error('Devvit linker failed: '+JSON.stringify(result.errors).slice(0,800));
  for(const bundle of result.bundles){
    const size=LinkedBundle.encode(bundle).finish().length;
    const spare=MAX_LINKED_BUNDLE_SIZE_BYTES-size;
    console.log('Local linked Devvit bundle',size,'bytes. Remaining',spare,'bytes.');
    if(spare<64*1024)throw Error('Insufficient room for platform metadata.');
  }
}finally{
  await builder.dispose();
}
