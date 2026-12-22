import fs from 'node:fs'
import path from 'node:path'
import { errorCodeOf } from './value.ts'

const BLOCK = 512
const MAX_ARCHIVE_BYTES = 1024 * 1024 * 1024
const MAX_FILE_BYTES = 256 * 1024 * 1024
const MAX_PATH_BYTES = 4096
const MAX_EXTENDED_HEADER_BYTES = 64 * 1024

export interface TarEntryInput {
  readonly path: string
  readonly data: Buffer | Uint8Array | string
}

function writeOctal(buffer: Buffer, offset: number, length: number, value: number): void {
  const text = Math.max(0, Math.floor(value)).toString(8)
  if (text.length > length - 1) throw new Error(`tar field overflow: ${value}`)
  buffer.write(text.padStart(length - 1, '0'), offset, length - 1, 'ascii')
  buffer[offset + length - 1] = 0
}

function trySplitUstar(rel: string): { name: string; prefix: string } | null {
  if (Buffer.byteLength(rel) <= 100) return { name: rel, prefix: '' }
  let index = rel.lastIndexOf('/')
  while (index > 0) {
    const prefix = rel.slice(0, index)
    const name = rel.slice(index + 1)
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(name) <= 100) return { name, prefix }
    index = rel.lastIndexOf('/', index - 1)
  }
  return null
}

function truncateUtf8(text: string, maxBytes: number): string {
  const buf = Buffer.alloc(maxBytes)
  const written = buf.write(text, 0, maxBytes, 'utf8')
  return buf.toString('utf8', 0, written)
}

function buildPaxPathPayload(rel: string): Buffer {
  const rest = ` path=${rel}\n`
  const restBytes = Buffer.byteLength(rest, 'utf8')
  let total = restBytes + 2
  while (true) {
    const line = `${total}${rest}`
    const actual = Buffer.byteLength(line, 'utf8')
    if (actual === total) return Buffer.from(line, 'utf8')
    total = actual
  }
}

function parsePaxPath(payload: Buffer): string | null {
  let pos = 0
  let found: string | null = null
  while (pos < payload.length) {
    const sp = payload.indexOf(0x20, pos)
    const lenText = sp > pos ? payload.subarray(pos, sp).toString('ascii') : ''
    if (!/^\d+$/.test(lenText)) throw new Error('malformed PAX extended header')
    const recLen = Number.parseInt(lenText, 10)
    if (recLen <= 0 || pos + recLen > payload.length || payload[pos + recLen - 1] !== 0x0a) {
      throw new Error('malformed PAX extended header')
    }
    const record = payload.subarray(sp + 1, pos + recLen - 1).toString('utf8')
    if (record.startsWith('path=')) found = record.slice(5)
    pos += recLen
  }
  return found
}

function pad(size: number): number {
  return (BLOCK - (size % BLOCK)) % BLOCK
}

function encodeHeaderBlock(name: string, prefix: string, size: number, typeByte = 0x30): Buffer {
  const buffer = Buffer.alloc(BLOCK, 0)
  buffer.write(name, 0, 100, 'utf8')
  writeOctal(buffer, 100, 8, 0o644)
  writeOctal(buffer, 108, 8, 0)
  writeOctal(buffer, 116, 8, 0)
  writeOctal(buffer, 124, 12, size)
  writeOctal(buffer, 136, 12, 0)
  buffer.fill(0x20, 148, 156)
  buffer[156] = typeByte
  buffer.write('ustar\0', 257, 6, 'ascii')
  buffer.write('00', 263, 2, 'ascii')
  buffer.write('bizsim', 265, 32, 'ascii')
  buffer.write('bizsim', 297, 32, 'ascii')
  buffer.write(prefix, 345, 155, 'utf8')
  let sum = 0
  for (const byte of buffer) sum += byte
  const checksum = sum.toString(8).padStart(6, '0')
  buffer.write(checksum, 148, 6, 'ascii')
  buffer[154] = 0
  buffer[155] = 0x20
  return buffer
}

