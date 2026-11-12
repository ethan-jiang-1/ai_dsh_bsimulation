import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { at } from '../helpers/paths.mjs';

const BUNDLE = at('packages/bizsim-pack/src/client/client.js');

// The bundle is a browser module; evaluate the loader wrapper with a React stub
// that records elements. The shell is a pure function, so the test can render it
// without hooks.
function loadBundle() {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported;
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          assert.equal(id, 'react');
          return {
            createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids }),
          };
        });
      },
    },
  };
  // eslint-disable-next-line no-new-func -- evaluate the browser loader wrapper with a fake global
  new Function('window', source)(fakeWindow);
  return { exported, source };
}

test('the cockpit shell fills the pane and owns its scroll', () => {
  const { exported } = loadBundle();
  assert.equal(typeof exported.CockpitShell, 'function', 'the bundle must export CockpitShell');
  const shell = exported.SHELL;
  assert.ok(shell, 'the bundle must export the shell styles');
  assert.equal(shell.root.height, '100%');
  assert.equal(shell.root.minHeight, 0);
  assert.equal(shell.root.display, 'flex');
  assert.equal(shell.root.flexDirection, 'column');
  assert.equal(shell.header.flex, '0 0 38px');
  assert.equal(shell.header.height, '38px');
  assert.equal(shell.body.flex, '1 1 auto');
  assert.equal(shell.body.minHeight, 0);
  assert.equal(shell.body.overflowY, 'auto');
  assert.equal(shell.body.overscrollBehavior, 'contain');
  assert.equal(shell.body.scrollbarGutter, 'stable');
  assert.equal(shell.content.maxWidth, 720);
  assert.equal(shell.content.margin, '0 auto');
  assert.match(String(shell.content.padding), /16px/);
  assert.equal(shell.content.boxSizing, 'border-box');
});

test('the cockpit shell renders a fixed header and a scrolling body', () => {
  const { exported } = loadBundle();
  const tree = exported.CockpitShell({
    kind: 'cases',
    header: { type: 'header-stub' },
    children: { type: 'body-stub' },
  });
  assert.equal(tree.type, 'div');
  assert.equal(tree.props['data-bizsim-shell'], 'cases');
  assert.equal(tree.props.style, exported.SHELL.root);
  const [header, body] = tree.kids;
  assert.equal(header.props.style, exported.SHELL.header);
  assert.equal(body.props.style, exported.SHELL.body);
  assert.equal(body.props['data-bizsim-body'], '');
  const content = body.kids[0];
  assert.equal(content.props.style, exported.SHELL.content);
  assert.equal(content.kids[0].type, 'body-stub');
});

test('both sidebar tab bodies render through the shell', () => {
  const { source } = loadBundle();
  const uses = [...source.matchAll(/createElement\(CockpitShell/g)];
  assert.equal(uses.length, 5, 'Brief, Cases, Process, New, and Settings must all render through CockpitShell');
  assert.doesNotMatch(source, /padding:\s*0\b[^}]*\}\s*,\s*React\.createElement\('div'/, 'the tab root must not render with zero inset');
});
