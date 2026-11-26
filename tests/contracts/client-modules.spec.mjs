import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Loader from '@deepseek-ai/cordis-plugin-loader';
import { at } from '../helpers/paths.mjs';
import { elementReact } from '../helpers/client-bundle.mjs';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';
import { ORDER, buildClient } from '../../tools/build/client.mjs';

const DIR = at('packages/bizsim-pack/src/client');
const BUNDLE = path.join(DIR, 'client.js');

function modules() {
  const out = [];
  for (const entry of fs.readdirSync(DIR, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.mjs')) out.push(entry.name);
    if (entry.isDirectory()) {
      for (const child of fs.readdirSync(path.join(DIR, entry.name))) {
        if (child.endsWith('.mjs')) out.push(`${entry.name}/${child}`);
      }
    }
  }
  return out.sort();
}

test('client.js is the fresh build of the module graph', () => {
  assert.equal(fs.readFileSync(BUNDLE, 'utf8'), buildClient(), 'client.js is stale; run pnpm build:client');
  assert.deepEqual(modules(), [...ORDER].sort(), 'every module appears once in the build order, and no module is left out');
});

test('each module stays under the reading budget and is named in the map', () => {
  const map = fs.readFileSync(path.join(DIR, 'README.md'), 'utf8');
  for (const rel of modules()) {
    const lines = fs.readFileSync(path.join(DIR, rel), 'utf8').split('\n').length;
    assert.ok(lines <= 400, `${rel} is ${lines} lines (budget 400)`);
    assert.ok(map.includes(`\`${rel}\``), `${rel} is not in src/client/README.md`);
  }
});

test('the module namespace has no default export, and the client survives the real Loader unwrap', async () => {
  const ns = await import('../../packages/bizsim-pack/src/client/index.mjs');
  assert.equal('default' in ns, false, 'a default export makes Loader.unwrapExports discard inject (postmortem 0001)');
  const client = createClient(elementReact);
  assert.equal('default' in client, false);
  assert.ok(Array.isArray(client.inject) && client.inject.length > 0);
  assert.equal(typeof client.apply, 'function');
  const loader = Object.create(Loader.prototype);
  assert.equal(loader.unwrapExports(client), client, 'unwrapExports must round-trip the client namespace');
});

test('the shipped artifact is the client object, not a default-export wrapper', () => {
  // This is the one place that evaluates the generated artifact: the guard is
  // about the shipped shape, and the contract suites import the real module.
  let exported;
  const requested = [];
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          requested.push(id);
          if (id === 'react') return elementReact;
          if (id === '@deepseek-ai/dsh-client-ui-primitives') throw new Error('absent in keyless node');
          throw new Error(`unexpected require: ${id}`);
        });
      },
    },
  };
  new Function('window', fs.readFileSync(BUNDLE, 'utf8'))(fakeWindow);
  assert.deepEqual(requested, ['react', '@deepseek-ai/dsh-client-ui-primitives']);
  assert.equal('default' in exported, false, 'the loader would drop inject if the artifact exposed default');
  assert.equal(typeof exported.apply, 'function');
  assert.ok(Array.isArray(exported.inject));
  assert.equal(exported.hasDshPrimitives(), false, 'missing primitives must fall back gracefully');
  const loader = Object.create(Loader.prototype);
  assert.equal(loader.unwrapExports(exported), exported);

  const mockPrimitives = {
    Tag: (p) => ({ type: 'mock-dsh-tag', props: p }),
    Button: { $$typeof: Symbol.for('react.forward_ref'), render: (p) => ({ type: 'mock-dsh-button', props: p }) },
  };
  let withPrimitives;
  new Function('window', fs.readFileSync(BUNDLE, 'utf8'))({
    __ModuleLoader__: {
      load: ({ factory }) => {
        withPrimitives = factory((id) => id === 'react' ? elementReact : mockPrimitives);
      },
    },
  });
  assert.equal(withPrimitives.hasDshPrimitives(), true, 'resolved host primitives must activate the adapter');
  withPrimitives.hasDshPrimitives();
  createClient(elementReact);
});
