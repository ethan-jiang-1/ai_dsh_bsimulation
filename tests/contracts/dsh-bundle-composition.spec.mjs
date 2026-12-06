import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { at } from '../helpers/paths.mjs';

const req = createRequire(at('package.json'));

async function composeWebBundleWithPack(extraPatches = []) {
  const yaml = req(req.resolve('js-yaml', { paths: [at('.'), at('vendor/dsh')] }));
  const { applyEntryPatches, entryListSchema } = await import(at('vendor/dsh/vendor/include/lib/index.js'));

  const readPatches = (relPath) => {
    const raw = fs.readFileSync(at(relPath), 'utf8');
    const parsed = yaml.load(raw, { schema: entryListSchema });
    assert.ok(Array.isArray(parsed), `${relPath} must parse to a Cordis patch array`);
    return parsed;
  };

  const warnings = [];
  const patches = [
    ...readPatches('vendor/dsh/packages/bundle/base/cordis.patch.yml'),
    ...readPatches('vendor/dsh/packages/bundle/web-app/cordis.patch.yml'),
    ...readPatches('packages/bizsim-pack/cordis.patch.yml'),
    ...extraPatches,
  ];
  const entries = applyEntryPatches([], patches, (message, ...args) => {
    warnings.push(`${message} ${args.join(' ')}`.trim());
  });
  return { entries, warnings };
}

function flattenEntries(entries, out = []) {
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    out.push(entry);
    if (Array.isArray(entry.entries)) flattenEntries(entry.entries, out);
  }
  return out;
}

test('bizsim cordis.patch.yml composes over real upstream DSH base + web-app bundles with zero unmatched row ids', async () => {
  const { entries, warnings } = await composeWebBundleWithPack();
  assert.deepEqual(
    warnings,
    [],
    `packages/bizsim-pack/cordis.patch.yml contains unmatched patch target(s) against upstream DSH bundles: ${warnings.join('; ')}`,
  );

  const byId = new Map(flattenEntries(entries).filter((e) => e.id).map((e) => [e.id, e]));

  // 1. Pack host row is inserted with isolated defaultWorkspace config.
  const hostRow = byId.get('bizsim-hitl-answerer');
  assert.ok(hostRow, 'bizsim-hitl-answerer row must exist in composed web profile');
  assert.equal(hostRow.name, 'dsh-bizsim-pack');
  assert.equal(hostRow.disabled, undefined);
  assert.equal(hostRow.config?.defaultWorkspace?.directoryName, 'default-bsim-workspace');

  // 2. Chinese locale base, Lead agent-preset base, and code-work-view off base are applied onto upstream rows.
  const localeRow = byId.get('locale');
  assert.ok(localeRow, 'upstream locale row must exist');
  assert.equal(localeRow.config?.preference, 'zh');
  const presetRow = byId.get('agent-preset-registry');
  assert.ok(presetRow, 'upstream agent-preset-registry row must exist');
  assert.equal(presetRow.config?.default, 'lead');
  const uiSettingsRow = byId.get('ui-settings');
  assert.ok(uiSettingsRow, 'upstream ui-settings row must exist');
  assert.equal(uiSettingsRow.config?.enabled, false);

  // 3. Exact non-BizSim Web UI chrome rows are disabled in the composed bundle.
  const expectedDisabledChrome = [
    'ui-agent-preset',
    'ui-permission',
    'ui-plugin-manager',
    'ui-schedule',
    'entry-customization',
    'ui-sidebar-terminal',
  ];
  for (const id of expectedDisabledChrome) {
    const row = byId.get(id);
    assert.ok(row, `expected upstream DSH chrome row "${id}" to exist`);
    assert.equal(row.disabled, true, `chrome row "${id}" must be disabled by bizsim-pack`);
  }

  // 4. Core BizSim-required host tools and workspace/session surfaces remain enabled.
  for (const requiredId of ['session', 'llm', 'storage', 'ui-workspace', 'ui-sidebar-right', 'ui-conversation', 'ui-open-in-app']) {
    const row = byId.get(requiredId);
    assert.ok(row, `upstream row "${requiredId}" must exist`);
    assert.notEqual(row.disabled, true, `required DSH row "${requiredId}" must never be disabled`);
  }
});

