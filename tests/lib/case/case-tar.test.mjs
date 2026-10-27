import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readTar, safeArchivePath, writeTar } from '../../../packages/bizsim-pack/src/lib/case-tar.mjs';

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tar-'));
}

test('a USTAR archive round-trips files and a long path', () => {
  const dir = tmp();
  const file = path.join(dir, 'case.tar');
  const long = `${'a'.repeat(120)}/file.txt`;
  writeTar(file, [
    { path: 'manifest.json', data: Buffer.from('{"schema":1}\n') },
    { path: 'state.json', data: Buffer.from('state\n') },
    { path: long, data: Buffer.from('long\n') },
  ]);
  const files = readTar(file);
  assert.equal(files.get('manifest.json').toString(), '{"schema":1}\n');
  assert.equal(files.get('state.json').toString(), 'state\n');
  assert.equal(files.get(long).toString(), 'long\n');
});

test('unsafe paths are refused by the writer and helper', () => {
  const dir = tmp();
  assert.equal(safeArchivePath('../escape'), false);
  assert.equal(safeArchivePath('/abs'), false);
  assert.equal(safeArchivePath('a\\b'), false);
  assert.throws(() => writeTar(path.join(dir, 'bad.tar'), [{ path: '../escape', data: Buffer.from('x') }]), /unsafe archive path/);
});

test('a bad checksum is rejected', () => {
  const dir = tmp();
  const file = path.join(dir, 'case.tar');
  writeTar(file, [{ path: 'state.json', data: Buffer.from('state\n') }]);
  const raw = fs.readFileSync(file);
  raw[0] ^= 0xff;
  fs.writeFileSync(file, raw);
  assert.throws(() => readTar(file), /checksum/);
});
