import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from '../helpers/paths.mjs';
import { bsim as runBsim } from '../helpers/run.mjs';

function tmp() {
  return tempDir('bsim-target-');
}

/** A minimal schema-2 setup file the clean/uninstall commands accept. */
function writeSetup(home) {
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  const digest = crypto.createHash('sha256').update(home).digest('hex');
  const record = {
    schema: 2,
    profiles: {
      bizsim: {
        home,
        profile: 'bizsim',
        installSpec: 'dsh-bizsim-pack@0.5.6',
        port: 3132,
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest },
      },
    },
  };
  const file = path.join(home, 'bizsim', 'setup.json');
  fs.writeFileSync(file, `${JSON.stringify(record)}\n`);
  return file;
}

test('an extra positional argument is refused instead of retargeting the command', () => {
  const ambient = tmp();
  const named = tmp();
  const ambientFile = writeSetup(ambient);
  const namedFile = writeSetup(named);

  const result = runBsim(['clean', named, '--yes', '--json'], { DSH_HOME: ambient });
  assert.notEqual(result.status, 0, 'a positional the command does not take is an error');
  assert.match(result.stderr, /unexpected argument|--home/i);
  assert.ok(fs.existsSync(ambientFile), 'the ambient home must not be touched');
  assert.ok(fs.existsSync(namedFile), 'a refused invocation removes nothing');
});

test('clean refuses to act without an explicit --home', () => {
  const ambient = tmp();
  const ambientFile = writeSetup(ambient);
  const result = runBsim(['clean', '--yes', '--json'], { DSH_HOME: ambient });
  assert.notEqual(result.status, 0, 'clean must name its target');
  assert.match(result.stderr, /--home/);
  assert.ok(fs.existsSync(ambientFile), 'the ambient home must not be cleaned implicitly');
});
