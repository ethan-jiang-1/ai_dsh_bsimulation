import zlib from 'node:zlib';

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

export const DEFAULT_ZIP_LIMITS = {
  maxEntries: 2000,
  maxEntryBytes: 16 * 1024 * 1024,
  maxTotalBytes: 64 * 1024 * 1024,
};

function zipError(message) {
  return Object.assign(new Error(message), { code: 'corrupt_archive' });
}

function findEocd(buf) {
  const minOffset = Math.max(0, buf.length - 65557);
  for (let offset = buf.length - 22; offset >= minOffset; offset -= 1) {
    if (buf.readUInt32LE(offset) === EOCD_SIG) {
      const commentLen = buf.readUInt16LE(offset + 20);
      if (offset + 22 + commentLen === buf.length) return offset;
    }
  }
  return -1;
}

function normalizeEntryName(rawName) {
  const name = rawName.replaceAll('\\', '/');
  if (name.includes('\0') || name.startsWith('/') || /^[A-Za-z]:/.test(name)) {
    throw zipError(`archive contains unsafe path: ${rawName}`);
  }
  const parts = name.split('/');
  if (parts.some((part) => part === '..')) {
    throw zipError(`archive contains traversal path: ${rawName}`);
  }
  return name;
}

function extractEntryData(buf, headerOffset, compSize, method, maxEntryBytes) {
  if (headerOffset < 0 || headerOffset + 30 > buf.length) {
    throw zipError('archive local header out of bounds');
  }
  if (buf.readUInt32LE(headerOffset) !== LOCAL_SIG) {
    throw zipError('archive local header signature mismatch');
  }
  const nameLen = buf.readUInt16LE(headerOffset + 26);
  const extraLen = buf.readUInt16LE(headerOffset + 28);
  const dataStart = headerOffset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + compSize;
  if (dataEnd > buf.length) throw zipError('archive entry payload truncated');
  const slice = buf.subarray(dataStart, dataEnd);
  if (method === 0) {
    if (slice.length > maxEntryBytes) throw zipError('archive entry exceeds uncompressed size limit');
    return Buffer.from(slice);
  }
  if (method !== 8) throw zipError(`unsupported ZIP compression method: ${method}`);
  try {
    return zlib.inflateRawSync(slice, { maxOutputLength: maxEntryBytes });
  } catch (error) {
    throw zipError(`failed to inflate archive entry: ${error.message}`);
  }
}

/**
 * Parse a ZIP buffer into a `Map<string, Buffer>` with traversal and ZIP-bomb guards.
 * @param {Buffer} buf
 * @param {{ maxEntries?: number, maxEntryBytes?: number, maxTotalBytes?: number }} [options]
 * @returns {Map<string, Buffer>}
 */
export function readZipEntries(buf, options = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) {
    throw zipError('archive is empty or too small to be a valid ZIP');
  }
  const maxEntries = options.maxEntries ?? DEFAULT_ZIP_LIMITS.maxEntries;
  const maxEntryBytes = options.maxEntryBytes ?? DEFAULT_ZIP_LIMITS.maxEntryBytes;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_ZIP_LIMITS.maxTotalBytes;
  const eocdOffset = findEocd(buf);
  if (eocdOffset < 0) throw zipError('archive is missing ZIP end-of-central-directory record');

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries > maxEntries) throw zipError(`archive entry count (${totalEntries}) exceeds limit (${maxEntries})`);
  if (cdOffset + cdSize > eocdOffset) throw zipError('archive central directory out of bounds');

  const entries = new Map();
  let cursor = cdOffset;
  let totalBytes = 0;
  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CENTRAL_SIG) {
      throw zipError('archive central directory header is corrupt');
    }
    const method = buf.readUInt16LE(cursor + 10);
    const compSize = buf.readUInt32LE(cursor + 20);
    const uncompSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const nameEnd = cursor + 46 + nameLen;
    if (nameEnd > buf.length) throw zipError('archive central directory entry truncated');
    const name = normalizeEntryName(buf.subarray(cursor + 46, nameEnd).toString('utf8'));
    cursor = nameEnd + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    if (uncompSize > maxEntryBytes) throw zipError(`archive entry ${name} exceeds size limit`);
    const data = extractEntryData(buf, localOffset, compSize, method, maxEntryBytes);
    totalBytes += data.length;
    if (totalBytes > maxTotalBytes) throw zipError('archive uncompressed size exceeds total limit');
    entries.set(name, data);
  }
  return entries;
}
