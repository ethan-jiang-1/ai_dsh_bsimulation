import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildTar, readTar, safeArchivePath, writeTar } from '../../../packages/bizsim-pack/src/lib/case-tar.ts'
import { buildRawTar } from '../../helpers/raw-tar.ts'
import { tempDir } from '../../helpers/paths.ts'

function tmp() {
  return tempDir('bsim-tar-')
}

test('a USTAR archive round-trips files and a long path', () => {
  const dir = tmp()
  const file = path.join(dir, 'case.tar')
  const long = `${'a'.repeat(120)}/file.txt`
  writeTar(file, [
    { path: 'manifest.json', data: Buffer.from('{"schema":1}\n') },
    { path: 'state.json', data: Buffer.from('state\n') },
    { path: long, data: Buffer.from('long\n') },
  ])
  const files = readTar(file)
  assert.equal(files.get('manifest.json')!.toString(), '{"schema":1}\n')
  assert.equal(files.get('state.json')!.toString(), 'state\n')
  assert.equal(files.get(long)!.toString(), 'long\n')
})

test('unsafe paths are refused by the writer and helper', () => {
  const dir = tmp()
  assert.equal(safeArchivePath('../escape'), false)
  assert.equal(safeArchivePath('/abs'), false)
  assert.equal(safeArchivePath('a\\b'), false)
  assert.throws(() => writeTar(path.join(dir, 'bad.tar'), [{ path: '../escape', data: Buffer.from('x') }]), /unsafe archive path/)
})

test('a bad checksum is rejected', () => {
  const dir = tmp()
  const file = path.join(dir, 'case.tar')
  writeTar(file, [{ path: 'state.json', data: Buffer.from('state\n') }])
  const raw = fs.readFileSync(file)
  raw[0] = (raw[0] ?? 0) ^ 0xff
  fs.writeFileSync(file, raw)
  assert.throws(() => readTar(file), /checksum/)
})

test('a tar path with no usable prefix split is refused', () => {
  const dir = tmp()
  const tooLong = `${'a'.repeat(4100)}/file.txt`
  assert.throws(
    () => writeTar(path.join(dir, 'too-long.tar'), [{ path: tooLong, data: Buffer.from('x') }]),
    /tar path is too long/,
  )
  assert.equal(safeArchivePath(''), false)
  assert.equal(safeArchivePath('a\0b'), false)
  assert.equal(safeArchivePath('a/./b'), false)
})

// BUG-451 regression
test('buildTar and readTar round-trip long single-segment CJK filenames via PAX extended headers', () => {
  const dir = tmp()
  const file = path.join(dir, 'cjk-pax.tar')
  const cjkRel = 'work/关于人工智能基础设施与商业化路径深度调研报告第一部分核心测算说明文件版本一.md'
  assert.ok(Buffer.byteLength(cjkRel, 'utf8') > 100)
  const longDirRel = `${'目录'.repeat(30)}/${'超长文件名'.repeat(12)}.md`
  writeTar(file, [
    { path: cjkRel, data: Buffer.from('# 中文计划书\n', 'utf8') },
    { path: longDirRel, data: Buffer.from('nested\n', 'utf8') },
    { path: 'state.json', data: Buffer.from('{"ok":true}\n', 'utf8') },
  ])
  const files = readTar(file)
  assert.equal(files.get(cjkRel)?.toString('utf8'), '# 中文计划书\n')
  assert.equal(files.get(longDirRel)?.toString('utf8'), 'nested\n')
  assert.equal(files.get('state.json')?.toString('utf8'), '{"ok":true}\n')
})

function rawHeader(name: string, size: number, typeByte: number) {
  const b = Buffer.alloc(512, 0)
  b.write(name, 0, 100, 'utf8')
  b.write('0000644\0', 100, 8, 'ascii')
  b.write('0000000\0', 108, 8, 'ascii')
  b.write('0000000\0', 116, 8, 'ascii')
  b.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  b.write('00000000000\0', 136, 12, 'ascii')
  b.fill(0x20, 148, 156)
  b[156] = typeByte
  b.write('ustar\0', 257, 6, 'ascii')
  b.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of b) sum += byte
  b.write(sum.toString(8).padStart(6, '0'), 148, 6, 'ascii')
  b[154] = 0
  b[155] = 0x20
  return b
}

function tarBlockPad(buf: Buffer) {
  const rem = buf.length % 512
  return rem === 0 ? Buffer.alloc(0) : Buffer.alloc(512 - rem, 0)
}

