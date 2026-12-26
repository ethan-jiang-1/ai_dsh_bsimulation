import zlib from 'node:zlib'
import { compactIngestSignals, type IngestFileSignals } from '../shared/ingest-contract.ts'
import { createParseBudget, type ParseBudget } from './parse-budget.ts'
import { errorCodeOf } from './value.ts'

const MAX_PDF_STREAM_BYTES = 16 * 1024 * 1024
const MAX_PDF_TOTAL_STREAM_BYTES = 64 * 1024 * 1024
const MAX_PDF_TEXT_CHARS = MAX_PDF_STREAM_BYTES
const MAX_PDF_PARSE_STEPS = 500_000
const MAX_PDF_FORM_EXPANSIONS = 4096
const MAX_TRAILER_DICT_CHARS = 4096

interface PdfObject {
  readonly id: number
  readonly dict: string
  readonly stream: Buffer | null
}

interface CMapRange {
  readonly min: number
  readonly max: number
  readonly hexLen: number
}

interface FontCMap {
  readonly map: ReadonlyMap<string, string>
  readonly rangesByWidth: ReadonlyMap<number, CMapRangeIndex>
  readonly keyLengths: readonly number[]
  readonly minKeyLength: number
  readonly codespaceRanges: readonly CMapRange[]
}

interface CMapRangeMapping {
  readonly min: number
  readonly max: number
  readonly width: number
  readonly target: string
  readonly order: number
}

interface CMapRangeInterval {
  readonly min: number
  readonly max: number
  readonly range: CMapRangeMapping
}

interface CMapRangeIndex {
  /** Disjoint and sorted by `min`; each interval names the winning (first-declared) range. */
  readonly intervals: readonly CMapRangeInterval[]
}

interface PdfTextState {
  readonly blockParts: string[]
  readonly numStack: number[]
  readonly budget: ParseBudget
  lastTmX: number | null
  lastTmY: number | null
  fontSize: number
  lastRunFontSize: number
  lastRunWidth: number
  actualTextDepth: number
  readonly actualTextFallbackParts: string[]
}

function newPdfBudget(): ParseBudget {
  return createParseBudget({
    maxOutputBytes: MAX_PDF_TEXT_CHARS,
    maxSteps: MAX_PDF_PARSE_STEPS,
    errorMessage: 'PDF parse exceeds size or step limit',
    errorCode: 'corrupt_pdf',
  })
}

function chargePdfText(budget: ParseBudget, chars: number): void {
  if (chars <= 0) return
  budget.chargeOutput(chars)
}

export interface PdfExtractionResult {
  readonly status: 'ok' | 'scanned_pdf' | 'encrypted_pdf'
  readonly text: string
  readonly pageCount: number
  readonly charCount: number
  readonly signals?: IngestFileSignals | undefined
}

function decodeAsciiHex(data: Buffer): Buffer {
  const hex = data.toString('latin1').replace(/[^0-9a-fA-F]/g, '')
  const even = hex.length % 2 === 1 ? `${hex}0` : hex
  return Buffer.from(even, 'hex')
}

function decodeAscii85(data: Buffer): Buffer {
  const src = data.toString('latin1').replace(/~>[\s\S]*$/, '').replace(/\s+/g, '')
  let outLength = 0
  let groupCount = 0
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i] ?? ''
    if (ch === 'z' && groupCount === 0) {
      outLength += 4
      continue
    }
    const val = ch.charCodeAt(0) - 33
    if (val < 0 || val > 84) continue
    groupCount += 1
    if (groupCount === 5) {
      outLength += 4
      groupCount = 0
    }
  }
  if (groupCount > 1) outLength += groupCount - 1
  if (outLength > MAX_PDF_STREAM_BYTES) {
    throw Object.assign(new Error('PDF ASCII85 stream exceeds decompressed size limit'), { code: 'corrupt_pdf' })
  }
  const out = Buffer.allocUnsafe(outLength)
  let pos = 0
  groupCount = 0
  let n = 0
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i] ?? ''
    if (ch === 'z' && groupCount === 0) {
      out.fill(0, pos, pos + 4)
      pos += 4
      continue
    }
    const val = ch.charCodeAt(0) - 33
    if (val < 0 || val > 84) continue
    n = n * 85 + val
    groupCount += 1
    if (groupCount === 5) {
      out.writeUInt32BE(n >>> 0, pos)
      pos += 4
      n = 0
      groupCount = 0
    }
  }
  if (groupCount > 1) {
    const count = groupCount
    for (let i = count; i < 5; i += 1) n = n * 85 + 84
    const tail = Buffer.alloc(4)
    tail.writeUInt32BE(n >>> 0)
    tail.copy(out, pos, 0, count - 1)
    pos += count - 1
  }
  return out.subarray(0, pos)
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

function unpredictPng(data: Buffer, columns: number, colors: number, bpc: number): Buffer {
  const bpp = Math.max(1, Math.ceil((colors * bpc) / 8))
  const rowBytes = Math.ceil((columns * colors * bpc) / 8)
  if (rowBytes <= 0) return data
  const stride = rowBytes + 1
  const rows = Math.floor(data.length / stride)
  if (rows <= 0) return data
  const out = Buffer.allocUnsafe(rows * rowBytes)
  for (let r = 0; r < rows; r += 1) {
    const srcOff = r * stride
    const dstOff = r * rowBytes
    const filterType = data[srcOff] ?? 0
    for (let j = 0; j < rowBytes; j += 1) {
      const rawByte = data[srcOff + 1 + j] ?? 0
      const left = j >= bpp ? (out[dstOff + j - bpp] ?? 0) : 0
      const above = r > 0 ? (out[dstOff - rowBytes + j] ?? 0) : 0
      const upperLeft = r > 0 && j >= bpp ? (out[dstOff - rowBytes + j - bpp] ?? 0) : 0
      let val = rawByte
      if (filterType === 1) val = (rawByte + left) & 0xff
      else if (filterType === 2) val = (rawByte + above) & 0xff
      else if (filterType === 3) val = (rawByte + ((left + above) >> 1)) & 0xff
      else if (filterType === 4) val = (rawByte + paethPredictor(left, above, upperLeft)) & 0xff
      out[dstOff + j] = val
    }
  }
  return out
}

function unpredictTiff(data: Buffer, columns: number, colors: number, bpc: number): Buffer {
  if (bpc !== 8 || colors <= 0 || columns <= 0) return data
  const rowBytes = columns * colors
  const out = Buffer.from(data)
  for (let off = 0; off + rowBytes <= out.length; off += rowBytes) {
    for (let j = colors; j < rowBytes; j += 1) {
      out[off + j] = ((out[off + j] ?? 0) + (out[off + j - colors] ?? 0)) & 0xff
    }
  }
  return out
}

