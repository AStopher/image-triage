import assert from 'node:assert/strict';
import test from 'node:test';
import {fake} from './fakes.ts';

test('Installation and upgrade use only the generated diagnostic, even while HTTP is off',async t=>{
  const {scope,log,requested,call}=fake(false);
  const lines:unknown[][]=[];
  t.mock.method(console,'info',(...args:unknown[])=>lines.push(args));
  t.mock.method(console,'error',(...args:unknown[])=>lines.push(args));
  scope.config=async()=>{throw Error('No real community settings required');};
  await call('lifecycle/install',{});
  scope.selfTest=async()=>{throw Error('sensitive diagnostic detail');};
  await call('lifecycle/upgrade',{});
  assert.deepEqual(lines,[['ImageBouncer install self-test passed'],['ImageBouncer install self-test failed']]);
  assert.equal(log.length+requested.length,0);
});
