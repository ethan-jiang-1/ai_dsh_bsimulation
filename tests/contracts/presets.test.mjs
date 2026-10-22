import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('../..', import.meta.url).pathname);
const preset = (role) => fs.readFileSync(path.join(root, `packages/bizsim-pack/presets/${role}/agent.cordis.yml`), 'utf8');

test('only the Lead has the web tool face', () => {
  assert.doesNotMatch(preset('analyst'), /dsh-tool-web/, 'analyst must request research through the Lead');
  assert.doesNotMatch(preset('critic'), /dsh-tool-web/, 'critic must request research through the Lead');
  assert.match(preset('lead'), /dsh-tool-web/, 'the Lead owns the approved batch');
});
