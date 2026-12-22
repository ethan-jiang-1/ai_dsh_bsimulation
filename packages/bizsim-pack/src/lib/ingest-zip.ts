import zlib from 'node:zlib'

const EOCD_SIG = 0x06054b50
const CENTRAL_SIG = 0x02014b50
const LOCAL_SIG = 0x04034b50

export interface ZipLimits {
  readonly maxEntries?: number | undefined
  readonly maxEntryBytes?: number | undefined
  readonly maxTotalBytes?: number | undefined
}

export interface ResolvedZipLimits {
  readonly maxEntries: number
  readonly maxEntryBytes: number
  readonly maxTotalBytes: number
}

export const DEFAULT_ZIP_LIMITS: ResolvedZipLimits = {
  maxEntries: 2000,
  maxEntryBytes: 16 * 1024 * 1024,
  maxTotalBytes: 64 * 1024 * 1024,
}

function zipError(message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code: 'corrupt_archive' })
}

function findEocd(buf: Buffer): number {
  const minOffset = Math.max(0, buf.length - 65557)
  for (let offset = buf.length - 22; offset >= minOffset; offset -= 1) {
    if (buf.readUInt32LE(offset) === EOCD_SIG) {
      const commentLen = buf.readUInt16LE(offset + 20)
      if (offset + 22 + commentLen === buf.length) return offset
    }
  }
  return -1
}

function normalizeEntryName(rawName: string): string {
  const name = rawName.replaceAll('\\', '/')
  if (name.includes('\0') || name.startsWith('/') || /^[A-Za-z]:/.test(name)) {
    throw zipError(`archive contains unsafe path: ${rawName}`)
  }
  const parts = name.split('/')
  if (parts.some(part => part === '..')) {
    throw zipError(`archive contains traversal path: ${rawName}`)
  }
  return name
}

/** Compute standard IEEE CRC32 over a byte buffer. */
export function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i] ?? 0
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? ((crc >>> 1) ^ 0xedb88320) : (crc >>> 1)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function extractEntryData(
  buf: Buffer,
  headerOffset: number,
  compSize: number,
  method: number,
  maxEntryBytes: number,
): Buffer {
  if (headerOffset < 0 || headerOffset + 30 > buf.length) {
    throw zipError('archive local header out of bounds')
  }
  if (buf.readUInt32LE(headerOffset) !== LOCAL_SIG) {
    throw zipError('archive local header signature mismatch')
  }
  const localFlag = buf.readUInt16LE(headerOffset + 6)
  if ((localFlag & 0x0001) !== 0) {
    throw zipError('archive contains encrypted entry')
  }
  const nameLen = buf.readUInt16LE(headerOffset + 26)
  const extraLen = buf.readUInt16LE(headerOffset + 28)
  const dataStart = headerOffset + 30 + nameLen + extraLen
  const dataEnd = dataStart + compSize
  if (dataEnd > buf.length) throw zipError('archive entry payload truncated')
  const slice = buf.subarray(dataStart, dataEnd)
  if (method === 0) {
    if (slice.length > maxEntryBytes) throw zipError('archive entry exceeds uncompressed size limit')
    return Buffer.from(slice)
  }
  if (method !== 8) throw zipError(`unsupported ZIP compression method: ${method}`)
  try {
    return zlib.inflateRawSync(slice, { maxOutputLength: maxEntryBytes })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw zipError(`failed to inflate archive entry: ${message}`)
  }
}

/**
 * Parse a ZIP buffer into a `Map<string, Buffer>` with traversal and ZIP-bomb guards.
 * @param buf - Raw ZIP file bytes.
 * @param options - Optional entry count and byte size ceilings.
 * @returns Normalized archive entries keyed by archive-relative path.
 */
export function readZipEntries(buf: Buffer, options: ZipLimits = {}): Map<string, Buffer> {
  if (!Buffer.isBuffer(buf) || buf.length < 22) {
    throw zipError('archive is empty or too small to be a valid ZIP')
  }
  const maxEntries = options.maxEntries ?? DEFAULT_ZIP_LIMITS.maxEntries
  const maxEntryBytes = options.maxEntryBytes ?? DEFAULT_ZIP_LIMITS.maxEntryBytes
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_ZIP_LIMITS.maxTotalBytes
  const eocdOffset = findEocd(buf)
  if (eocdOffset < 0) throw zipError('archive is missing ZIP end-of-central-directory record')

  const totalEntries = buf.readUInt16LE(eocdOffset + 10)
  const cdSize = buf.readUInt32LE(eocdOffset + 12)
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)
  if (totalEntries > maxEntries) throw zipError(`archive entry count (${totalEntries}) exceeds limit (${maxEntries})`)
  if (cdOffset + cdSize > eocdOffset) throw zipError('archive central directory out of bounds')

  const entries = new Map<string, Buffer>()
  let cursor = cdOffset
  let totalBytes = 0
  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CENTRAL_SIG) {
      throw zipError('archive central directory header is corrupt')
    }
    const flag = buf.readUInt16LE(cursor + 8)
    if ((flag & 0x0001) !== 0) throw zipError('archive contains encrypted entry')
    const method = buf.readUInt16LE(cursor + 10)
    const expectedCrc = buf.readUInt32LE(cursor + 16)
    const compSize = buf.readUInt32LE(cursor + 20)
    const uncompSize = buf.readUInt32LE(cursor + 24)
    const nameLen = buf.readUInt16LE(cursor + 28)
    const extraLen = buf.readUInt16LE(cursor + 30)
    const commentLen = buf.readUInt16LE(cursor + 32)
    const localOffset = buf.readUInt32LE(cursor + 42)
    const nameEnd = cursor + 46 + nameLen
    if (nameEnd > buf.length) throw zipError('archive central directory entry truncated')
    const name = normalizeEntryName(buf.subarray(cursor + 46, nameEnd).toString('utf8'))
    cursor = nameEnd + extraLen + commentLen
    if (name.endsWith('/')) continue
    if (entries.has(name)) throw zipError(`archive contains duplicate entry: ${name}`)
    if (uncompSize > maxEntryBytes) throw zipError(`archive entry ${name} exceeds size limit`)
    const data = extractEntryData(buf, localOffset, compSize, method, maxEntryBytes)
    if (data.length !== uncompSize) {
      throw zipError(`archive entry ${name} uncompressed size mismatch (expected ${uncompSize}, got ${data.length})`)
    }
    if (crc32(data) !== expectedCrc) {
      throw zipError(`archive entry ${name} CRC32 checksum mismatch`)
    }
    totalBytes += data.length
    if (totalBytes > maxTotalBytes) throw zipError('archive uncompressed size exceeds total limit')
    entries.set(name, data)
  }
  return entries
}
