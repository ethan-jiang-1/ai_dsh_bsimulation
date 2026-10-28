import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeFakeDsh } from '../helpers/fake-dsh.mjs';
import { bsim, ROOT, BP } from '../helpers/run.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');

function temp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-data-'));
  return { root, dsh: makeFakeDsh(root, PACK), home: path.join(root, 'home'), data: path.join(root, 'cases') };
}

function setup(root, dsh, home, data, extra = []) {
  return bsim(['setup', '--home', home, '--data', data, '--dsh', dsh, ...extra]);
}

function registry(home) {
  return JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8'));
}

test('doctor --data prints the deployment inventory and its deletion note', () => {
  const { root, dsh, home, data } = temp();
  assert.equal(setup(root, dsh, home, data).status, 0);
  const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port', '--data', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.ok(Array.isArray(payload.data));
  const ids = payload.data.map((row) => row.id);
  for (const id of ['home', 'setup-record', 'cases-root', 'sessions', 'profile', 'pack']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  const cases = payload.data.find((row) => row.id === 'cases-root');
  assert.equal(cases.path, data);
  assert.equal(cases.owner, 'user content');
  assert.match(cases.delete, /never deletes a case/);
  const human = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port', '--data']);
  assert.equal(human.status, 0, human.stderr);
  assert.match(human.stdout, /^data:/m);
  assert.match(human.stdout, /delete: /);
});

test('setup honors BSIM_CASES when --data is absent', () => {
  const { root, dsh, home } = temp();
  const envData = path.join(root, 'env-cases');
  const result = bsim(['setup', '--home', home, '--dsh', dsh], { BSIM_CASES: envData });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(registry(home).profiles.bizsim.casesRoot, envData);
});

test('doctor accepts a missing default root when an ancestor is writable', () => {
  const { dsh, home } = temp();
  fs.mkdirSync(home, { recursive: true });
  const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.match(result.stdout, /PASS cases-root/);
});

test('doctor warns when the case root is inside the DSH home', () => {
  const { root, dsh, home } = temp();
  const inside = path.join(home, 'cases');
  assert.equal(setup(root, dsh, home, inside).status, 0);
  const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /WARN cases-root-in-home/);
});

test('clean is quiet when there is nothing to remove and supports --json', () => {
  const { root, dsh, home } = temp();
  assert.equal(setup(root, dsh, home, path.join(root, 'cases')).status, 0);
  fs.rmSync(path.join(home, 'bizsim/setup.json'));
  const none = bsim(['clean', '--home', home, '--yes', '--json']);
  assert.equal(none.status, 0, none.stderr);
  assert.deepEqual(JSON.parse(none.stdout).removed, []);
  const missingProfile = bsim(['clean', '--home', home, '--profile', 'nope', '--yes']);
  assert.equal(missingProfile.status, 0, missingProfile.stderr);
  assert.match(missingProfile.stdout, /no setup record for profile nope/);
});

test('clean removes only deployment metadata and needs --yes', () => {
  const { root, dsh, home, data } = temp();
  assert.equal(setup(root, dsh, home, data).status, 0);
  const caseDir = path.join(data, 'case-keep');
  fs.mkdirSync(caseDir, { recursive: true });
  fs.writeFileSync(path.join(caseDir, 'state.json'), '{}');
  const session = path.join(home, 'sessions', '--group--', 'session-keep-0001');
  fs.mkdirSync(session, { recursive: true });
  fs.writeFileSync(path.join(session, 'session.v4.jsonl'), '{}\n');

  const no = bsim(['clean', '--home', home]);
  assert.equal(no.status, 2);
  assert.match(no.stderr, /--yes/);
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), true);

  const yes = bsim(['clean', '--home', home, '--yes']);
  assert.equal(yes.status, 0, yes.stderr);
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false);
  assert.equal(fs.existsSync(path.join(caseDir, 'state.json')), true);
  assert.equal(fs.existsSync(path.join(session, 'session.v4.jsonl')), true);
});

test('clean refuses the global home and an invalid profile', () => {
  const { root, dsh, home } = temp();
  assert.equal(setup(root, dsh, home, path.join(root, 'cases')).status, 0);
  const global = bsim(['clean', '--home', path.join(os.homedir(), '.dsh'), '--yes']);
  assert.equal(global.status, 2);
  assert.match(global.stderr, /global DSH home/);
  const profile = bsim(['clean', '--home', home, '--profile', '../escape', '--yes']);
  assert.equal(profile.status, 2);
  assert.match(profile.stderr, /invalid profile name/);
});

test('two profiles keep two records and clean --profile removes one', () => {
  const { root, dsh, home, data } = temp();
  const dataTwo = path.join(root, 'cases-two');
  assert.equal(setup(root, dsh, home, data).status, 0);
  assert.equal(setup(root, dsh, home, dataTwo, ['--profile', 'acme']).status, 0);
  const value = registry(home);
  assert.equal(value.schema, 2);
  assert.deepEqual(Object.keys(value.profiles).sort(), ['acme', 'bizsim']);
  assert.equal(value.profiles.bizsim.casesRoot, data);
  assert.equal(value.profiles.acme.casesRoot, dataTwo);
  const doctor = bsim(['doctor', '--home', home, '--profile', 'acme', '--dsh', dsh, '--no-port']);
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);

  const cleaned = bsim(['clean', '--home', home, '--profile', 'bizsim', '--yes']);
  assert.equal(cleaned.status, 0, cleaned.stderr);
  const after = registry(home);
  assert.deepEqual(Object.keys(after.profiles), ['acme']);
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), true);
});

