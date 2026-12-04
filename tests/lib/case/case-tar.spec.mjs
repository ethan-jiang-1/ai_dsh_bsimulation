import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readTar, safeArchivePath, writeTar } from '../../../packages/bizsim-pack/src/lib/case-tar.mjs';
import { tempDir } from '../../helpers/paths.mjs';

function tmp() {
  return tempDir('bsim-tar-');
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

test('a tar path with no usable prefix split is refused', () => {
  const dir = tmp();
  const tooLong = `${'a'.repeat(4100)}/file.txt`;
  assert.throws(
    () => writeTar(path.join(dir, 'too-long.tar'), [{ path: tooLong, data: Buffer.from('x') }]),
    /tar path is too long/,
  );
  assert.equal(safeArchivePath(''), false);
  assert.equal(safeArchivePath('a\0b'), false);
  assert.equal(safeArchivePath('a/./b'), false);
});

// BUG-451 regression
test('buildTar and readTar round-trip long single-segment CJK filenames via PAX extended headers', () => {
  const dir = tmp();
  const file = path.join(dir, 'cjk-pax.tar');
  const cjkRel = 'work/关于人工智能基础设施与商业化路径深度调研报告第一部分核心测算说明文件版本一.md';
  assert.ok(Buffer.byteLength(cjkRel, 'utf8') > 100);
  const longDirRel = `${'目录'.repeat(30)}/${'超长文件名'.repeat(12)}.md`;
  writeTar(file, [
    { path: cjkRel, data: Buffer.from('# 中文计划书\n', 'utf8') },
    { path: longDirRel, data: Buffer.from('nested\n', 'utf8') },
    { path: 'state.json', data: Buffer.from('{"ok":true}\n', 'utf8') },
  ]);
  const files = readTar(file);
  assert.equal(files.get(cjkRel)?.toString('utf8'), '# 中文计划书\n');
  assert.equal(files.get(longDirRel)?.toString('utf8'), 'nested\n');
  assert.equal(files.get('state.json')?.toString('utf8'), '{"ok":true}\n');
});