test('readTar decodes GNU LongLink and rejects unsafe, malformed, nested, dangling, and oversized extended headers', () => {
  const dir = tmp()
  const gnuName = `work/${'中文长路径测试'.repeat(20)}.md\0`
  const gnuPayload = Buffer.from(gnuName, 'utf8')
  const fileData = Buffer.from('ok\n', 'utf8')
  const gnuTar = path.join(dir, 'gnu.tar')
  fs.writeFileSync(gnuTar, Buffer.concat([
    rawHeader('././@LongLink', gnuPayload.length, 0x4c), gnuPayload, tarBlockPad(gnuPayload),
    rawHeader('fallback.md', fileData.length, 0x30), fileData, tarBlockPad(fileData),
    Buffer.alloc(1024, 0),
  ]))
  assert.equal(readTar(gnuTar).get(gnuName.slice(0, -1))?.toString('utf8'), 'ok\n')

  const writePax = (name: string, paxBuf: Buffer, trailingFile = true) => {
    const out = path.join(dir, name)
    const parts = [rawHeader('PaxHeader', paxBuf.length, 0x78), paxBuf, tarBlockPad(paxBuf)]
    if (trailingFile) parts.push(rawHeader('f.txt', fileData.length, 0x30), fileData, tarBlockPad(fileData))
    parts.push(Buffer.alloc(1024, 0))
    fs.writeFileSync(out, Buffer.concat(parts))
    return out
  }

  assert.throws(() => readTar(writePax('bad-malformed.tar', Buffer.from('12abc path=a\n'))), /malformed PAX/)
  assert.throws(() => readTar(writePax('bad-unclosed.tar', Buffer.from('11 path=abc'))), /malformed PAX/)
  assert.throws(() => readTar(writePax('bad-escape.tar', Buffer.from('15 path=../x\n\n'.slice(0, 15).replace(/^15/, String('15 path=../x\n'.length - 1).length === 2 ? '13' : '15')).subarray(0, 13))), /malformed|unsafe/)

  const escLine = '13 path=../x\n'
  assert.throws(() => readTar(writePax('bad-esc.tar', Buffer.from(escLine))), /unsafe archive path/)

  const longRel = 'a'.repeat(4200)
  const longLine = `${Buffer.byteLength(` path=${longRel}\n`) + 4} path=${longRel}\n`
  assert.throws(() => readTar(writePax('bad-long.tar', Buffer.from(longLine))), /tar path is too long/)

  const nestedTar = path.join(dir, 'nested.tar')
  const okPax = Buffer.from('12 path=ok1\n')
  fs.writeFileSync(nestedTar, Buffer.concat([
    rawHeader('PaxHeader', okPax.length, 0x78), okPax, tarBlockPad(okPax),
    rawHeader('PaxHeader', okPax.length, 0x78), okPax, tarBlockPad(okPax),
    Buffer.alloc(1024, 0),
  ]))
  assert.throws(() => readTar(nestedTar), /nested tar extended header/)
  assert.throws(() => readTar(writePax('dangling.tar', okPax, false)), /dangling tar extended header/)

  const hugeTar = path.join(dir, 'huge.tar')
  const hugeLen = 65 * 1024
  fs.writeFileSync(hugeTar, Buffer.concat([rawHeader('PaxHeader', hugeLen, 0x78), Buffer.alloc(hugeLen, 0x20), Buffer.alloc(1024, 0)]))
  assert.throws(() => readTar(hugeTar), /tar extended header is too large/)
})

// BUG-778 regression
test('a missing or non-file archive names the archive, not a kernel errno', () => {
  // `bsim import /tmp/no-such.tar` surfaced `ENOENT ... open '/tmp/no-such.tar'`
  // and a directory surfaced `EISDIR` (BUG-778).
  assert.throws(
    () => readTar('/tmp/bsim-no-such-archive-778.tar'),
    (error: Error) => {
      assert.match(error.message, /archive not found: \/tmp\/bsim-no-such-archive-778\.tar/)
      assert.doesNotMatch(error.message, /ENOENT|EISDIR/)
      return true
    },
  )
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tar-dir-'))
  assert.throws(
    () => readTar(dir),
    (error: Error) => {
      assert.match(error.message, /is not a regular file/)
      assert.doesNotMatch(error.message, /EISDIR/)
      return true
    },
  )
})

// BUG-1003 regression
test('tar round-trip preserves trailing spaces and buildTar rejects duplicate entries', () => {
  const dir = tmp()
  const file = path.join(dir, 'trailing-space.tar')
  writeTar(file, [
    { path: 'notes/file ', data: Buffer.from('one\n') },
    { path: 'notes/file', data: Buffer.from('two\n') },
  ])
  const parsed = readTar(file)
  assert.equal(parsed.get('notes/file ')?.toString('utf8'), 'one\n')
  assert.equal(parsed.get('notes/file')?.toString('utf8'), 'two\n')
  assert.throws(
    () => buildTar([{ path: 'notes/a.md', data: '1' }, { path: 'notes/a.md', data: '2' }]),
    /duplicate tar entry/i,
  )
  assert.throws(
    () => buildTar([{ path: 'notes/A.md', data: '1' }, { path: 'notes/a.md', data: '2' }]),
    /duplicate tar entry/i,
  )
})

test('names the host keeps apart are not treated as a tar collision', () => {
  const dir = tmp()
  const archive = path.join(dir, 'dotless.tar')
  fs.writeFileSync(archive, buildTar([{ path: 'i.md', data: 'PLAIN\n' }, { path: 'ı.md', data: 'DOTLESS\n' }]))
  const entries = readTar(archive)
  assert.equal(entries.get('i.md')?.toString('utf8'), 'PLAIN\n')
  assert.equal(entries.get('ı.md')?.toString('utf8'), 'DOTLESS\n')
  assert.equal(entries.size, 2)
  const ascii = path.join(dir, 'ascii-case.tar')
  fs.writeFileSync(ascii, buildRawTar([{ path: 'Notes.md', data: 'A' }, { path: 'notes.md', data: 'B' }]))
  assert.throws(() => readTar(ascii), /duplicate/i)
})
