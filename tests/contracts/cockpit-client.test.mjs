import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PACKAGE = path.resolve('packages/bizsim-pack/package.json');
const BUNDLE = path.resolve('packages/bizsim-pack/src/client/client.js');

function loadBundle() {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported;
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          assert.equal(id, 'react');
          return {};
        });
      },
    },
  };
  // eslint-disable-next-line no-new-func -- evaluate the browser loader wrapper with a fake global
  new Function('window', source)(fakeWindow);
  return exported;
}

test('the pack declares the client bundle and its package edges', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8'));
  assert.equal(pkg.exports['./client'], './src/client/client.js');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-renderer'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session'));
});

test('the client bundle registers the cockpit type, body, and title', () => {
  const exported = loadBundle();
  assert.deepEqual(exported.inject, ['slots', 'sidebarRightTabs']);
  const types = [];
  const registrations = [];
  const ctx = {
    effect: (fn) => fn(),
    sidebarRightTabs: { register: (definition) => { types.push(definition); return () => {}; } },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options) => { registrations.push(options); return () => {}; },
    },
  };
  exported.apply(ctx);
  assert.equal(types.length, 1);
  assert.equal(types[0].id, 'dsh-bizsim-pack');
  assert.equal(types[0].kind, 'bizsim-cockpit');
  assert.equal(types[0].title(''), 'BizSim');
  assert.equal(types[0].guide[0].title(), 'BizSim Cockpit');
  assert.deepEqual(registrations.map((entry) => entry.name), [
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
  ]);
  for (const entry of registrations) assert.equal(entry.key, 'dsh-bizsim-pack');
});
