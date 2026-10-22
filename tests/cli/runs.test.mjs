import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BP, bsim } from '../helpers/run.mjs';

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
  assert.equal(rows[0].run_schema_version, 4);
});

test('index is derived and never writes state', () => {
  const directory = root();
  const a = initBundle(directory, 'a');
  initBundle(directory, 'b');
  const before = fs.readFileSync(path.join(a, 'state.json'), 'utf8');
  const result = bsim(['index', directory]);
  assert.equal(result.status, 0, result.stderr);
  const index = fs.readFileSync(path.join(directory, 'INDEX.md'), 'utf8');
  assert.match(index, /Runs index \(derived\)/);
  assert.match(index, /\| a \|/);
  assert.match(index, /\| b \|/);
  assert.equal(fs.readFileSync(path.join(a, 'state.json'), 'utf8'), before);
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
  const before = fs.readFileSync(path.join(a, 'state.json'), 'utf8');
  const result = bsim(['digest', a]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^[a-f0-9]{64}\n$/);
  assert.equal(fs.readFileSync(path.join(a, 'state.json'), 'utf8'), before);
});