function extractDecodeParmsText(dictStr: string, rawObjects: ReadonlyMap<number, string>): string {
  const ref = /\/DecodeParms\s+(\d+)\s+\d+\s+R/.exec(dictStr)
  if (ref?.[1]) {
    return rawObjects.get(Number.parseInt(ref[1], 10)) ?? ''
  }
  const inline = /\/DecodeParms\s*(?:\[\s*)?<</.exec(dictStr)
  if (!inline) return ''
  const openIdx = dictStr.indexOf('<<', inline.index)
  return openIdx >= 0 ? readBalancedDict(dictStr, openIdx).text : ''
}

function applyDecodeParms(data: Buffer, dictStr: string, rawObjects: ReadonlyMap<number, string>): Buffer {
  const parms = extractDecodeParmsText(dictStr, rawObjects)
  if (!parms) return data
  const predMatch = /\/Predictor\s+(\d+)/.exec(parms)
  const predictor = predMatch?.[1] ? Number.parseInt(predMatch[1], 10) : 1
  if (predictor <= 1) return data
  const colMatch = /\/Columns\s+(\d+)/.exec(parms)
  const colorMatch = /\/Colors\s+(\d+)/.exec(parms)
  const bpcMatch = /\/BitsPerComponent\s+(\d+)/.exec(parms)
  const columns = colMatch?.[1] ? Math.max(1, Number.parseInt(colMatch[1], 10)) : 1
  const colors = colorMatch?.[1] ? Math.max(1, Number.parseInt(colorMatch[1], 10)) : 1
  const bpc = bpcMatch?.[1] ? Math.max(1, Number.parseInt(bpcMatch[1], 10)) : 8
  if (predictor === 2) return unpredictTiff(data, columns, colors, bpc)
  if (predictor >= 10 && predictor <= 15) return unpredictPng(data, columns, colors, bpc)
  return data
}

function decompressStream(raw: Buffer, dictStr: string, rawObjects: ReadonlyMap<number, string>): Buffer {
  const filters = [...dictStr.matchAll(/\/(FlateDecode|ASCIIHexDecode|ASCII85Decode)\b/g)]
    .map(m => m[1] ?? '')
    .filter(Boolean)
  let data = raw
  for (const filter of filters) {
    if (filter === 'ASCIIHexDecode') {
      data = decodeAsciiHex(data)
    } else if (filter === 'ASCII85Decode') {
      data = decodeAscii85(data)
    } else if (filter === 'FlateDecode') {
      try {
        data = zlib.inflateSync(data, { maxOutputLength: MAX_PDF_STREAM_BYTES })
      } catch {
        data = zlib.inflateRawSync(data, { maxOutputLength: MAX_PDF_STREAM_BYTES })
      }
      data = applyDecodeParms(data, dictStr, rawObjects)
    }
    if (data.length > MAX_PDF_STREAM_BYTES) {
      throw Object.assign(new Error('PDF stream exceeds decompressed size limit'), { code: 'corrupt_pdf' })
    }
  }
  return data
}

function resolveStreamLength(dict: string, intObjects: ReadonlyMap<number, number>): number {
  const direct = /\/Length\s+(\d+)(?!\s+\d+\s+R)\b/.exec(dict)
  if (direct?.[1]) return Number.parseInt(direct[1], 10)
  const indirect = /\/Length\s+(\d+)\s+\d+\s+R\b/.exec(dict)
  if (indirect?.[1]) {
    const target = intObjects.get(Number.parseInt(indirect[1], 10))
    if (target !== undefined && Number.isInteger(target) && target >= 0) return target
  }
  return -1
}

function trimTrailingEol(buf: Buffer, streamStart: number, streamEnd: number): number {
  let end = streamEnd
  if (end > streamStart && buf[end - 1] === 0x0a) {
    end -= 1
    if (end > streamStart && buf[end - 1] === 0x0d) end -= 1
  } else if (end > streamStart && buf[end - 1] === 0x0d) {
    end -= 1
  }
  return end
}

function occurrenceIndex(text: string, needle: string): number[] {
  const positions: number[] = []
  let at = text.indexOf(needle)
  while (at >= 0) {
    positions.push(at)
    at = text.indexOf(needle, at + needle.length)
  }
  return positions
}

function nextOccurrence(positions: readonly number[], from: number): number {
  let low = 0
  let high = positions.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if ((positions[mid] ?? 0) < from) low = mid + 1
    else high = mid
  }
  return positions[low] ?? -1
}

function collectPreScanObjects(latin: string, endObjs: readonly number[]): {
  intObjects: Map<number, number>
  rawObjects: Map<number, string>
} {
  const intObjects = new Map<number, number>()
  const rawObjects = new Map<number, string>()
  const re = /(\d+)\s+\d+\s+obj\b/g
  let m: RegExpExecArray | null
  while ((m = re.exec(latin))) {
    const id = Number.parseInt(m[1] ?? '0', 10)
    const bodyStart = re.lastIndex
    const end = nextOccurrence(endObjs, bodyStart)
    if (end < 0) break
    const body = latin.slice(bodyStart, end)
    rawObjects.set(id, body)
    const trimmed = body.trim()
    if (/^\d+$/.test(trimmed)) intObjects.set(id, Number.parseInt(trimmed, 10))
    re.lastIndex = end + 6
  }
  return { intObjects, rawObjects }
}

function resolveStreamBounds(
  buf: Buffer,
  streamStart: number,
  declaredLen: number,
  endStreams: readonly number[],
  endObjs: readonly number[],
): { streamEnd: number; nextObjPos: number } {
  if (declaredLen >= 0 && streamStart + declaredLen <= buf.length) {
    const streamEnd = streamStart + declaredLen
    const afterEndStream = nextOccurrence(endStreams, streamEnd)
    const afterEndObj = afterEndStream >= 0 ? nextOccurrence(endObjs, afterEndStream + 9) : nextOccurrence(endObjs, streamEnd)
    return { streamEnd, nextObjPos: afterEndObj >= 0 ? afterEndObj + 6 : streamEnd }
  }
  const endStreamAbs = nextOccurrence(endStreams, streamStart)
  if (endStreamAbs >= 0) {
    const streamEnd = trimTrailingEol(buf, streamStart, endStreamAbs)
    const afterEndObj = nextOccurrence(endObjs, endStreamAbs + 9)
    return { streamEnd, nextObjPos: afterEndObj >= 0 ? afterEndObj + 6 : endStreamAbs + 9 }
  }
  return { streamEnd: -1, nextObjPos: -1 }
}

function unpackObjectStreams(objects: Map<number, PdfObject>, budget: ParseBudget): void {
  for (const obj of [...objects.values()]) {
    budget.chargeSteps()
    if (!obj.stream || !/\/Type\s*\/ObjStm\b/.test(obj.dict)) continue
    const nMatch = /\/N\s+(\d+)/.exec(obj.dict)
    const firstMatch = /\/First\s+(\d+)/.exec(obj.dict)
    if (!nMatch?.[1] || !firstMatch?.[1]) continue
    const count = Number.parseInt(nMatch[1], 10)
    const first = Number.parseInt(firstMatch[1], 10)
    if (!Number.isFinite(count) || !Number.isFinite(first) || first <= 0 || first > obj.stream.length) continue
    const header = obj.stream.subarray(0, first).toString('latin1').trim().split(/\s+/)
    const entries: { id: number; offset: number }[] = []
    for (let k = 0; k < count && k * 2 + 1 < header.length; k += 1) {
      const id = Number.parseInt(header[k * 2] ?? '', 10)
      const offset = Number.parseInt(header[k * 2 + 1] ?? '', 10)
      if (Number.isFinite(id) && Number.isFinite(offset) && offset >= 0) {
        entries.push({ id, offset })
      }
    }
    for (let k = 0; k < entries.length; k += 1) {
      const current = entries[k]
      if (!current) continue
      const start = first + current.offset
      const next = entries[k + 1]
      const end = next ? first + next.offset : obj.stream.length
      if (start >= obj.stream.length || end <= start) continue
      if (!objects.has(current.id)) {
        objects.set(current.id, {
          id: current.id,
          dict: obj.stream.subarray(start, end).toString('latin1'),
          stream: null,
        })
      }
    }
  }
}

function parsePdfObjects(buf: Buffer, budget: ParseBudget): {
  objects: Map<number, PdfObject>
  streamRanges: [number, number][]
} {
  const latin = buf.toString('latin1')
  const endStreams = occurrenceIndex(latin, 'endstream')
  const endObjs = occurrenceIndex(latin, 'endobj')
  const { intObjects, rawObjects } = collectPreScanObjects(latin, endObjs)
  const objects = new Map<number, PdfObject>()
  const streamRanges: [number, number][] = []
  const objRe = /(\d+)\s+(\d+)\s+obj\b/g
  let totalStreamBytes = 0
  let match: RegExpExecArray | null
  while ((match = objRe.exec(latin))) {
    budget.chargeSteps()
    const id = Number.parseInt(match[1] ?? '0', 10)
    const start = match.index + match[0].length
    const endIdx = nextOccurrence(endObjs, start)
    const objEnd = endIdx >= 0 ? endIdx : latin.length
    const body = latin.slice(start, objEnd)
    const streamAt = findPdfStreamKeyword(body, budget)
    if (streamAt >= 0) {
      const dict = body.slice(0, streamAt)
      const eol = body[streamAt + 6] === '\r' && body[streamAt + 7] === '\n' ? 2 : 1
      const streamStart = start + streamAt + 6 + eol
      const declaredLen = resolveStreamLength(dict, intObjects)
      const { streamEnd, nextObjPos } = resolveStreamBounds(buf, streamStart, declaredLen, endStreams, endObjs)
      let stream: Buffer | null = null
      if (streamEnd >= streamStart) {
        streamRanges.push([streamStart, streamEnd])
        try {
          const decoded = decompressStream(buf.subarray(streamStart, streamEnd), dict, rawObjects)
          totalStreamBytes += decoded.length
          if (totalStreamBytes > MAX_PDF_TOTAL_STREAM_BYTES) {
            throw Object.assign(new Error('PDF decompressed content exceeds total size limit'), { code: 'corrupt_pdf' })
          }
          stream = decoded
        } catch (error) {
          if (errorCodeOf(error) === 'corrupt_pdf') throw error
          stream = null
        }
      }
      objects.set(id, { id, dict, stream })
      if (nextObjPos > start) objRe.lastIndex = nextObjPos
      continue
    }
    if (endIdx < 0) break
    objects.set(id, { id, dict: body, stream: null })
    objRe.lastIndex = endIdx + 6
  }
  unpackObjectStreams(objects, budget)
  return { objects, streamRanges }
}

