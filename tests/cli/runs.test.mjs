import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveCasesRoot, listRuns } from '../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs';
import { BP, bsim, writeAssessment, writeBasis, writePanel, writeScenarios } from '../helpers/run.mjs';

function root() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-runs-'));
}

function initBundle(directory, name) {
  const runDir = path.join(directory, name);
  const result = bsim(['init', runDir, '--bp', BP, '--type', 'quick_review']);
  assert.equal(result.status, 0, result.stderr);
  return runDir;
}

function makeLegacy(runDir) {
  writeBasis(runDir);
  writeScenarios(runDir);
  writeAssessment(runDir);
  writePanel(runDir);
  const file = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete state.run_schema_version;
  delete state.created_with;
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true });
}

test('help lists list and index', () => {
  const { status, stdout } = bsim(['--help']);
  assert.equal(status, 0);
  assert.match(stdout, /bsim list \[runsRoot\]/);
  assert.match(stdout, /bsim index \[runsRoot\]/);
});

test('list shows every run without selecting a latest', () => {
  const directory = root();
  initBundle(directory, 'a');
  initBundle(directory, 'b');

  const text = bsim(['list', directory]);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /\ba\b/);
  assert.match(text.stdout, /\bb\b/);
  assert.doesNotMatch(text.stdout, /latest/i);
  assert.match(text.stdout, /\(H0 pending\)/);

  const json = bsim(['list', directory, '--json']);
  assert.equal(json.status, 0, json.stderr);
  const rows = JSON.parse(json.stdout);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => row.run_id), ['a', 'b']);
  assert.equal(rows.some((row) => 'latest' in row), false);
  assert.equal(rows[0].run_schema_version, 10);
});

test('index is derived and never writes state', () => {
  const directory = root();
  const a = initBundle(directory, 'a');
  initBundle(directory, 'b');
  const before = fs.readFileSync(path.join(a, 'state.json'), 'utf8');
  const result = bsim(['index', directory]);
  assert.equal(result.status, 0, result.stderr);
  const index = fs.readFileSync(path.join(directory, 'INDEX.md'), 'utf8');
  assert.match(index, /Cases \(derived\)/);
  assert.match(index, /\| a \|/);
  assert.match(index, /\| b \|/);
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(path.join(directory, 'INDEX.md')).mode & 0o777, 0o600);
  }
  assert.equal(fs.readFileSync(path.join(a, 'state.json'), 'utf8'), before);
});

test('the workspace index is manual and byte-identical when nothing changed', () => {
  const directory = root();
  initBundle(directory, 'a');
  assert.equal(bsim(['index', directory]).status, 0);
  const first = fs.readFileSync(path.join(directory, 'INDEX.md'), 'utf8');
  assert.match(first, /Cases \(derived\)/);
  assert.equal(bsim(['index', directory]).status, 0);
  assert.equal(fs.readFileSync(path.join(directory, 'INDEX.md'), 'utf8'), first);
});

test('the workspace view says case and keeps run_id in JSON', () => {
  const directory = root();
  initBundle(directory, 'case-a');
  initBundle(directory, 'case-b');

  const text = bsim(['list', directory]);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^case\s+run_type/m);
  assert.match(text.stdout, /case-a/);
  assert.doesNotMatch(text.stdout, /latest/i);

  const json = JSON.parse(bsim(['list', directory, '--json']).stdout);
  assert.deepEqual(json.map((row) => row.run_id), ['case-a', 'case-b']);
  assert.equal(json.some((row) => 'latest' in row), false);

  const indexed = bsim(['index', directory]);
  assert.equal(indexed.status, 0, indexed.stderr);
  const index = fs.readFileSync(path.join(directory, 'INDEX.md'), 'utf8');
  assert.match(index, /^# Cases \(derived\)/m);
  assert.match(index, /\| case \|/);
  assert.match(index, /\| case-a \|/);
  assert.equal(fs.existsSync(path.join(directory, 'state.json')), false);
});

test('the question appears in list and index after H0', () => {
  const directory = root();
  const a = initBundle(directory, 'case-a');
  const runFile = path.join(a, 'RUN.md');
  fs.writeFileSync(runFile, fs.readFileSync(runFile, 'utf8').replace('TBD in H0.', 'Should we enter DACH?'), 'utf8');
  assert.equal(bsim(['decide', a, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0);
  const listed = bsim(['list', directory]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /Should we enter DACH\?/);
  assert.doesNotMatch(listed.stdout, /\(H0 pending\)/);
  bsim(['index', directory]);
  const index = fs.readFileSync(path.join(directory, 'INDEX.md'), 'utf8');
  assert.match(index, /Should we enter DACH\?/);
});

test('init preserves the submitted question but lists it as pending before H0 confirmation', () => {
  const directory = root();
  const runDir = path.join(directory, 'case-question');
  const question = 'Should we enter DACH?';
  const created = bsim(['init', runDir, '--bp', BP, '--type', 'quick_review', '--question', question]);
  assert.equal(created.status, 0, created.stderr);
  assert.ok(fs.readFileSync(path.join(runDir, 'RUN.md'), 'utf8').includes(question));

  const pending = JSON.parse(bsim(['list', directory, '--json']).stdout);
  assert.equal(pending[0].question, '(H0 pending)');

  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0);
  const confirmed = JSON.parse(bsim(['list', directory, '--json']).stdout);
  assert.equal(confirmed[0].question, question);

  const empty = bsim(['init', path.join(directory, 'invalid-empty'), '--bp', BP, '--type', 'quick_review', '--question', '']);
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /missing --question <value>/);
  assert.equal(fs.existsSync(path.join(directory, 'invalid-empty')), false);

  const multiline = bsim(['init', path.join(directory, 'invalid-lines'), '--bp', BP, '--type', 'quick_review', '--question', 'two lines\nare not one question']);
  assert.equal(multiline.status, 2);
  assert.match(multiline.stderr, /question must be a non-empty single line/);
  assert.equal(fs.existsSync(path.join(directory, 'invalid-lines')), false);
});

