import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {parseAppConfigJson} from '@devvit/shared-types/schemas/config-file.v1.js';
import {checkedUrl,configure} from '../scripts/configure.mjs';
const config=JSON.parse(readFileSync('devvit.json','utf8'));
const require=createRequire(import.meta.url);
const validator=new Ajv({strict:false,allErrors:true});
addFormats(validator);
validator.addFormat('https-url',/^https:\/\//);
validator.addSchema(require('@devvit/shared-types/schemas/products.json'));
const validate=validator.compile(require('@devvit/shared-types/schemas/config-file.v1.json'));

test('SDK and schema accept both configurations. No secret and no third-party hosts.',()=>{
  const off=configure(config,['--off']);
  const live=configure(config,['https://operator.sample.dev/privacy','https://operator.sample.dev/terms']);
  assert.equal(config.name,'image-triage');
  for(const version of [config,off.config,live.config]){
    assert.equal(validate(version),true);
    const parsed=parseAppConfigJson(structuredClone(version),false);
    assert.equal(parsed.menu.items.length,3);
    assert.equal(parsed.permissions.http.enable,version.permissions.http.enable);
    assert.equal(version.settings.global,undefined);
    assert.equal(version.settings.subreddit.mode.defaultValue,'off');
    assert.equal(version.settings.subreddit.gate.defaultValue,'0.99');
    assert.equal(version.settings.subreddit.includePrivate.defaultValue,false);
    assert.equal(version.server.externalEndpoints,undefined);
  }
  assert.deepEqual(live.config.permissions.http,{enable:true,domains:['i.redd.it','preview.redd.it']});
  assert.deepEqual(off.config.permissions.http,{enable:false,domains:[]});
  assert.deepEqual(configure(live.config,['--off']),off);
});
test('Configuration accepts two public policy pages and has no processor setting',()=>{
  for(const input of ['http://sample.dev','https://127.0.0.1','https://2130706433','https://localhost',
    'https://user@sample.dev','https://sample.dev:8080','https://*.sample.dev','https://sample.dev?a=b',
    'https://sample.dev#top','https://sample.internal','https://i.redd.it','https://demo.example.com','https://example.org']){
      assert.throws(()=>checkedUrl(input));
  }
  assert.throws(()=>configure(config,['x']));
  assert.throws(()=>configure(config,['https://x.sample.dev/t','https://x.sample.dev/t']));
  assert.throws(()=>configure(config,['https://third.sample.dev','https://x.sample.dev/t','https://x.sample.dev/p']));
});
