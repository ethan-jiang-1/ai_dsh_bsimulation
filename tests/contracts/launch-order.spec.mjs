import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/run.mjs';

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('the dev launcher performs only the native DSH order', () => {
  const gui = read('tools/dev/gui.sh');
  assert.match(gui, /--from-default-profile web/, 'profile creation must use the host command');
  assert.match(gui, /plugin --profile bizsim add/, 'install must use the host plugin command');
  assert.match(gui, /--profile bizsim/, 'launch must name the profile');
  assert.match(gui, /--port/, 'launch must pass a port to the host');
  assert.match(gui, /apps\/cli\/lib\/bin\.js/, 'launch must use the pinned DSH CLI');
});

test('the dev guide states the native order and the wrapper boundary', () => {
  const guide = read('docs/engineering/dev-environment.md');
  assert.match(guide, /profile → install → `dsh --profile bizsim`/, 'the guide must name the native order');
  assert.match(guide, /performs exactly those three steps/, 'the guide must enumerate the three host steps');
  assert.match(guide, /not a second launch order/, 'the guide must say the wrapper is not a launch order');
  assert.match(guide, /no fourth start path/, 'the guide must forbid a fourth start path');
});