function findPdfStreamKeyword(head: string, budget?: ParseBudget): number {
  for (let i = 0; i < head.length; i += 1) {
    if (budget && (i & 1023) === 0) budget.chargeSteps()
    if (head[i] === '(') {
      i = readBalancedLiteral(head, i).end - 1
      continue
    }
    if (!head.startsWith('stream', i)) continue
    if (i > 0 && /[A-Za-z0-9_]/.test(head[i - 1] ?? '')) continue
    const next = head[i + 6] ?? ''
    if (next === '\r' || next === '\n') return i
  }
  return -1
}

function decodePdfNameHexEscapes(text: string): string {
  if (!text.includes('#')) return text
  return text.replace(/#([0-9a-fA-F]{2})/g, (_m, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
}

const ENCRYPT_ENTRY_RE = /\/Encrypt(?:\s+(?:\d+\s+\d+\s+R|<<)|<<)/

function hasEncryptedTrailerOrDict(
  latin: string,
  objects: ReadonlyMap<number, PdfObject>,
  streamRanges: readonly [number, number][],
  budget: ParseBudget,
): boolean {
  for (const obj of objects.values()) {
    budget.chargeSteps()
    if (ENCRYPT_ENTRY_RE.test(decodePdfNameHexEscapes(obj.dict))) return true
  }
  const merged = mergeStreamRanges(streamRanges)
  const trailerRe = /\btrailer\b/g
  let m: RegExpExecArray | null
  while ((m = trailerRe.exec(latin))) {
    budget.chargeSteps()
    const pos = m.index
    if (insideStreamRange(merged, pos)) continue
    // Only a dict that starts within 64 chars counts (offset 63 is the last
    // accepted start — pinned by round2-parser-budgets.e2e.ts / BUG-933).
    // Still decode PDF `#XX` name escapes and match `/Encrypt<<` without space (BUG-1018).
    const dictAt = latin.slice(pos, pos + 65).indexOf('<<')
    if (dictAt >= 0 && dictAt < 64) {
      const dictWindow = latin.slice(pos + dictAt, pos + dictAt + MAX_TRAILER_DICT_CHARS)
      const normalizedWindow = decodePdfNameHexEscapes(dictWindow)
      if (!ENCRYPT_ENTRY_RE.test(normalizedWindow)) continue
      const dict = decodePdfNameHexEscapes(readBalancedDict(dictWindow, 0).text)
      if (ENCRYPT_ENTRY_RE.test(dict)) return true
    }
  }
  return false
}

/** Sorted, merged stream intervals; a trailer token is in a stream when a merged interval covers it. */
function mergeStreamRanges(streamRanges: readonly [number, number][]): [number, number][] {
  const sorted = [...streamRanges].sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end
    } else {
      merged.push([start, end])
    }
  }
  return merged
}

function insideStreamRange(merged: readonly (readonly [number, number])[], pos: number): boolean {
  let low = 0
  let high = merged.length - 1
  let at = -1
  while (low <= high) {
    const mid = (low + high) >>> 1
    if ((merged[mid]?.[0] ?? 0) <= pos) {
      at = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  const range = merged[at]
  return range !== undefined && pos < range[1]
}

function hexToUtf16String(hex: string): string {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '')
  if (clean.length === 0) return ''
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean
  if (padded.length >= 4 && padded.length % 4 === 0) {
    const raw = Buffer.from(padded, 'hex')
    raw.swap16()
    return raw.toString('utf16le')
  }
  return Buffer.from(padded, 'hex').toString('latin1')
}

function incrementCMapTarget(hex: string, delta: number): string {
  if (hex === '') return hex
  try {
    return (BigInt(`0x${hex}`) + BigInt(delta)).toString(16).padStart(hex.length, '0')
  } catch {
    return hex
  }
}

function lowerBound(values: readonly number[], target: number): number {
  let low = 0
  let high = values.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if ((values[mid] ?? 0) < target) low = mid + 1
    else high = mid
  }
  return low
}

/**
 * Merge overlapping bfrange intervals into disjoint winning intervals. Where ranges
 * overlap, the first declared one wins (the old backwards scan's rule). Painting
 * each code cell once keeps the index O(ranges log ranges) even when every range
 * covers the same codes.
 */
function buildCMapRangeIndex(list: readonly CMapRangeMapping[]): CMapRangeInterval[] {
  const coords: number[] = []
  for (const range of list) coords.push(range.min, range.max + 1)
  coords.sort((a, b) => a - b)
  const unique: number[] = []
  for (const coord of coords) {
    if (unique[unique.length - 1] !== coord) unique.push(coord)
  }
  const cellCount = Math.max(0, unique.length - 1)
  const winner: (CMapRangeMapping | null)[] = Array.from({ length: cellCount }, () => null)
  const next: number[] = Array.from({ length: cellCount + 1 }, (_, index) => index)
  const findNext = (start: number): number => {
    let at = start
    while (at < cellCount && (next[at] ?? at) !== at) at = next[at] ?? at
    let cursor = start
    while (cursor < cellCount && (next[cursor] ?? cursor) !== cursor) {
      const following = next[cursor] ?? cursor
      next[cursor] = at
      cursor = following
    }
    return at
  }
  for (const range of [...list].sort((a, b) => a.order - b.order)) {
    const end = lowerBound(unique, range.max + 1)
    for (let cell = findNext(lowerBound(unique, range.min)); cell < end; cell = findNext(cell)) {
      winner[cell] = range
      next[cell] = findNext(cell + 1)
    }
  }
  const intervals: CMapRangeInterval[] = []
  for (let cell = 0; cell < cellCount; cell += 1) {
    const range = winner[cell]
    if (!range) continue
    const min = unique[cell] ?? 0
    const max = (unique[cell + 1] ?? min) - 1
    const last = intervals[intervals.length - 1]
    if (last && last.range === range && last.max + 1 === min) {
      intervals[intervals.length - 1] = { min: last.min, max, range }
    } else {
      intervals.push({ min, max, range })
    }
  }
  return intervals
}