function buildEntryChunks(rel: string, data: Buffer): Buffer[] {
  const split = trySplitUstar(rel)
  if (split) {
    return [encodeHeaderBlock(split.name, split.prefix, data.length, 0x30), data, Buffer.alloc(pad(data.length), 0)]
  }
  if (Buffer.byteLength(rel, 'utf8') > MAX_PATH_BYTES) {
    throw new Error(`tar path is too long: ${rel}`)
  }
  const paxData = buildPaxPathPayload(rel)
  const fallbackName = truncateUtf8(path.posix.basename(rel), 96) || 'entry'
  return [
    encodeHeaderBlock('PaxHeader', '', paxData.length, 0x78),
    paxData,
    Buffer.alloc(pad(paxData.length), 0),
    encodeHeaderBlock(fallbackName, '', data.length, 0x30),
    data,
    Buffer.alloc(pad(data.length), 0),
  ]
}

/** Safe relative path for an archive entry; rejects absolute/.. and backslashes. */
export function safeArchivePath(rel: unknown): boolean {
  if (typeof rel !== 'string' || rel === '' || rel.includes('\\')) return false
  if (rel.startsWith('/') || rel.includes('\0')) return false
  const segments = rel.split('/')
  return segments.every(segment => segment !== '' && segment !== '.' && segment !== '..')
}

/**
 * Fold a path the way a case-insensitive host compares it. Plain `toLowerCase`
 * leaves ß/ss, ς/σ and ẞ/ss distinct, so round-trip through upper case to catch
 * full Unicode case folding (the host folds those names onto one inode). Dotless
 * `ı` (U+0131) is an exception: the host keeps it distinct from `i`, but the
 * upper-case round trip would map it to `I` -> `i`, so fold around it.
 */
function foldArchiveCase(rel: string): string {
  const normalized = rel.normalize('NFC')
  if (!normalized.includes('\u0131')) return normalized.toLowerCase().toUpperCase().toLowerCase().normalize('NFC')
  return normalized
    .split('\u0131')
    .map(part => part.toLowerCase().toUpperCase().toLowerCase())
    .join('\u0131')
    .normalize('NFC')
}

/** Build a deterministic USTAR archive buffer. `entries` is [{path, data}] in final order. */
export function buildTar(entries: readonly TarEntryInput[]): Buffer {
  const chunks: Buffer[] = []
  const seenLower = new Set<string>()
  let total = 0
  for (const entry of entries) {
    if (!safeArchivePath(entry.path)) throw new Error(`unsafe archive path: ${entry.path}`)
    const folded = foldArchiveCase(entry.path)
    if (seenLower.has(folded)) throw new Error(`duplicate tar entry: ${entry.path}`)
    seenLower.add(folded)
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data)
    if (data.length > MAX_FILE_BYTES) throw new Error(`file is too large to export: ${entry.path}`)
    total += data.length
    if (total > MAX_ARCHIVE_BYTES) throw new Error('case is too large to export (1 GiB ceiling)')
    chunks.push(...buildEntryChunks(entry.path, data))
  }
  chunks.push(Buffer.alloc(BLOCK * 2, 0))
  return Buffer.concat(chunks)
}

