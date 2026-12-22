/**
 * Raw USTAR builder for test fixtures that must fabricate archives `buildTar`
 * refuses (for example duplicate or case-colliding entries to test `readTar`
 * and `importCase` rejection). Never use in production code.
 */
export interface RawTarEntry {
  readonly path: string
  readonly data: Buffer | string
}

function ustarHeader(name: string, size: number): Buffer {
  const header = Buffer.alloc(512, 0)
  header.write(name, 0, Math.min(Buffer.byteLength(name, 'utf8'), 100), 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write('0000000\0', 108, 8, 'ascii')
  header.write('0000000\0', 116, 8, 'ascii')
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  header.write('00000000000\0', 136, 12, 'ascii')
  header.fill(0x20, 148, 156)
  header[156] = 0x30
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(sum.toString(8).padStart(6, '0'), 148, 6, 'ascii')
  header[154] = 0
  header[155] = 0x20
  return header
}

export function buildRawTar(entries: readonly RawTarEntry[]): Buffer {
  const chunks: Buffer[] = []
  for (const entry of entries) {
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8')
    chunks.push(ustarHeader(entry.path, data.length), data)
    const rem = data.length % 512
    if (rem !== 0) chunks.push(Buffer.alloc(512 - rem, 0))
  }
  chunks.push(Buffer.alloc(1024, 0))
  return Buffer.concat(chunks)
}
