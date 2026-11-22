import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { briefStatus } from '../../../packages/bizsim-pack/src/lib/brief-readiness.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { fileURLToPath } from 'node:url';
import { BP } from '../../helpers/paths.mjs';

const VALID_BRIEF = fileURLToPath(new URL('../../fixtures/brief/valid.json', import.meta.url));

function runDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-brief-'));
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review' });
  return dir;
}

test('a truncated brief is unreadable, not missing', () => {
  const dir = runDir();
  fs.writeFileSync(path.join(dir, 'assessment/DECISION.json'), '{"call":', 'utf8');
  const status = briefStatus(dir);
  assert.equal(status.readiness.state, 'not_ready');
  assert.equal(status.readiness.completeness, 'unreadable:brief');
  assert.match(status.readiness.missing[0].why, /Unexpected end|JSON/);
  assert.equal(status.readiness.missing[0].next_action, 'repair the file');
  assert.ok(status.errors.some((error) => /Unexpected end|JSON/.test(error)));
});

test('an absent brief is still missing, not unreadable', () => {
  const dir = runDir();
  fs.rmSync(path.join(dir, 'assessment/DECISION.json'), { force: true });
  const status = briefStatus(dir);
  assert.equal(status.readiness.state, 'not_ready');
  assert.equal(status.readiness.completeness, 'missing:brief');
  assert.equal(status.readiness.missing[0].why, 'assessment/DECISION.json is not written');
});

test('a null brief is unreadable, not missing', () => {
  const dir = runDir();
  fs.writeFileSync(path.join(dir, 'assessment/DECISION.json'), 'null', 'utf8');
  const status = briefStatus(dir);
  assert.equal(status.readiness.state, 'not_ready');
  assert.equal(status.readiness.completeness, 'unreadable:brief');
  assert.match(status.readiness.missing[0].why, /JSON object/i);
  assert.equal(status.readiness.missing[0].next_action, 'repair the file');
  assert.ok(status.errors.some((error) => /object/i.test(error)));
});

test('a non-object brief is unreadable for null, an array, and a scalar', () => {
  for (const body of ['null', '[]', '"x"']) {
    const dir = runDir();
    fs.writeFileSync(path.join(dir, 'assessment/DECISION.json'), body, 'utf8');
    const status = briefStatus(dir);
    assert.equal(status.readiness.completeness, 'unreadable:brief', `${body} must read as unreadable`);
    assert.notEqual(status.readiness.completeness, 'missing:brief', `${body} must not read as absent`);
  }
});

test('an empty recommendation is ready, not missing', () => {
  const dir = runDir();
  const file = path.join(dir, 'assessment/DECISION.json');
  const brief = JSON.parse(fs.readFileSync(VALID_BRIEF, 'utf8'));

  brief.ask.recommended = '';
  fs.writeFileSync(file, JSON.stringify(brief, null, 2), 'utf8');
  const empty = briefStatus(dir);
  assert.ok(
    !empty.readiness.missing.some((item) => item.field === 'ask.recommended'),
    'an empty recommendation is a state, not a missing field',
  );
  assert.notEqual(empty.readiness.state, 'not_ready');
  assert.equal(empty.readiness.completeness, 'complete');

  delete brief.ask.recommended;
  fs.writeFileSync(file, JSON.stringify(brief, null, 2), 'utf8');
  const omitted = briefStatus(dir);
  assert.ok(!omitted.readiness.missing.some((item) => item.field === 'ask.recommended'));
  assert.notEqual(omitted.readiness.state, 'not_ready');

  brief.ask.recommended = 'not-an-option';
  fs.writeFileSync(file, JSON.stringify(brief, null, 2), 'utf8');
  const bad = briefStatus(dir);
  assert.equal(bad.readiness.state, 'not_ready', 'a non-empty value that names no option is still refused');
  assert.match(bad.readiness.completeness, /ask\.recommended/);
});
