import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkReadmeLimitations, NO_LIMITATIONS } from '../../../checks/gates/readme-limitations.mjs';

/**
 * The pack is a plugin: what its tests cannot prove has to be written down.
 * DSH enforces the same rule with `verify-package-readme-limitations` (every
 * package README carries `## Known Limitations and Deferred Work`). The gate is
 * structural — the wording inside is a review question, not a predicate.
 */

function fixture(readme) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-readme-lim-'));
  const dir = path.join(root, 'packages/bizsim-pack');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack' }));
  if (readme !== null) fs.writeFileSync(path.join(dir, 'README.md'), readme);
  return root;
}

const GOOD = [
  '# dsh-bizsim-pack',
  '',
  '## Install',
  '',
  'Text.',
  '',
  '## Known Limitations and Deferred Work',
  '',
  '- A scripted `bash` proves the hook, not the real CLI.',
  '- Replay proves the assembly, not the current model choice.',
  '',
].join('\n');

test('a package README with the canonical section and one bullet passes', () => {
  const root = fixture(GOOD);
  assert.deepEqual(checkReadmeLimitations(root).errors, []);
});

test('a missing section is red', () => {
  const root = fixture(GOOD.replace('## Known Limitations and Deferred Work', '## Notes'));
  const errors = checkReadmeLimitations(root).errors.join('\n');
  assert.match(errors, /missing the canonical "## Known Limitations and Deferred Work" section/);
});

test('a drifted heading is rejected instead of accepted as a variant', () => {
  for (const drifted of ['## Limitations', '## Known Limitations', '### Known Limitations and Deferred Work']) {
    const root = fixture(GOOD.replace('## Known Limitations and Deferred Work', drifted));
    const errors = checkReadmeLimitations(root).errors.join('\n');
    assert.match(errors, /missing the canonical/, `${drifted} must not satisfy the gate`);
  }
});

test('an empty section is red: the heading alone is not a disclosure', () => {
  const root = fixture(GOOD.replace('- A scripted `bash` proves the hook, not the real CLI.\n- Replay proves the assembly, not the current model choice.\n', ''));
  const errors = checkReadmeLimitations(root).errors.join('\n');
  assert.match(errors, /has no bullet/);
});

test('a missing README is red', () => {
  const root = fixture(null);
  assert.match(checkReadmeLimitations(root).errors.join('\n'), /no sibling README/);
});

test('a section shown as an example inside a fence is not a disclosure', () => {
  const fenced = [
    '# dsh-bizsim-pack', '', '## Install', '', 'Use this shape:', '',
    '```md', '## Known Limitations and Deferred Work', '', '- example only', '```', '',
  ].join('\n');
  const root = fixture(fenced);
  assert.match(checkReadmeLimitations(root).errors.join('\n'), /missing the canonical/);
});

test('a section hidden in an HTML comment is not a disclosure', () => {
  const commented = [
    '# dsh-bizsim-pack', '', '## Install', '', 'Text.', '',
    '<!--', '## Known Limitations and Deferred Work', '', '- hidden', '-->', '',
  ].join('\n');
  const root = fixture(commented);
  assert.match(checkReadmeLimitations(root).errors.join('\n'), /missing the canonical/);
});

test('a real heading whose only bullet is commented out is empty', () => {
  const hollow = [
    '# dsh-bizsim-pack', '', '## Known Limitations and Deferred Work', '',
    '<!--', '- hidden bullet', '-->', '',
  ].join('\n');
  const root = fixture(hollow);
  assert.match(checkReadmeLimitations(root).errors.join('\n'), /has no bullet/);
});

test('a longer fence hides its content, and a real section after it still counts', () => {
  // CommonMark: the closer is the same character and at least as long as the
  // opener. A shorter run is content, so this block hides the heading.
  const hidden = [
    '# dsh-bizsim-pack', '',
    '````markdown', '```', '## Known Limitations and Deferred Work', '',
    '- inside a code block', '```', '````', '',
  ].join('\n');
  assert.match(checkReadmeLimitations(fixture(hidden)).errors.join('\n'), /missing the canonical/);

  const real = [
    '# dsh-bizsim-pack', '',
    '````md', '``` example', '````', '',
    '## Known Limitations and Deferred Work', '', '- real bullet', '',
  ].join('\n');
  assert.deepEqual(checkReadmeLimitations(fixture(real)).errors, [], 'a four-backtick example must close');
});

test('an allowlisted package may omit the section, and its entry needs a reason', () => {
  for (const [entry, reason] of Object.entries(NO_LIMITATIONS)) {
    assert.ok(reason.trim().length > 0, `allowlist entry ${entry} has no justification`);
  }
  const root = fixture(GOOD.replace(/## Known Limitations and Deferred Work[\s\S]*$/, ''));
  const allow = checkReadmeLimitations(root, { allow: { 'packages/bizsim-pack': 'no deferred work' } });
  assert.deepEqual(allow.errors, [], 'an allowlisted package is exempt from the section');

  const hollow = checkReadmeLimitations(root, { allow: {} });
  assert.match(hollow.errors.join('\n'), /missing the canonical/, 'without the allowlist the section is required');

  const stale = checkReadmeLimitations(root, { allow: { 'packages/renamed': 'x' } });
  assert.match(stale.errors.join('\n'), /does not name a scanned package/, 'a stale allowlist entry is red');

  const blank = checkReadmeLimitations(root, { allow: { 'packages/bizsim-pack': '' } });
  assert.match(blank.errors.join('\n'), /has no justification/, 'a blank reason must not exempt silently');
});
