import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { at } from '../helpers/paths.mjs';

const BUNDLE = at('packages/bizsim-pack/src/client/client.js');

function loadBundle() {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported;
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          assert.equal(id, 'react');
          return { createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids }) };
        });
      },
    },
  };
  // eslint-disable-next-line no-new-func -- evaluate the browser loader wrapper with a fake global
  new Function('window', source)(fakeWindow);
  return { exported, source };
}

function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return (node.kids ?? []).map(textOf).join('');
}

const ASK = {
  question: 'Which route?',
  recommended: 'B',
  recorded: { option: 'A' },
  options: [
    { label: 'A', consequence: 'Slow but safe', protocol_option: 'path_a' },
    { label: 'B', consequence: 'Fast, more risk', protocol_option: 'path_b' },
    { label: 'C', consequence: 'Stop here', protocol_option: 'path_c' },
  ],
};

test('askOptions lists every option with recommended and recorded flags', () => {
  const { exported } = loadBundle();
  assert.equal(typeof exported.askOptions, 'function', 'the bundle must export askOptions');
  const view = exported.askOptions(ASK, false);
  assert.equal(view.total, 3);
  assert.equal(view.hidden, 0);
  assert.equal(view.expanded, false);
  assert.deepEqual(view.items.map((item) => item.index), [1, 2, 3]);
  assert.deepEqual(view.items.map((item) => item.label), ['A', 'B', 'C']);
  assert.deepEqual(view.items.map((item) => item.consequence), ['Slow but safe', 'Fast, more risk', 'Stop here']);
  assert.deepEqual(view.items.map((item) => item.recommended), [false, true, false]);
  assert.deepEqual(view.items.map((item) => item.recorded), [true, false, false]);
  assert.equal(view.recommended, 'B');
  assert.equal(view.recorded, 'A');
});

test('askOptions folds past three and keeps all options when expanded', () => {
  const { exported } = loadBundle();
  const five = {
    options: [1, 2, 3, 4, 5].map((n) => ({ label: 'L' + n, consequence: 'C' + n })),
    recommended: '',
  };
  const folded = exported.askOptions(five, false);
  assert.equal(folded.total, 5);
  assert.equal(folded.items.length, 3);
  assert.equal(folded.hidden, 2);
  const open = exported.askOptions(five, true);
  assert.equal(open.items.length, 5);
  assert.equal(open.hidden, 0);
  assert.equal(open.recommended, null, 'an empty recommendation must not become a label');
  assert.deepEqual(open.items.map((item) => item.recommended), [false, false, false, false, false]);
});

test('askOptions is empty-safe', () => {
  const { exported } = loadBundle();
  const view = exported.askOptions(null, false);
  assert.equal(view.total, 0);
  assert.deepEqual(view.items, []);
  assert.equal(view.hidden, 0);
});

test('relativeTime renders locale-aware copy on a fixed clock', () => {
  const { exported } = loadBundle();
  const now = Date.parse('2026-10-25T04:00:00.000Z');
  assert.equal(exported.relativeTime('2026-10-23T04:00:00.000Z', 'zh', now), '前天');
  assert.equal(exported.relativeTime('2026-10-23T04:00:00.000Z', 'en', now), '2 days ago');
  assert.equal(exported.relativeTime('2026-10-25T03:59:50.000Z', 'zh', now), '现在');
  assert.equal(exported.relativeTime('2026-10-25T03:59:50.000Z', 'en', now), 'now');
  assert.equal(exported.relativeTime('2026-10-25T05:00:00.000Z', 'en', now), 'in 1 hour');
  assert.equal(exported.relativeTime('not-a-date', 'en', now), null);
});

test('the chip renders the 16px mark plus the dictionary label', () => {
  const { exported } = loadBundle();
  const registrations = [];
  let dictionaries = null;
  let active = 'zh';
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      bind: () => (key) => (dictionaries && dictionaries[active] ? dictionaries[active][key] : key),
      register: (_namespace, registered) => { dictionaries = registered; return () => {}; },
      getLocale: () => ({ id: active }),
    },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) }, create: () => Promise.resolve('s') },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    get: () => undefined,
    sidebarRightTabs: { register: () => () => {} },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
    },
  };
  exported.apply(ctx);
  const chips = registrations.filter((entry) => entry.name === 'sidebar.right.pane.tab.title');
  assert.equal(chips.length, 5);
  const casesChip = chips.find((entry) => entry.key === 'dsh-bizsim-cases');
  const node = casesChip.component();
  assert.equal(textOf(node), '案件');
  const mark = node.kids[0];
  assert.equal(mark.props.size, 16, 'the chip mark must be 16px');
  assert.equal(typeof mark.type, 'function');
  const cockpitChip = chips.find((entry) => entry.key === 'dsh-bizsim-pack');
  assert.equal(textOf(cockpitChip.component()), 'BizSim');
  const processChip = chips.find((entry) => entry.key === 'dsh-bizsim-process');
  assert.equal(textOf(processChip.component()), '过程');
  assert.equal(processChip.component().kids[0].props.size, 16);
});

test('the surface stylesheet is token-only, focus-visible, and motion-aware', () => {
  const { exported, source } = loadBundle();
  const css = exported.SURFACE_CSS;
  assert.equal(typeof css, 'string', 'the bundle must export the surface stylesheet');
  assert.match(css, /--dsw-alias-/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'the stylesheet must use tokens, not hex');
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /\.bsim-table-wrap\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.bsim-chip\s*\{[^}]*gap:\s*5px/);
  assert.match(source, /bizsim-surface/);
  assert.match(source, /id=.bizsim-surface.|bizsim-surface/);
});
