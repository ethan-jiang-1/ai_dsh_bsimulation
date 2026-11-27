import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Loader from '@deepseek-ai/cordis-plugin-loader';
import { at } from '../helpers/paths.mjs';
import { elementReact } from '../helpers/client-bundle.mjs';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';
import { hasDshPrimitives } from '../../packages/bizsim-pack/src/client/dsh-primitives.mjs';
import { buildClient } from '../../tools/build/client.mjs';

const DIR = at('packages/bizsim-pack/src/client');
const BUNDLE = at('packages/bizsim-pack/client/client.js');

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

test('client.js is the fresh rolldown AST build of the module graph and compiles multiline ESM syntax', async () => {
  assert.equal(fs.existsSync(path.join(DIR, 'client.js')), false, 'generated client.js must not sit inside src/client/');
  assert.equal(fs.existsSync(BUNDLE), true, 'packages/bizsim-pack/client/client.js must exist');
  assert.equal(fs.readFileSync(BUNDLE, 'utf8'), await buildClient(), 'client/client.js is stale; run pnpm build:client');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-rolldown-ast-'));
  try {
    fs.writeFileSync(
      path.join(tmp, 'a.mjs'),
      'const localCollision = "alpha";\nexport function computeA(\n  x,\n) {\n  return localCollision + ":" + x;\n}\n',
    );
    fs.writeFileSync(
      path.join(tmp, 'b.mjs'),
      'const localCollision = "beta";\nfunction computeB(y) { return localCollision + ":" + y; }\nexport {\n  computeB as aliasedB,\n};\n',
    );
    fs.writeFileSync(
      path.join(tmp, 'entry.mjs'),
      [
        'import {',
        '  computeA,',
        "} from './a.mjs';",
        'import {',
        '  aliasedB,',
        "} from './b.mjs';",
        'function createClient(react) {',
        '  const tag = computeA(1) + "|" + aliasedB(2) + "|" + typeof react.createElement;',
        '  return { apply: function () { return tag; }, inject: ["slots"] };',
        '}',
        'export {',
        '  createClient,',
        '};',
        '',
      ].join('\n'),
    );
    const bundled = await buildClient({ entryFile: path.join(tmp, 'entry.mjs') });
    let loaded;
    new Function('window', bundled)({
      __ModuleLoader__: {
        load: ({ factory }) => {
          loaded = factory((id) => (id === 'react' ? elementReact : null));
        },
      },
    });
    assert.deepEqual(Object.keys(loaded).sort(), ['apply', 'inject']);
    assert.equal(loaded.apply(), 'alpha:1|beta:2|function');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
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
  assert.deepEqual(Object.keys(client).sort(), ['apply', 'inject'], 'createClient must expose only { apply, inject }');
  assert.ok(Array.isArray(client.inject) && client.inject.length > 0);
  assert.equal(typeof client.apply, 'function');
  const loader = Object.create(Loader.prototype);
  assert.equal(loader.unwrapExports(client), client, 'unwrapExports must round-trip the client namespace');
});

test('the shipped artifact is the client object, not a default-export wrapper', () => {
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
  assert.deepEqual(Object.keys(exported).sort(), ['apply', 'inject'], 'shipped client factory must export only { apply, inject }');
  assert.equal(typeof exported.apply, 'function');
  assert.ok(Array.isArray(exported.inject));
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
        withPrimitives = factory((id) => (id === 'react' ? elementReact : mockPrimitives));
      },
    },
  });
  assert.deepEqual(Object.keys(withPrimitives).sort(), ['apply', 'inject']);
  createClient(elementReact, mockPrimitives);
  assert.equal(hasDshPrimitives(), true, 'resolved host primitives must activate the adapter');
  createClient(elementReact);
  assert.equal(hasDshPrimitives(), false, 'missing primitives must fall back gracefully');
});
