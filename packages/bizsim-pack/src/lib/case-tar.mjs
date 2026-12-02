import fs from 'node:fs';
import path from 'node:path';

const BLOCK = 512;
const MAX_ARCHIVE_BYTES = 1024 * 1024 * 1024;
const MAX_FILE_BYTES = 256 * 1024 * 1024;

function writeOctal(buffer, offset, length, value) {
  const text = Math.max(0, Math.floor(value)).toString(8);
  if (text.length > length - 1) throw new Error(`tar field overflow: ${value}`);
  buffer.write(text.padStart(length - 1, '0'), offset, length - 1, 'ascii');
  buffer[offset + length - 1] = 0;
}

function splitName(rel) {
  if (Buffer.byteLength(rel) <= 100) return { name: rel, prefix: '' };
  let index = rel.lastIndexOf('/');
  while (index > 0) {
    const prefix = rel.slice(0, index);
    const name = rel.slice(index + 1);
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(name) <= 100) return { name, prefix };
    index = rel.lastIndexOf('/', index - 1);
  }
  throw new Error(`tar path is too long: ${rel}`);
}

function headerFor(rel, size) {
  const { name, prefix } = splitName(rel);
  const buffer = Buffer.alloc(BLOCK, 0);
  buffer.write(name, 0, 100, 'utf8');
  writeOctal(buffer, 100, 8, 0o644);
  writeOctal(buffer, 108, 8, 0);
  writeOctal(buffer, 116, 8, 0);
  writeOctal(buffer, 124, 12, size);
  writeOctal(buffer, 136, 12, 0);
  buffer.fill(0x20, 148, 156);
  buffer[156] = 0x30; // regular file
  buffer.write('ustar\0', 257, 6, 'ascii');
  buffer.write('00', 263, 2, 'ascii');
  buffer.write('bizsim', 265, 32, 'ascii');
  buffer.write('bizsim', 297, 32, 'ascii');
  buffer.write(prefix, 345, 155, 'utf8');
  let sum = 0;
  for (const byte of buffer) sum += byte;
  const checksum = sum.toString(8).padStart(6, '0');
  buffer.write(checksum, 148, 6, 'ascii');
  buffer[154] = 0;
  buffer[155] = 0x20;
  return buffer;
}

/** Safe relative path for an archive entry; rejects absolute/.. and backslashes. */
export function safeArchivePath(rel) {
  if (typeof rel !== 'string' || rel === '' || rel.includes('\\')) return false;
  if (rel.startsWith('/') || rel.includes('\0')) return false;
  const segments = rel.split('/');
  return segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

function pad(size) {
  return (BLOCK - (size % BLOCK)) % BLOCK;
}

/** Build a deterministic USTAR archive buffer. `entries` is [{path, data}] in final order. */
export function buildTar(entries) {
  const chunks = [];
  let total = 0;
  for (const entry of entries) {
    if (!safeArchivePath(entry.path)) throw new Error(`unsafe archive path: ${entry.path}`);
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    if (data.length > MAX_FILE_BYTES) throw new Error(`file is too large to export: ${entry.path}`);
    total += data.length;
    if (total > MAX_ARCHIVE_BYTES) throw new Error('case is too large to export (1 GiB ceiling)');
    chunks.push(headerFor(entry.path, data.length), data, Buffer.alloc(pad(data.length), 0));
  }
  chunks.push(Buffer.alloc(BLOCK * 2, 0));
  return Buffer.concat(chunks);
}

/** Write a deterministic USTAR archive. `entries` is [{path, data}] in final order. */
export function writeTar(outFile, entries) {
  const data = buildTar(entries);
  const file = path.resolve(outFile);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`);
  try {
    fs.writeFileSync(tmp, data, { mode: 0o600 });
    fs.renameSync(tmp, file);
    fs.chmodSync(file, 0o600);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  return file;
}

function readString(buffer, offset, length) {
  const end = buffer.indexOf(0, offset);
  return buffer.toString('utf8', offset, end >= 0 && end < offset + length ? end : offset + length).trimEnd();
}

function readOctal(buffer, offset, length) {
  const text = buffer.toString('ascii', offset, offset + length).replace(/\0.*$/, '').trim();
  if (text === '') return 0;
  if (!/^[0-7]+$/.test(text)) return NaN;
  return Number.parseInt(text, 8);
}

function verifyChecksum(block) {
  const stored = readOctal(block, 148, 8);
  if (!Number.isInteger(stored)) throw new Error('tar header checksum is not octal');
  let sum = 0;
  for (let i = 0; i < BLOCK; i += 1) sum += (i >= 148 && i < 156) ? 0x20 : block[i];
  if (sum !== stored) throw new Error('tar header checksum mismatch');
}

/** Read a USTAR archive into a Map(path -> Buffer). */
export function readTar(file) {
  const raw = fs.readFileSync(path.resolve(file));
  if (raw.length > MAX_ARCHIVE_BYTES) throw new Error('archive is too large (1 GiB ceiling)');
  const files = new Map();
  let offset = 0;
  let sawEnd = false;
  while (offset + BLOCK <= raw.length) {
    const block = raw.subarray(offset, offset + BLOCK);
    if (block.every((byte) => byte === 0)) {
      sawEnd = true;
      break;
    }
    verifyChecksum(block);
    const name = readString(block, 0, 100);
    const prefix = readString(block, 345, 155);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (!safeArchivePath(rel)) throw new Error(`unsafe archive path: ${rel}`);
    const size = readOctal(block, 124, 12);
    if (!Number.isInteger(size) || size < 0 || size > MAX_FILE_BYTES) throw new Error(`invalid tar size for ${rel}`);
    const type = block[156];
    if (type !== 0 && type !== 0x30) throw new Error(`unsupported tar entry type for ${rel}`);
    offset += BLOCK;
    if (offset + size > raw.length) throw new Error(`truncated tar entry: ${rel}`);
    if (files.has(rel)) throw new Error(`duplicate tar entry: ${rel}`);
    files.set(rel, Buffer.from(raw.subarray(offset, offset + size)));
    offset += size + pad(size);
  }
  if (!sawEnd) throw new Error('tar archive has no end marker');
  return files;
}