function lookupFontCMap(cmap: FontCMap, key: string, budget: ParseBudget): string | undefined {
  const direct = cmap.map.get(key)
  if (direct !== undefined) {
    chargePdfText(budget, direct.length)
    return direct
  }
  const code = Number.parseInt(key, 16)
  if (!Number.isFinite(code)) return undefined
  const index = cmap.rangesByWidth.get(key.length)
  if (!index) return undefined
  // The rightmost disjoint interval whose start is at or below the code.
  let low = 0
  let high = index.intervals.length - 1
  let at = -1
  while (low <= high) {
    const mid = (low + high) >>> 1
    if ((index.intervals[mid]?.min ?? 0) <= code) {
      at = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  const interval = index.intervals[at]
  if (!interval || code > interval.max) return undefined
  const range = interval.range
  const mapped = hexToUtf16String(incrementCMapTarget(range.target, code - range.min))
  chargePdfText(budget, mapped.length)
  return mapped
}

/** Bodies of `opener ... closer` blocks in one left-to-right pass (an unterminated opener ends the scan). */
function* cmapBlocks(text: string, opener: string, closer: string): Generator<string> {
  let from = 0
  for (;;) {
    const start = text.indexOf(opener, from)
    if (start < 0) return
    const bodyStart = start + opener.length
    const end = text.indexOf(closer, bodyStart)
    if (end < 0) return
    yield text.slice(bodyStart, end)
    from = end + closer.length
  }
}

function parseToUnicodeCMap(text: string, budget: ParseBudget): FontCMap | null {
  const map = new Map<string, string>()
  const ranges: CMapRangeMapping[] = []
  const keyLengths = new Set<number>()
  const codespaceRanges: CMapRange[] = []
  const record = (codeHex: string, targetHex: string): void => {
    budget.chargeSteps()
    const key = codeHex.toUpperCase()
    keyLengths.add(key.length)
    map.set(key, hexToUtf16String(targetHex))
  }
  for (const body of cmapBlocks(text, 'begincodespacerange', 'endcodespacerange')) {
    for (const pair of body.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      const loHex = pair[1] ?? ''
      const hiHex = pair[2] ?? ''
      const lo = Number.parseInt(loHex, 16)
      const hi = Number.parseInt(hiHex, 16)
      if (Number.isFinite(lo) && Number.isFinite(hi) && hi >= lo) {
        codespaceRanges.push({ min: lo, max: hi, hexLen: loHex.length })
      }
    }
  }
  for (const body of cmapBlocks(text, 'beginbfchar', 'endbfchar')) {
    for (const pair of body.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      record(pair[1] ?? '', pair[2] ?? '')
    }
  }
  for (const body of cmapBlocks(text, 'beginbfrange', 'endbfrange')) {
    let cursor = 0
    while (cursor < body.length) {
      budget.chargeSteps()
      const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*/y
      pairRe.lastIndex = cursor
      const openIdx = body.indexOf('<', cursor)
      if (openIdx < 0) break
      pairRe.lastIndex = openIdx
      const m = pairRe.exec(body)
      if (!m) {
        cursor = openIdx + 1
        continue
      }
      const startHex = m[1] ?? ''
      const endHex = m[2] ?? ''
      const start = Number.parseInt(startHex, 16)
      const end = Number.parseInt(endHex, 16)
      const width = startHex.length
      const after = pairRe.lastIndex
      const ch = body[after]
      if (ch === '[') {
        const closeIdx = body.indexOf(']', after + 1)
        if (closeIdx < 0) break
        const inner = body.slice(after + 1, closeIdx)
        const targets = [...inner.matchAll(/<([0-9a-fA-F]+)>/g)].map(t => t[1] ?? '')
        for (let i = 0; i < targets.length; i += 1) {
          record((start + i).toString(16).padStart(width, '0'), targets[i] ?? '')
        }
        cursor = closeIdx + 1
      } else if (ch === '<') {
        const closeIdx = body.indexOf('>', after + 1)
        if (closeIdx < 0) break
        const targetHex = body.slice(after + 1, closeIdx)
        if (/^[0-9a-fA-F]+$/.test(targetHex) && end >= start) {
          budget.chargeSteps()
          keyLengths.add(width)
          ranges.push({ min: start, max: end, width, target: targetHex, order: ranges.length })
        }
        cursor = closeIdx + 1
      } else {
        cursor = after
      }
    }
  }
  if (map.size === 0 && ranges.length === 0) return null
  const sortedLengths = [...keyLengths].sort((a, b) => b - a)
  const byWidth = new Map<number, CMapRangeMapping[]>()
  for (const range of ranges) {
    const list = byWidth.get(range.width)
    if (list) list.push(range)
    else byWidth.set(range.width, [range])
  }
  const rangesByWidth = new Map<number, CMapRangeIndex>()
  for (const [width, list] of byWidth) {
    rangesByWidth.set(width, { intervals: buildCMapRangeIndex(list) })
  }
  return {
    map,
    rangesByWidth,
    keyLengths: sortedLengths,
    minKeyLength: sortedLengths[sortedLengths.length - 1] ?? 2,
    codespaceRanges,
  }
}

function buildFontCMapIndex(objects: ReadonlyMap<number, PdfObject>, budget: ParseBudget): {
  byObjId: Map<number, FontCMap>
  cmapByStreamId: Map<number, FontCMap>
  byFontName: Map<string, FontCMap>
} {
  const byObjId = new Map<number, FontCMap>()
  const cmapByStreamId = new Map<number, FontCMap>()
  const byFontName = new Map<string, FontCMap>()
  for (const obj of objects.values()) {
    const toUni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(obj.dict)
    if (!toUni?.[1]) continue
    const streamId = Number.parseInt(toUni[1], 10)
    let parsed = cmapByStreamId.get(streamId) ?? null
    if (!parsed) {
      const cmapObj = objects.get(streamId)
      if (!cmapObj?.stream) continue
      parsed = parseToUnicodeCMap(cmapObj.stream.toString('latin1'), budget)
      if (parsed) cmapByStreamId.set(streamId, parsed)
    }
    if (parsed) byObjId.set(obj.id, parsed)
  }
  for (const obj of objects.values()) {
    for (const ref of obj.dict.matchAll(/\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+\d+\s+R/g)) {
      const cmap = byObjId.get(Number.parseInt(ref[2] ?? '0', 10))
      if (cmap && ref[1]) byFontName.set(ref[1], cmap)
    }
  }
  return { byObjId, cmapByStreamId, byFontName }
}

function readBalancedDict(src: string, startIdx: number): { text: string; end: number } {
  let depth = 0
  let i = startIdx
  while (i < src.length) {
    if (src[i] === '(') {
      i = readBalancedLiteral(src, i).end
      continue
    }
    if (src[i] === '<' && src[i + 1] === '<') {
      depth += 1
      i += 2
      continue
    }
    if (src[i] === '>' && src[i + 1] === '>') {
      depth -= 1
      i += 2
      if (depth === 0) return { text: src.slice(startIdx, i), end: i }
      continue
    }
    i += 1
  }
  return { text: src.slice(startIdx), end: src.length }
}

function extractResourcesSubDict(
  nodeDict: string,
  subKey: 'Font' | 'XObject',
  objects: ReadonlyMap<number, PdfObject>,
): string | null {
  let resText: string | null = null
  const resRef = /\/Resources\s+(\d+)\s+\d+\s+R/.exec(nodeDict)
  if (resRef?.[1]) {
    resText = objects.get(Number.parseInt(resRef[1], 10))?.dict ?? null
  } else {
    const inlineRes = /\/Resources\s*<</.exec(nodeDict)
    if (inlineRes) {
      resText = readBalancedDict(nodeDict, inlineRes.index + inlineRes[0].length - 2).text
    }
  }
  if (!resText) return null
  const subRef = new RegExp(`\\/${subKey}\\s+(\\d+)\\s+\\d+\\s+R`).exec(resText)
  if (subRef?.[1]) return objects.get(Number.parseInt(subRef[1], 10))?.dict ?? null
  const inlineSub = new RegExp(`\\/${subKey}\\s*<<`).exec(resText)
  if (inlineSub) return readBalancedDict(resText, inlineSub.index + inlineSub[0].length - 2).text
  return null
}

function extractResourcesFontDict(nodeDict: string, objects: ReadonlyMap<number, PdfObject>): string | null {
  return extractResourcesSubDict(nodeDict, 'Font', objects)
}

function parseXObjectDictIntoMap(xobjText: string, map: Map<string, number>): void {
  const start = xobjText.indexOf('<<')
  const body = start >= 0 ? xobjText.slice(start + 2) : xobjText
  let i = 0
  while (i < body.length) {
    if (body[i] === '>' && body[i + 1] === '>') break
    if (body[i] !== '/') { i += 1; continue }
    const nameMatch = /^\/([A-Za-z0-9_+.-]+)\s*(\d+)\s+\d+\s+R\b/.exec(body.slice(i))
    if (nameMatch?.[1] && nameMatch[2]) {
      map.set(nameMatch[1], Number.parseInt(nameMatch[2], 10))
      i += nameMatch[0].length
      continue
    }
    i += 1
  }
}

function ancestorDictChain(startDict: string, objects: ReadonlyMap<number, PdfObject>): string[] {
  const chain: string[] = [startDict]
  const seen = new Set<number>()
  let cur = startDict
  for (let depth = 0; depth < 32; depth += 1) {
    const parentRef = /\/Parent\s+(\d+)\s+\d+\s+R/.exec(cur)
    if (!parentRef?.[1]) break
    const pid = Number.parseInt(parentRef[1], 10)
    if (seen.has(pid)) break
    seen.add(pid)
    const parentObj = objects.get(pid)
    if (!parentObj) break
    chain.push(parentObj.dict)
    cur = parentObj.dict
  }
  return chain
}

function resolvePageXObjects(pageDict: string, objects: ReadonlyMap<number, PdfObject>): Map<string, number> {
  const chain = ancestorDictChain(pageDict, objects)
  const xobjMap = new Map<string, number>()
  for (let idx = chain.length - 1; idx >= 0; idx -= 1) {
    const xobjText = extractResourcesSubDict(chain[idx] ?? '', 'XObject', objects)
    if (xobjText) parseXObjectDictIntoMap(xobjText, xobjMap)
  }
  return xobjMap
}

function resolveOrderedPdfPages(
  latin: string,
  objects: ReadonlyMap<number, PdfObject>,
  fallbackPages: readonly PdfObject[],
  streamRanges: readonly [number, number][],
): { pages: PdfObject[]; pageOrderApprox: boolean } {
  const merged = mergeStreamRanges(streamRanges)
  let rootObjId: number | null = null
  const rootRe = /\/Root\s+(\d+)\s+\d+\s+R/g
  let rootMatch: RegExpExecArray | null
  while ((rootMatch = rootRe.exec(latin))) {
    if (insideStreamRange(merged, rootMatch.index)) continue
    if (rootMatch[1]) rootObjId = Number.parseInt(rootMatch[1], 10)
  }
  if (rootObjId === null) {
    for (const obj of objects.values()) {
      if (/\/Type\s*\/Catalog\b/.test(obj.dict)) { rootObjId = obj.id; break }
    }
  }
  const pagesRef = rootObjId !== null ? /\/Pages\s+(\d+)\s+\d+\s+R/.exec(objects.get(rootObjId)?.dict ?? '') : null
  const rootPagesId = pagesRef?.[1] ? Number.parseInt(pagesRef[1], 10) : null
  if (rootPagesId === null || !objects.has(rootPagesId)) {
    return { pages: [...fallbackPages], pageOrderApprox: fallbackPages.length > 1 }
  }
  const ordered: PdfObject[] = []
  const visitedNodes = new Set<number>()
  const walkNode = (id: number, depth: number): boolean => {
    if (depth > 64 || visitedNodes.has(id)) return true
    const obj = objects.get(id)
    if (!obj) return true
    visitedNodes.add(id)
    if (/\/Type\s*\/Page\b(?!s)/.test(obj.dict)) {
      ordered.push(obj)
      return false
    }
    const kidsInline = /\/Kids\s*\[([^\]]+)\]/.exec(obj.dict)?.[1]
    const kidsRef = /\/Kids\s+(\d+)\s+\d+\s+R/.exec(obj.dict)?.[1]
    const kidsBody = kidsInline ?? (kidsRef ? /^\s*\[([^\]]+)\]/.exec(objects.get(Number.parseInt(kidsRef, 10))?.dict ?? '')?.[1] : undefined)
    if (!kidsBody) return true
    let nodeBroken = false
    for (const ref of kidsBody.matchAll(/(\d+)\s+\d+\s+R/g)) {
      if (walkNode(Number.parseInt(ref[1] ?? '0', 10), depth + 1)) nodeBroken = true
    }
    return nodeBroken
  }
  const broken = walkNode(rootPagesId, 0)
  if (ordered.length === 0 || (broken && ordered.length < fallbackPages.length)) {
    return { pages: [...fallbackPages], pageOrderApprox: fallbackPages.length > 1 }
  }
  return { pages: ordered, pageOrderApprox: broken && fallbackPages.length > 1 }
}