test('a copied case lists without a sibling and keeps its state', () => {
  const source = root();
  const a = initBundle(source, 'case-a');
  const target = root();
  fs.cpSync(a, path.join(target, 'case-a'), { recursive: true });
  const rows = JSON.parse(bsim(['list', target, '--json']).stdout);
  assert.deepEqual(rows.map((row) => row.run_id), ['case-a']);
  const status = bsim(['status', path.join(target, 'case-a')]);
  assert.equal(status.status, 0, status.stderr);
  assert.equal(JSON.parse(status.stdout).run_id, 'case-a');
});

test('a renamed directory warns but keeps the state run_id', () => {
  const directory = root();
  const a = initBundle(directory, 'a');
  const renamed = path.join(directory, 'renamed');
  fs.renameSync(a, renamed);

  const status = bsim(['status', renamed]);
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stderr, /renamed/);
  assert.match(status.stderr, /state\.run_id a/);

  const rows = JSON.parse(bsim(['list', directory, '--json']).stdout);
  assert.equal(rows[0].run_id, 'a');
  assert.equal(rows[0].renamed, true);
});

test('a legacy run is marked and the record gate reports LEGACY, not PASS', () => {
  const directory = root();
  const a = initBundle(directory, 'a');
  makeLegacy(a);

  const rows = JSON.parse(bsim(['list', directory, '--json']).stdout);
  assert.equal(rows[0].run_schema_version, null);

  const record = bsim(['check', a, '--gate', 'record']);
  assert.equal(record.status, 0);
  assert.match(record.stdout, /^LEGACY record/);
  assert.doesNotMatch(record.stdout, /^PASS/m);

  const structure = bsim(['check', a, '--gate', 'structure']);
  assert.equal(structure.status, 0, structure.stdout);
});

test('digest prints the current Basis digest without writing state', () => {
  const directory = root();
  const a = initBundle(directory, 'a');
  writeBasis(a);
  const before = fs.readFileSync(path.join(a, 'state.json'), 'utf8');
  const result = bsim(['digest', a]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^[a-f0-9]{64}\n$/);
  assert.equal(fs.readFileSync(path.join(a, 'state.json'), 'utf8'), before);
});

test('index refuses to overwrite a non-derived INDEX.md', () => {
  const directory = root();
  const file = path.join(directory, 'INDEX.md');
  fs.writeFileSync(file, 'user data\n');
  const result = bsim(['index', directory]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /refusing to overwrite/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'user data\n');
});

test('resolveCasesRoot follows argument, env, and cwd precedence', () => {
  const rootDir = root();
  const previousCases = process.env.BSIM_CASES;
  const previousHome = process.env.DSH_HOME;
  try {
    delete process.env.BSIM_CASES;
    delete process.env.DSH_HOME;
    const cwd = resolveCasesRoot(['list']);
    assert.equal(cwd.source, 'cwd');
    assert.match(cwd.warning, /no setup record/);

    process.env.BSIM_CASES = rootDir;
    const env = resolveCasesRoot(['list']);
    assert.equal(env.root, path.resolve(rootDir));
    assert.equal(env.source, 'env');

    const argument = resolveCasesRoot(['list', rootDir]);
    assert.equal(argument.source, 'argument');
  } finally {
    if (previousCases === undefined) delete process.env.BSIM_CASES;
    else process.env.BSIM_CASES = previousCases;
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
  }
});

test('listRuns skips hidden and stateless dirs and reports an invalid state', () => {
  const directory = root();
  const good = path.join(directory, 'case-good');
  fs.mkdirSync(good);
  fs.writeFileSync(path.join(good, 'state.json'), JSON.stringify({ run_id: 'good' }));
  fs.mkdirSync(path.join(directory, 'case-empty'));
  fs.mkdirSync(path.join(directory, '.hidden'));
  const bad = path.join(directory, 'case-bad');
  fs.mkdirSync(bad);
  fs.writeFileSync(path.join(bad, 'state.json'), '{bad');
  const rows = listRuns(directory);
  assert.deepEqual(rows.map((row) => row.dir), ['case-bad', 'case-good']);
  assert.match(rows.find((row) => row.dir === 'case-bad').error, /JSON|state/);
});
