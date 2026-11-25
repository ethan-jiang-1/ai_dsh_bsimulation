import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIENT_ENTRY, bootPayloadProblems } from '../../../checks/release/boot-page.mjs';

const page = (body, status = 200) => ({ status, body });

test('a boot payload that carries the client module has no problems', () => {
  assert.deepEqual(
    bootPayloadProblems(page(`{"entries":[{"id":"${CLIENT_ENTRY}","url":"plugins/??x"}]}`)),
    [],
  );
});

test('a boot payload without the client module is named, not silently green', () => {
  const problems = bootPayloadProblems(page('<html><body>other plugins</body></html>'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /does not ship dsh-bizsim-pack\/client\.js/);
  assert.match(problems[0], /never mounts BizSim/);
});

test('a non-200 first screen fails before the body is read', () => {
  assert.deepEqual(bootPayloadProblems(page('', 401)), ['the Web surface answered 401, not 200']);
  assert.deepEqual(bootPayloadProblems({ body: '' }), ['the Web surface answered undefined, not 200']);
});