/** Write a deterministic USTAR archive. `entries` is [{path, data}] in final order. */
export function writeTar(outFile: string, entries: readonly TarEntryInput[]): string {
  const data = buildTar(entries)
  const file = path.resolve(outFile)
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`)
  try {
    fs.writeFileSync(tmp, data, { mode: 0o600 })
    fs.renameSync(tmp, file)
    fs.chmodSync(file, 0o600)
  } finally {
    fs.rmSync(tmp, { force: true })
  }
  return file
}

function readString(buffer: Buffer, offset: number, length: number): string {
  const end = buffer.indexOf(0, offset)
  return buffer.toString('utf8', offset, end >= 0 && end < offset + length ? end : offset + length)
}

function readOctal(buffer: Buffer, offset: number, length: number): number {
  const text = buffer.toString('ascii', offset, offset + length).replace(/\0.*$/, '').trim()
  if (text === '') return 0
  if (!/^[0-7]+$/.test(text)) return Number.NaN
  return Number.parseInt(text, 8)
}

function verifyChecksum(block: Buffer): void {
  const stored = readOctal(block, 148, 8)
  if (!Number.isInteger(stored)) throw new Error('tar header checksum is not octal')
  let sum = 0
  for (let i = 0; i < BLOCK; i += 1) sum += (i >= 148 && i < 156) ? 0x20 : (block[i] ?? 0)
  if (sum !== stored) throw new Error('tar header checksum mismatch')
}

/** Read a USTAR/PAX archive into a Map(path -> Buffer). */
export function readTar(file: string): Map<string, Buffer> {
  const target = path.resolve(file)
  let raw: Buffer
  try {
    raw = fs.readFileSync(target)
  } catch (error) {
    // Name the archive and the class: a bare `ENOENT ... open '<path>'` or
    // `EISDIR` says nothing about which input and what to do (BUG-778).
    const code = errorCodeOf(error) ?? ''
    if (code === 'ENOENT') throw new Error(`archive not found: ${file}`)
    if (code === 'EISDIR') throw new Error(`archive is not a regular file: ${file}`)
    throw new Error(`archive cannot be read: ${file}`)
  }
  if (raw.length > MAX_ARCHIVE_BYTES) throw new Error('archive is too large (1 GiB ceiling)')
  const files = new Map<string, Buffer>()
  const seenLower = new Set<string>()
  let offset = 0
  let sawEnd = false
  let pendingPath: string | null = null
  while (offset + BLOCK <= raw.length) {
    const block = raw.subarray(offset, offset + BLOCK)
    if (block.every(byte => byte === 0)) {
      sawEnd = true
      break
    }
    verifyChecksum(block)
    const name = readString(block, 0, 100)
    const prefix = readString(block, 345, 155)
    const headerRel = prefix ? `${prefix}/${name}` : name
    const size = readOctal(block, 124, 12)
    if (!Number.isInteger(size) || size < 0 || size > MAX_FILE_BYTES) throw new Error(`invalid tar size for ${headerRel}`)
    const type = block[156]
    const isExtended = type === 0x78 || type === 0x4c
    if (isExtended && size > MAX_EXTENDED_HEADER_BYTES) throw new Error('tar extended header is too large')
    offset += BLOCK
    if (offset + size > raw.length) throw new Error(`truncated tar entry: ${headerRel}`)
    const payload = raw.subarray(offset, offset + size)
    offset += size + pad(size)
    if (isExtended) {
      if (pendingPath !== null) throw new Error('nested tar extended header')
      pendingPath = type === 0x78 ? parsePaxPath(payload) : payload.toString('utf8').replace(/\0+$/, '')
      continue
    }
    const rel = pendingPath ?? headerRel
    pendingPath = null
    if (Buffer.byteLength(rel, 'utf8') > MAX_PATH_BYTES) throw new Error(`tar path is too long: ${rel}`)
    if (!safeArchivePath(rel)) throw new Error(`unsafe archive path: ${rel}`)
    if (type !== 0 && type !== 0x30) throw new Error(`unsupported tar entry type for ${rel}`)
    const lower = foldArchiveCase(rel)
    if (files.has(rel)) throw new Error(`duplicate tar entry: ${rel}`)
    if (seenLower.has(lower)) throw new Error(`case-insensitive duplicate tar entry: ${rel}`)
    seenLower.add(lower)
    files.set(rel, Buffer.from(payload))
  }
  if (!sawEnd) throw new Error('tar archive has no end marker')
  if (pendingPath !== null) throw new Error('dangling tar extended header')
  return files
}