function hasInlineImageOperator(content: string): boolean {
  return /(?:^|\s)BI(?:\s|\/)/.test(content) && /(?:^|\s)EI(?:\s|$)/.test(content)
}

function invokedXObjectNames(content: string): string[] {
  const names: string[] = []
  for (const match of content.matchAll(/\/([A-Za-z0-9_+.-]+)\s+Do\b/g)) {
    if (match[1]) names.push(match[1])
  }
  return names
}

function parseFontDictIntoMap(
  fontText: string,
  pageMap: Map<string, FontCMap>,
  byObjId: ReadonlyMap<number, FontCMap>,
  cmapByStreamId: ReadonlyMap<number, FontCMap>,
): void {
  if (!fontText) return
  const start = fontText.indexOf('<<')
  const body = start >= 0 ? fontText.slice(start + 2) : fontText
  let i = 0
  while (i < body.length) {
    const ch = body[i]
    if (ch === '>' && body[i + 1] === '>') break
    if (ch !== '/') {
      i += 1
      continue
    }
    const nameMatch = /^\/([A-Za-z0-9_+.-]+)\s*/.exec(body.slice(i))
    if (!nameMatch?.[1]) {
      i += 1
      continue
    }
    const fontName = nameMatch[1]
    i += nameMatch[0].length
    if (body[i] === '<' && body[i + 1] === '<') {
      const inlineFont = readBalancedDict(body, i)
      i = inlineFont.end
      const toUni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(inlineFont.text)
      if (toUni?.[1]) {
        const cmap = cmapByStreamId.get(Number.parseInt(toUni[1], 10))
        if (cmap) pageMap.set(fontName, cmap)
        else pageMap.delete(fontName)
      } else {
        pageMap.delete(fontName)
      }
      continue
    }
    const refMatch = /^(\d+)\s+\d+\s+R\b/.exec(body.slice(i))
    if (refMatch?.[1]) {
      const cmap = byObjId.get(Number.parseInt(refMatch[1], 10))
      if (cmap) pageMap.set(fontName, cmap)
      else pageMap.delete(fontName)
      i += refMatch[0].length
    }
  }
}

function resolvePageFontCMaps(
  pageDict: string,
  objects: ReadonlyMap<number, PdfObject>,
  byObjId: ReadonlyMap<number, FontCMap>,
  cmapByStreamId: ReadonlyMap<number, FontCMap>,
): { pageMap: Map<string, FontCMap>; hasFontResources: boolean } {
  const chain = ancestorDictChain(pageDict, objects)
  const pageMap = new Map<string, FontCMap>()
  let hasFontResources = false
  // Apply ancestors root-down so child page /Resources /Font overrides inherited keys.
  for (let idx = chain.length - 1; idx >= 0; idx -= 1) {
    const fontText = extractResourcesFontDict(chain[idx] ?? '', objects)
    if (fontText) {
      hasFontResources = true
      parseFontDictIntoMap(fontText, pageMap, byObjId, cmapByStreamId)
    }
  }
  return { pageMap, hasFontResources }
}

function resolvePageContentIds(pageDict: string, objects: ReadonlyMap<number, PdfObject>): number[] {
  const single = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(pageDict)
  if (single?.[1]) {
    const id = Number.parseInt(single[1], 10)
    const obj = objects.get(id)
    // A `/Contents 20 0 R` may point at an array object (`20 0 obj [22 0 R]`),
    // not only at a stream; that is legal PDF and must keep page-local maps.
    if (obj && obj.stream === null) {
      const indirect = /^\s*\[([\s\S]*?)\]/.exec(obj.dict)
      if (indirect?.[1]) {
        const ids = [...indirect[1].matchAll(/(\d+)\s+\d+\s+R/g)].map(m => Number.parseInt(m[1] ?? '0', 10))
        if (ids.length > 0) return ids
      }
    }
    return [id]
  }
  const arr = /\/Contents\s*\[([^\]]+)\]/.exec(pageDict)
  if (arr?.[1]) {
    return [...arr[1].matchAll(/(\d+)\s+\d+\s+R/g)].map(m => Number.parseInt(m[1] ?? '0', 10))
  }
  return []
}

