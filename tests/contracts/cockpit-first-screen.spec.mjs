import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectionState } from '../../packages/bizsim-pack/src/client/helpers.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const BUNDLE = path.join(ROOT, 'packages/bizsim-pack/src/client/client.js');

/** D88: the new-simulation first screen states the task before any field. */
test('onboarding reuses the DSH picker and cancels without writing', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /uiWorkspace\.pickDirectory\(\)/, 'the picker must be the DSH one');
  assert.match(source, /if \(!picked\) return null;/, 'a cancel must return before any create');
  const pickIndex = source.indexOf('uiWorkspace.pickDirectory()');
  const createIndex = source.indexOf('workspaces.create({ path: picked })');
  assert.ok(pickIndex >= 0 && createIndex > pickIndex, 'the workspace is created only after a path is picked');
});

test('opening a run points its session at the run before opening it', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const enter = source.indexOf("fetch('/bizsim/session/enter'");
  const open = source.indexOf('uiWorkspace.openSession(sessionId)', enter);
  assert.ok(enter > 0, 'the client must call the enter route');
  assert.ok(open > enter, 'the session opens only after the binding request');
  assert.match(source, /openSelected\(item\.workspace\.workspaceId, item\.row\.path, \{/);
  assert.match(source, /workspacePath: item\.workspace\.path/);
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