test('a second profile does not inherit the first profile mode', () => {
  const { root, dsh, home } = temp();
  const sharedProfile = path.join(home, 'profiles/shared');
  fs.mkdirSync(sharedProfile, { recursive: true });
  fs.writeFileSync(path.join(sharedProfile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-shared',
    private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
  }, null, 2));
  fs.writeFileSync(path.join(sharedProfile, 'cordis.patch.yml'), "- id: locale\n  name: '@deepseek-ai/dsh-client-locale'\n  config:\n    preference: en\n");
  assert.equal(setup(root, dsh, home, path.join(root, 'cases-shared'), ['--profile', 'shared']).status, 0);
  assert.equal(setup(root, dsh, home, path.join(root, 'cases-acme'), ['--profile', 'acme']).status, 0);
  const value = registry(home);
  assert.equal(value.profiles.shared.profileMode, 'shared');
  assert.equal(value.profiles.acme.profileMode, 'dedicated');
});

test('a schema-1 record for another profile is reported, not used', () => {
  const { root, dsh, home, data } = temp();
  assert.equal(setup(root, dsh, home, data).status, 0);
  const file = path.join(home, 'bizsim/setup.json');
  const value = registry(home);
  fs.writeFileSync(file, `${JSON.stringify({ schema: 1, ...value.profiles.bizsim }, null, 2)}\n`);
  const doctor = bsim(['doctor', '--home', home, '--profile', 'acme', '--dsh', dsh, '--no-port']);
  assert.match(doctor.stdout, /WARN setup-record/);
});

test('list warns and falls back when the setup record is unreadable', () => {
  const { root, dsh, home, data } = temp();
  assert.equal(setup(root, dsh, home, data).status, 0);
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), '{ not json\n');
  const listed = bsim(['list'], { DSH_HOME: home, BSIM_CASES: '' });
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stderr, /setup record .*unreadable/);
});

test('a schema-1 record is read and upgraded on the next setup', () => {
  const { root, dsh, home, data } = temp();
  assert.equal(setup(root, dsh, home, data).status, 0);
  const file = path.join(home, 'bizsim/setup.json');
  const value = registry(home);
  const legacy = { schema: 1, ...value.profiles.bizsim };
  fs.writeFileSync(file, `${JSON.stringify(legacy, null, 2)}\n`);
  const doctor = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
  assert.equal(setup(root, dsh, home, data).status, 0);
  assert.equal(registry(home).schema, 2);
  assert.equal(registry(home).profiles.bizsim.casesRoot, data);
});

test('list falls back to the setup record and refuses an ambiguous multi-profile home', () => {
  const { root, dsh, home, data } = temp();
  assert.equal(setup(root, dsh, home, data).status, 0);
  const runDir = path.join(data, 'case-listed');
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    initRun({ runDir, bpPath: BP, runType: 'quick_review' });
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
  const listed = bsim(['list'], { DSH_HOME: home, BSIM_CASES: '' });
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /case-listed/);

  assert.equal(setup(root, dsh, home, path.join(root, 'cases-two'), ['--profile', 'acme']).status, 0);
  const ambiguous = bsim(['list'], { DSH_HOME: home, BSIM_CASES: '' });
  assert.equal(ambiguous.status, 2);
  assert.match(ambiguous.stderr, /multiple setup records.*acme, bizsim/);
});

test('init and index refuse DSH-owned roots', () => {
  const { root, dsh, home } = temp();
  assert.equal(setup(root, dsh, home, path.join(root, 'cases')).status, 0);
  for (const [dir, pattern] of [
    [path.join(home, 'sessions', 'case-x'), /session state/],
    [path.join(home, 'workspace-documents', 'case-x'), /workspace documents/],
    [home, /DSH home itself/],
  ]) {
    const init = bsim(['init', dir, '--bp', BP, '--type', 'quick_review'], { DSH_HOME: home });
    assert.equal(init.status, 2, `${dir}: ${init.stdout}`);
    assert.match(init.stderr, pattern);
  }
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  const index = bsim(['index', path.join(home, 'bizsim')], { DSH_HOME: home });
  assert.equal(index.status, 2);
  assert.match(index.stderr, /deployment metadata/);
});

function homePaths(dir) {
  const out = new Set();
  const visit = (abs, rel) => {
    if (!fs.existsSync(abs)) return;
    for (const name of fs.readdirSync(abs)) {
      const childRel = rel ? `${rel}/${name}` : name;
      out.add(childRel);
      if (fs.lstatSync(path.join(abs, name)).isDirectory()) visit(path.join(abs, name), childRel);
    }
  };
  visit(dir, '');
  return out;
}

test('setup writes only inside its declared home roots', () => {
  const { root, dsh, home, data } = temp();
  const before = homePaths(home);
  const result = setup(root, dsh, home, data);
  assert.equal(result.status, 0, result.stderr);
  const added = [...homePaths(home)].filter((rel) => !before.has(rel));
  assert.ok(added.length > 0, 'setup created nothing');
  for (const rel of added) {
    assert.match(
      rel,
      /^(profiles|bizsim|workspace-documents)(\/|$)/,
      `setup wrote outside its declared roots: ${rel}`,
    );
  }
});