function unmappedStride(hex: string, offset: number, cmap: FontCMap): number {
  for (const range of cmap.codespaceRanges) {
    const slice = hex.slice(offset, offset + range.hexLen)
    if (slice.length === range.hexLen) {
      const code = Number.parseInt(slice, 16)
      if (code >= range.min && code <= range.max) return range.hexLen
    }
  }
  return cmap.minKeyLength || 2
}

function decodeHexPayload(hexRaw: string, cmap: FontCMap | null, budget: ParseBudget): string {
  const hex = hexRaw.replace(/\s+/g, '').toUpperCase()
  if (hex.length === 0) return ''
  if (cmap) {
    let out = ''
    let i = 0
    while (i < hex.length) {
      let matched = false
      for (const len of cmap.keyLengths) {
        const chunk = hex.slice(i, i + len)
        const mapped = chunk.length === len ? lookupFontCMap(cmap, chunk, budget) : undefined
        if (mapped !== undefined) {
          out += mapped
          i += len
          matched = true
          break
        }
      }
      if (!matched) i += unmappedStride(hex, i, cmap)
    }
    return out
  }
  const decoded = hex.startsWith('FEFF') && hex.length % 4 === 0
    ? hexToUtf16String(hex.slice(4))
    : Buffer.from(hex.length % 2 === 1 ? `${hex}0` : hex, 'hex').toString('latin1')
  chargePdfText(budget, decoded.length)
  return decoded
}

function parseLiteralBytes(raw: string): number[] {
  const bytes: number[] = []
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i] ?? ''
    if (ch !== '\\') {
      bytes.push(raw.charCodeAt(i) & 0xff)
      continue
    }
    i += 1
    if (i >= raw.length) break
    const next = raw[i] ?? ''
    if (next === 'n') bytes.push(0x0a)
    else if (next === 'r') bytes.push(0x0d)
    else if (next === 't') bytes.push(0x09)
    else if (next === 'b') bytes.push(0x08)
    else if (next === 'f') bytes.push(0x0c)
    else if (next === '\r' || next === '\n') {
      if (next === '\r' && raw[i + 1] === '\n') i += 1
    } else if (/[0-7]/.test(next)) {
      let oct = next
      if (/[0-7]/.test(raw[i + 1] ?? '')) { i += 1; oct += raw[i] ?? '' }
      if (/[0-7]/.test(raw[i + 1] ?? '')) { i += 1; oct += raw[i] ?? '' }
      bytes.push(Number.parseInt(oct, 8) & 0xff)
    } else {
      bytes.push(next.charCodeAt(0) & 0xff)
    }
  }
  return bytes
}