test('a user profile patch can selectively re-enable any hidden chrome row over bizsim-pack', async () => {
  const { entries, warnings } = await composeWebBundleWithPack([
    { id: 'ui-schedule', disabled: false },
    { id: 'locale', name: '@deepseek-ai/dsh-client-locale', config: { preference: 'en' } },
  ]);
  assert.deepEqual(warnings, []);
  const byId = new Map(flattenEntries(entries).filter((e) => e.id).map((e) => [e.id, e]));
  assert.equal(byId.get('ui-schedule')?.disabled, false);
  assert.equal(byId.get('ui-plugin-manager')?.disabled, true);
  assert.equal(byId.get('locale')?.config?.preference, 'en');
});

test('the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it', async () => {
  const { entries, warnings } = await composeWebBundleWithPack();
  assert.deepEqual(warnings, []);
  const byId = new Map(flattenEntries(entries).filter((e) => e.id).map((e) => [e.id, e]));

  // The tab-bar and preset-selector chrome class: host surfaces a business reader
  // would see and cannot/should not pick — preset dropdown, Plugins, Automations,
  // More/More tools, New Terminal, and the host Trajectory ledger.
  const hiddenChrome = [
    'ui-agent-preset',
    'ui-permission',
    'ui-plugin-manager',
    'ui-schedule',
    'entry-customization',
    'ui-sidebar-terminal',
    'ui-trajectory',
  ];
  for (const id of hiddenChrome) {
    const row = byId.get(id);
    assert.ok(row, `expected upstream DSH chrome row "${id}" to exist`);
    assert.equal(row.disabled, true, `chrome row "${id}" must be disabled by bizsim-pack`);
  }

  // The business surfaces stay on: conversation, both sidebars, the workspace, and ui-open-in-app.
  for (const id of ['ui-conversation', 'ui-sidebar', 'ui-sidebar-right', 'ui-workspace', 'ui-open-in-app']) {
    const row = byId.get(id);
    assert.ok(row, `upstream row "${id}" must exist`);
    assert.notEqual(row.disabled, true, `business surface "${id}" must stay enabled`);
  }

  // Boundary: a user profile patch re-enables the hidden tab — the pack hides
  // the row, it never removes the host's ability to install it.
  const userPatched = await composeWebBundleWithPack([
    { id: 'ui-trajectory', disabled: false },
  ]);
  assert.deepEqual(userPatched.warnings, []);
  const userById = new Map(flattenEntries(userPatched.entries).filter((e) => e.id).map((e) => [e.id, e]));
  assert.equal(userById.get('ui-trajectory')?.disabled, false, 'a user patch must be able to re-enable the tab');
  assert.equal(userById.get('ui-plugin-manager')?.disabled, true, 'the other hidden rows stay hidden');
});

test('the composed BizSim profile defaults the ui-chat work-details mode to compact and a user patch overrides it', async () => {
  const { entries, warnings } = await composeWebBundleWithPack();
  assert.deepEqual(warnings, []);
  const byId = new Map(flattenEntries(entries).filter((e) => e.id).map((e) => [e.id, e]));

  // R-059 (platform/host-boundary): like the locale base, the bundle declares the business-reader default
  // through the ui-chat row Config; the row itself stays enabled.
  const chat = byId.get('ui-chat');
  assert.ok(chat, 'upstream ui-chat row must exist');
  assert.equal(chat.name, '@deepseek-ai/dsh-client-ui-chat');
  assert.equal(chat.config?.transcriptView, 'compact', 'ui-chat work-details base must be compact');
  assert.notEqual(chat.disabled, true, 'ui-chat must stay enabled');
  assert.deepEqual(
    Object.keys(chat.config ?? {}),
    ['transcriptView'],
    'the bundle sets only the work-details mode; the other preferences keep their schema defaults',
  );

  // Boundary: a user profile patch (where the Settings row writes) wins over
  // the bundle base for any of the four modes.
  for (const mode of ['standard', 'detailed', 'verbose']) {
    const userPatched = await composeWebBundleWithPack([
      { id: 'ui-chat', name: '@deepseek-ai/dsh-client-ui-chat', config: { transcriptView: mode } },
    ]);
    assert.deepEqual(userPatched.warnings, []);
    const userById = new Map(flattenEntries(userPatched.entries).filter((e) => e.id).map((e) => [e.id, e]));
    assert.equal(userById.get('ui-chat')?.config?.transcriptView, mode, `a user patch choosing ${mode} must win over the bundle base`);
  }
});
