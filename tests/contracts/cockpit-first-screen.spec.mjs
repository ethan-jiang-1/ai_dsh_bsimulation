import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectionState } from '../../packages/bizsim-pack/src/client/helpers.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const BUNDLE = path.join(ROOT, 'packages/bizsim-pack/src/client/client.js');

/** D88: the new-simulation first screen states the task before any field. */
test('the first screen keeps the D88 task statement in both locales', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  for (const key of ['new.guide', 'new.guideDesc', 'new.nonGoals', 'new.needQuestion', 'new.needBp']) {
    const occurrences = source.split(`'${key}'`).length - 1;
    assert.ok(occurrences >= 2, `${key} must be defined for zh and en (found ${occurrences})`);
  }
});

test('a blocked submit names the missing input instead of only disabling', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /new\.missing/);
});

test('the entry offers a workspace step without dropping the statement', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  // The onboarding control must exist as a distinct affordance, not replace the form.
  assert.match(source, /workspaces\.create/);
  assert.match(source, /new\.guide/);
});

test('onboarding reuses the DSH picker and cancels without writing', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /uiWorkspace\.pickDirectory\(\)/, 'the picker must be the DSH one');
  assert.match(source, /if \(!picked\) return null;/, 'a cancel must return before any create');
  const pickIndex = source.indexOf('uiWorkspace.pickDirectory()');
  const createIndex = source.indexOf('workspaces.create({ path: picked })');
  assert.ok(pickIndex >= 0 && createIndex > pickIndex, 'the workspace is created only after a path is picked');
});

test('the new-run form carries the project workspace and never the run path', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /workspace: effectiveWorkspace/);
  assert.doesNotMatch(source, /workspaces\.create\(\{ path: created\.casePath \}\)/);
});

test('opening a run points its session at the run before opening it', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const enter = source.indexOf("fetch('/bizsim/session/enter'");
  const open = source.indexOf('uiWorkspace.openSession(sessionId)', enter);
  assert.ok(enter > 0, 'the client must call the enter route');
  assert.ok(open > enter, 'the session opens only after the binding request');
  assert.match(source, /openSelected\(item\.workspace\.workspaceId, item\.row\.path, item\.row\.session === 'linked'\)/);
});

test('a refused bind resets and remains retryable', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const enter = source.indexOf("fetch('/bizsim/session/enter'");
  assert.ok(enter > 0, 'the client must call the enter route');
  const tail = source.slice(enter, enter + 900);
  assert.match(tail, /response\.ok/, 'a non-2xx bind must be recognized');
  assert.match(tail, /bindRef\.current = null/, 'a refused bind must clear the token');
  assert.match(source, /\[props\.sessionId, cwd, view\.failure\]/, 'the poll must be able to retry the bind');
});

test('a no-run response clears the previous projection data', () => {
  const previous = { run: { id: 'case-a' }, readiness: { state: 'ready' }, legacy: false };
  assert.equal(projectionState({ data: previous, failure: null }).kind, 'ready');
  assert.equal(
    projectionState({ data: previous, failure: { code: 'no-run' } }).kind,
    'no-case',
    'a session that lost its case must not keep rendering the last one',
  );
  assert.equal(
    projectionState({ data: previous, failure: { code: 'run-set-as-workspace', workspace: '/ws' } }).kind,
    'run-set',
    'the run-set refusal keeps its parent',
  );
});