function decodeLiteralString(raw: string, cmap: FontCMap | null, budget: ParseBudget): string {
  const bytes = parseLiteralBytes(raw)
  if (cmap) {
    if (cmap.keyLengths.every(l => l === 2)) {
      let out = ''
      for (const b of bytes) {
        const key = b.toString(16).padStart(2, '0').toUpperCase()
        const mapped = lookupFontCMap(cmap, key, budget)
        if (mapped !== undefined) {
          out += mapped
        } else if ((b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d) {
          out += String.fromCharCode(b)
          chargePdfText(budget, 1)
        }
      }
      return out
    }
    return decodeHexPayload(Buffer.from(bytes).toString('hex'), cmap, budget)
  }
  const decoded = bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff
    ? hexToUtf16String(Buffer.from(bytes.slice(2)).toString('hex'))
    : Buffer.from(bytes).toString('latin1')
  chargePdfText(budget, decoded.length)
  return decoded
}

function readBalancedLiteral(src: string, startIdx: number): { text: string; end: number } {
  let depth = 0
  let i = startIdx + 1
  let out = ''
  for (; i < src.length; i += 1) {
    const ch = src[i] ?? ''
    if (ch === '\\') {
      out += ch + (src[i + 1] ?? '')
      i += 1
      continue
    }
    if (ch === '(') depth += 1
    else if (ch === ')') {
      if (depth === 0) return { text: out, end: i + 1 }
      depth -= 1
    }
    out += ch
  }
  return { text: out, end: src.length }
}

function decodeActualTextFromDict(dictText: string, budget: ParseBudget): string | null {
  const hexMatch = /\/ActualText\s*<([0-9a-fA-F\s]+)>/.exec(dictText)
  if (hexMatch?.[1]) return decodeHexPayload(hexMatch[1], null, budget)
  const litMatch = /\/ActualText\s*\(/.exec(dictText)
  if (litMatch) {
    const lit = readBalancedLiteral(dictText, litMatch.index + litMatch[0].length - 1)
    return decodeLiteralString(lit.text, null, budget)
  }
  return null
}

function findArrayEnd(src: string, startIdx: number): number {
  let i = startIdx + 1
  while (i < src.length) {
    if (src[i] === '(') {
      i = readBalancedLiteral(src, i).end
      continue
    }
    if (src[i] === ']') return i
    i += 1
  }
  return -1
}

function estimateStringWidth(str: string, fontSize: number): number {
  let w = 0
  for (const ch of str) {
    const code = ch.codePointAt(0) ?? 0
    if (code >= 0x2e80) w += fontSize
    else if (ch === ' ') w += fontSize * 0.28
    else if (/[0-9A-Z$€£¥%#&@]/.test(ch)) w += fontSize * 0.55
    else w += fontSize * 0.48
  }
  return w
}

function appendEmittedText(state: PdfTextState, text: string): void {
  if (!text) return
  state.blockParts.push(text)
  state.lastRunWidth += estimateStringWidth(text, state.fontSize)
  state.lastRunFontSize = state.fontSize
}

function endsWithWhitespace(parts: readonly string[]): boolean {
  if (parts.length === 0) return true
  const last = parts[parts.length - 1] ?? ''
  return last === '' || /\s$/.test(last)
}

function decodeTjArray(arrBody: string, activeCMap: FontCMap | null, state: PdfTextState): void {
  let j = 0
  while (j < arrBody.length) {
    state.budget.chargeSteps()
    if (arrBody[j] === '(') {
      const lit = readBalancedLiteral(arrBody, j)
      appendEmittedText(state, decodeLiteralString(lit.text, activeCMap, state.budget))
      j = lit.end
    } else if (arrBody[j] === '<') {
      const hexEnd = arrBody.indexOf('>', j + 1)
      if (hexEnd < 0) break
      appendEmittedText(state, decodeHexPayload(arrBody.slice(j + 1, hexEnd), activeCMap, state.budget))
      j = hexEnd + 1
    } else {
      const num = /^-?\d+(?:\.\d+)?/.exec(arrBody.slice(j))
      if (num) {
        if (Number.parseFloat(num[0]) < -120 && !endsWithWhitespace(state.blockParts)) {
          state.blockParts.push(' ')
          state.lastRunWidth += state.fontSize * 0.28
        }
        j += num[0].length
      } else {
        j += 1
      }
    }
  }
}

function maybeInsertSpaceOnAdvance(state: PdfTextState, deltaX: number): void {
  if (state.actualTextDepth !== 0 || endsWithWhitespace(state.blockParts)) return
  const refSize = Math.max(state.lastRunFontSize, state.fontSize, 1)
  const gap = deltaX - state.lastRunWidth
  if (gap > refSize * 0.25 || deltaX < -refSize * 0.5) {
    state.blockParts.push(' ')
  }
}

function applyTextOperator(op: string, state: PdfTextState): void {
  if (op === 'T*') {
    if (state.actualTextDepth === 0) state.blockParts.push('\n')
    state.lastRunWidth = 0
  } else if (op === 'Td' || op === 'TD') {
    const tx = state.numStack.length >= 2 ? (state.numStack[state.numStack.length - 2] ?? 0) : 0
    const ty = state.numStack.length >= 2 ? (state.numStack[state.numStack.length - 1] ?? 0) : 0
    if (state.actualTextDepth === 0) {
      if (Math.abs(ty) > 0.5) {
        state.blockParts.push('\n')
      } else if (Math.abs(tx) > 0.1) {
        maybeInsertSpaceOnAdvance(state, tx)
      }
    }
    state.lastRunWidth = 0
  } else if (op === 'Tm') {
    if (state.numStack.length >= 6) {
      const tmX = state.numStack[state.numStack.length - 2] ?? 0
      const tmY = state.numStack[state.numStack.length - 1] ?? 0
      if (state.actualTextDepth === 0 && state.lastTmY !== null) {
        if (Math.abs(tmY - state.lastTmY) > 1) {
          state.blockParts.push('\n')
        } else if (state.lastTmX !== null) {
          maybeInsertSpaceOnAdvance(state, tmX - state.lastTmX)
        }
      }
      state.lastTmX = tmX
      state.lastTmY = tmY
      state.lastRunWidth = 0
    }
  } else if (op === 'BDC' || op === 'BMC') {
    if (state.actualTextDepth > 0) state.actualTextDepth += 1
  } else if (op === 'EMC') {
    if (state.actualTextDepth > 0) {
      state.actualTextDepth -= 1
      if (state.actualTextDepth === 0) state.actualTextFallbackParts.length = 0
    }
  }
  state.numStack.length = 0
}

function consumeSingleTextOperator(
  block: string,
  endOffset: number,
  state: PdfTextState,
  decode: () => string,
): number {
  let next = endOffset
  const op = /^\s*(Tj|'|")/.exec(block.slice(next))
  if (op) {
    next += op[0].length
    if (op[1] === '\'' || op[1] === '"') {
      if (state.actualTextDepth === 0) {
        state.blockParts.push('\n')
        state.lastRunWidth = 0
      } else {
        state.actualTextFallbackParts.push('\n')
      }
    }
    const text = decode()
    if (state.actualTextDepth === 0) appendEmittedText(state, text)
    else if (text) state.actualTextFallbackParts.push(text)
  }
  state.numStack.length = 0
  return next
}

function consumeTextOperand(block: string, i: number, state: PdfTextState, activeCMap: FontCMap | null): number {
  const ch = block[i]
  if (ch === '(') {
    const lit = readBalancedLiteral(block, i)
    return consumeSingleTextOperator(block, lit.end, state, () => decodeLiteralString(lit.text, activeCMap, state.budget))
  }
  if (ch === '<') {
    const close = block.indexOf('>', i + 1)
    if (close < 0) return block.length
    const hex = block.slice(i + 1, close)
    return consumeSingleTextOperator(block, close + 1, state, () => decodeHexPayload(hex, activeCMap, state.budget))
  }
  const close = findArrayEnd(block, i)
  if (close < 0) return block.length
  const arrBody = block.slice(i + 1, close)
  let next = close + 1
  const tjOp = /^\s*TJ\b/.exec(block.slice(next))
  if (tjOp) next += tjOp[0].length
  if (state.actualTextDepth === 0) {
    decodeTjArray(arrBody, activeCMap, state)
  } else {
    const tmp = freshTextState(state.budget)
    decodeTjArray(arrBody, activeCMap, tmp)
    for (const part of tmp.blockParts) state.actualTextFallbackParts.push(part)
  }
  state.numStack.length = 0
  return next
}

function freshTextState(budget: ParseBudget): PdfTextState {
  return {
    blockParts: [],
    numStack: [],
    budget,
    lastTmX: null,
    lastTmY: null,
    fontSize: 12,
    lastRunFontSize: 12,
    lastRunWidth: 0,
    actualTextDepth: 0,
    actualTextFallbackParts: [],
  }
}

function skipNonTextToken(content: string, i: number): number {
  const ch = content[i]
  if (ch === '(') return readBalancedLiteral(content, i).end
  if (ch === '<' && content[i + 1] === '<') return readBalancedDict(content, i).end
  if (ch === '<') {
    const close = content.indexOf('>', i + 1)
    return close < 0 ? content.length : close + 1
  }
  if (ch === '[') {
    const close = findArrayEnd(content, i)
    return close < 0 ? content.length : close + 1
  }
  if (ch === '/') {
    const nameMatch = /^\/[A-Za-z0-9_+.-]+/.exec(content.slice(i))
    return i + (nameMatch ? nameMatch[0].length : 1)
  }
  return i + 1
}

function consumeInTextSlash(
  content: string,
  i: number,
  fontCMaps: ReadonlyMap<string, FontCMap>,
  state: PdfTextState,
): { nextIndex: number; updatedCMap?: FontCMap | null | undefined } {
  const tf = /^\/([A-Za-z0-9_+.-]+)\s+(-?(?:\d+\.?\d*|\.\d+))\s+Tf\b/.exec(content.slice(i))
  if (tf?.[1] && tf[2]) {
    const updatedCMap = fontCMaps.get(tf[1]) ?? null
    const size = Number.parseFloat(tf[2])
    if (Number.isFinite(size) && size > 0) state.fontSize = size
    state.numStack.length = 0
    return { nextIndex: i + tf[0].length, updatedCMap }
  }
  const nameMatch = /^\/[A-Za-z0-9_+.-]+/.exec(content.slice(i))
  return { nextIndex: i + (nameMatch ? nameMatch[0].length : 1) }
}

function consumeInlineDictBdc(content: string, i: number, state: PdfTextState): number {
  const dict = readBalancedDict(content, i)
  let next = dict.end
  state.numStack.length = 0
  const bdc = /^\s*BDC\b/.exec(content.slice(next))
  if (bdc) {
    next += bdc[0].length
    if (state.actualTextDepth > 0) {
      state.actualTextDepth += 1
    } else {
      const actual = decodeActualTextFromDict(dict.text, state.budget)
      if (actual) {
        appendEmittedText(state, actual)
        state.actualTextDepth = 1
        state.actualTextFallbackParts.length = 0
      }
    }
  }
  return next
}

function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<string, FontCMap>, budget: ParseBudget): string {
  const chunks: string[] = []
  let activeCMap: FontCMap | null = null
  let inText = false
  let state = freshTextState(budget)
  let i = 0
  while (i < content.length) {
    const ch = content[i]
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { i += 1; continue }
    budget.chargeSteps()
    if (ch === '%') {
      const nl = content.indexOf('\n', i)
      i = nl < 0 ? content.length : nl + 1
      continue
    }
    if (!inText) {
      if (ch === '(' || ch === '<' || ch === '[' || ch === '/') {
        i = skipNonTextToken(content, i)
        continue
      }
      const bt = /^BT(?=$|[\s/%<(\[])/.exec(content.slice(i))
      if (bt) {
        inText = true
        state = freshTextState(budget)
        i += 2
        continue
      }
      const tok = /^[A-Za-z0-9*'.+-]+/.exec(content.slice(i))
      i += tok ? tok[0].length : 1
      continue
    }
    if (ch === '<' && content[i + 1] === '<') {
      i = consumeInlineDictBdc(content, i, state)
      continue
    }
    if (ch === '/') {
      const slash = consumeInTextSlash(content, i, fontCMaps, state)
      if (slash.updatedCMap !== undefined) activeCMap = slash.updatedCMap
      i = slash.nextIndex
      continue
    }
    if (ch === '(' || ch === '<' || ch === '[') {
      i = consumeTextOperand(content, i, state, activeCMap)
      continue
    }
    const numToken = /^-?(?:\d+\.?\d*|\.\d+)(?=[\s/\[\]()<>]|$)/.exec(content.slice(i))
    if (numToken) {
      state.numStack.push(Number.parseFloat(numToken[0]))
      if (state.numStack.length > 6) state.numStack.shift()
      i += numToken[0].length
      continue
    }
    const opToken = /^(?:T\*|Td|TD|Tm|EMC|BDC|BMC|ET|[A-Za-z*']+)/.exec(content.slice(i))
    if (opToken) {
      i += opToken[0].length
      if (opToken[0] === 'ET') {
        if (state.actualTextDepth > 0 && state.actualTextFallbackParts.length > 0) {
          for (const part of state.actualTextFallbackParts) state.blockParts.push(part)
          state.actualTextFallbackParts.length = 0
        }
        const joined = state.blockParts.join('').trim()
        if (joined) chunks.push(joined)
        inText = false
        continue
      }
      applyTextOperator(opToken[0], state)
      continue
    }
    i += 1
  }
  return chunks.join('\n')
}

function cleanExtractedText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function extractStreamWithForms(
  raw: string,
  cmaps: ReadonlyMap<string, FontCMap>,
  xobjects: ReadonlyMap<string, number>,
  objects: ReadonlyMap<number, PdfObject>,
  cmapIndex: {
    byObjId: ReadonlyMap<number, FontCMap>
    cmapByStreamId: ReadonlyMap<number, FontCMap>
    byFontName: ReadonlyMap<string, FontCMap>
  },
  budget: ParseBudget,
  seenFormIds: Set<number>,
  activeForms: Set<number>,
  formExpansions: { count: number },
  depth = 0,
): { texts: string[]; sawImage: boolean } {
  budget.chargeSteps()
  const texts: string[] = []
  let sawImage = hasInlineImageOperator(raw)
  if (/\bBT\b/.test(raw)) {
    const extracted = extractTextFromContentStream(raw, cmaps, budget)
    if (extracted) texts.push(extracted)
  }
  if (depth >= 8) return { texts, sawImage }
  const seenTargetsInStream = new Set<number>()
  for (const name of invokedXObjectNames(raw)) {
    budget.chargeSteps()
    const targetId = xobjects.get(name)
    if (targetId === undefined || seenTargetsInStream.has(targetId)) continue
    seenTargetsInStream.add(targetId)
    const target = objects.get(targetId)
    if (!target) continue
    if (/\/Subtype\s*\/Image\b/.test(target.dict)) {
      sawImage = true
      continue
    }
    if (!/\/Subtype\s*\/Form\b/.test(target.dict) || !target.stream || activeForms.has(targetId)) continue
    formExpansions.count += 1
    if (formExpansions.count > MAX_PDF_FORM_EXPANSIONS) {
      throw Object.assign(new Error('PDF form XObject expansion exceeds limit'), { code: 'corrupt_pdf' })
    }
    seenFormIds.add(targetId)
    activeForms.add(targetId)
    try {
      const formFonts = new Map(cmaps)
      const formFontDict = extractResourcesFontDict(target.dict, objects)
      if (formFontDict) parseFontDictIntoMap(formFontDict, formFonts, cmapIndex.byObjId, cmapIndex.cmapByStreamId)
      const formXObjects = new Map(xobjects)
      const formXObjDict = extractResourcesSubDict(target.dict, 'XObject', objects)
      if (formXObjDict) parseXObjectDictIntoMap(formXObjDict, formXObjects)
      const nested = extractStreamWithForms(
        target.stream.toString('latin1'),
        formFonts.size > 0 ? formFonts : cmapIndex.byFontName,
        formXObjects,
        objects,
        cmapIndex,
        budget,
        seenFormIds,
        activeForms,
        formExpansions,
        depth + 1,
      )
      texts.push(...nested.texts)
      if (nested.sawImage) sawImage = true
    } finally {
      activeForms.delete(targetId)
    }
  }
  return { texts, sawImage }
}

/**
 * Pure-Node PDF text-layer extractor with `/Pages /Kids` ordering, `/Subtype /Form`
 * XObject expansion, encrypted/scanned detection, and `imageOnlyPages` signals.
 * @param buf - Raw PDF file bytes.
 * @returns Structured extraction result distinguishing readable, scanned, and encrypted PDFs.
 */
export function extractPdfText(buf: Buffer): PdfExtractionResult {
  if (!Buffer.isBuffer(buf) || !buf.subarray(0, 1024).toString('latin1').includes('%PDF-')) {
    throw Object.assign(new Error('file is not a valid PDF document'), { code: 'corrupt_pdf' })
  }
  const latin = buf.toString('latin1')
  const budget = newPdfBudget()
  const { objects, streamRanges } = parsePdfObjects(buf, budget)
  if (hasEncryptedTrailerOrDict(latin, objects, streamRanges, budget)) {
    return { status: 'encrypted_pdf', text: '', pageCount: 0, charCount: 0 }
  }
  const fallbackPageObjs = [...objects.values()].filter(obj => /\/Type\s*\/Page\b(?!s)/.test(obj.dict))
  const { pages: pageObjs, pageOrderApprox } = resolveOrderedPdfPages(latin, objects, fallbackPageObjs, streamRanges)
  const pageCount = Math.max(1, pageObjs.length, fallbackPageObjs.length, (latin.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length)
  const cmapIndex = buildFontCMapIndex(objects, budget)
  const { byObjId, cmapByStreamId, byFontName } = cmapIndex
  const toUnicodeStreamIds = new Set<number>(cmapByStreamId.keys())
  for (const obj of objects.values()) {
    const toUni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(obj.dict)
    if (toUni?.[1]) toUnicodeStreamIds.add(Number.parseInt(toUni[1], 10))
  }
  const pageContentIds = new Set<number>()
  for (const page of pageObjs) {
    for (const cid of resolvePageContentIds(page.dict, objects)) pageContentIds.add(cid)
  }

  const pieces: string[] = []
  const visitedGlobalStreams = new Set<number>()
  const seenFormIds = new Set<number>()
  const formExpansions = { count: 0 }
  const imageOnlyPages: number[] = []

  const extractOrphanStream = (obj: PdfObject | undefined): void => {
    if (!obj?.stream) return
    if (toUnicodeStreamIds.has(obj.id) && !pageContentIds.has(obj.id)) return
    const raw = obj.stream.toString('latin1')
    if (!pageContentIds.has(obj.id) && /\b(?:begincmap|beginbfchar|beginbfrange)\b/.test(raw) && !/\bBT\b/.test(raw)) return
    if (!/\bBT\b/.test(raw)) return
    const extracted = extractTextFromContentStream(raw, byFontName, budget)
    if (extracted) pieces.push(extracted)
  }

  for (const [pageIdx, page] of pageObjs.entries()) {
    const contentIds = resolvePageContentIds(page.dict, objects)
    const { pageMap, hasFontResources } = resolvePageFontCMaps(page.dict, objects, byObjId, cmapByStreamId)
    const effectiveCMaps = hasFontResources ? pageMap : byFontName
    const xobjects = resolvePageXObjects(page.dict, objects)
    const pageTexts: string[] = []
    const pageVisitedStreams = new Set<number>()
    let pageSawImage = false
    for (const cid of contentIds) {
      if (pageVisitedStreams.has(cid)) continue
      pageVisitedStreams.add(cid)
      visitedGlobalStreams.add(cid)
      const obj = objects.get(cid)
      if (!obj?.stream) continue
      const streamRes = extractStreamWithForms(
        obj.stream.toString('latin1'),
        effectiveCMaps,
        xobjects,
        objects,
        cmapIndex,
        budget,
        seenFormIds,
        new Set<number>(),
        formExpansions,
      )
      pageTexts.push(...streamRes.texts)
      if (streamRes.sawImage) pageSawImage = true
    }
    const cleanedPageText = cleanExtractedText(pageTexts.join('\n'))
    if (cleanedPageText.replace(/\s+/g, '').length > 0) {
      pieces.push(...pageTexts)
    } else if (pageSawImage) {
      imageOnlyPages.push(pageIdx + 1)
    }
  }
  for (const obj of objects.values()) {
    if (visitedGlobalStreams.has(obj.id) || seenFormIds.has(obj.id)) continue
    extractOrphanStream(obj)
  }
  const text = cleanExtractedText(pieces.join('\n\n'))
  const nonWs = text.replace(/\s+/g, '').length
  if (nonWs === 0) {
    return { status: 'scanned_pdf', text, pageCount, charCount: nonWs }
  }
  const signals = compactIngestSignals({
    imageOnlyPages,
    pageOrderApprox: pageOrderApprox || undefined,
  })
  return { status: 'ok', text, pageCount, charCount: nonWs, ...(signals ? { signals } : {}) }
}
