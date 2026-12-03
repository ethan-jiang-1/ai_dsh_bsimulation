import zlib from 'node:zlib';

const MAX_PDF_STREAM_BYTES = 16 * 1024 * 1024;
const MAX_PDF_TOTAL_STREAM_BYTES = 64 * 1024 * 1024;
const MIN_TOTAL_CHARS = 40;
const MIN_CHARS_PER_PAGE = 20;

function decodeAsciiHex(data) {
  const hex = data.toString('latin1').replace(/[^0-9a-fA-F]/g, '');
  const even = hex.length % 2 === 1 ? `${hex}0` : hex;
  return Buffer.from(even, 'hex');
}

function decodeAscii85(data) {
  const src = data.toString('latin1').replace(/~>[\s\S]*$/, '').replace(/\s+/g, '');
  const out = [];
  let group = [];
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === 'z' && group.length === 0) {
      out.push(0, 0, 0, 0);
      continue;
    }
    const val = ch.charCodeAt(0) - 33;
    if (val < 0 || val > 84) continue;
    group.push(val);
    if (group.length === 5) {
      let n = 0;
      for (const v of group) n = n * 85 + v;
      out.push((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff);
      group = [];
    }
  }
  if (group.length > 1) {
    const count = group.length;
    while (group.length < 5) group.push(84);
    let n = 0;
    for (const v of group) n = n * 85 + v;
    const bytes = [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
    out.push(...bytes.slice(0, count - 1));
  }
  return Buffer.from(out);
}

function decompressStream(raw, dictStr) {
  const filters = [...dictStr.matchAll(/\/(FlateDecode|ASCIIHexDecode|ASCII85Decode)\b/g)].map((m) => m[1]);
  let data = raw;
  for (const filter of filters) {
    if (filter === 'ASCIIHexDecode') {
      data = decodeAsciiHex(data);
    } else if (filter === 'ASCII85Decode') {
      data = decodeAscii85(data);
    } else if (filter === 'FlateDecode') {
      try {
        data = zlib.inflateSync(data, { maxOutputLength: MAX_PDF_STREAM_BYTES });
      } catch {
        data = zlib.inflateRawSync(data, { maxOutputLength: MAX_PDF_STREAM_BYTES });
      }
    }
  }
  return data;
}

function parsePdfObjects(buf) {
  const latin = buf.toString('latin1');
  const objects = new Map();
  const objRe = /(\d+)\s+(\d+)\s+obj\b/g;
  let totalStreamBytes = 0;
  let match;
  while ((match = objRe.exec(latin))) {
    const id = Number.parseInt(match[1], 10);
    const start = match.index + match[0].length;
    const endIdx = latin.indexOf('endobj', start);
    if (endIdx < 0) break;
    const body = latin.slice(start, endIdx);
    const streamMatch = /stream\r?\n/.exec(body);
    let dict = body;
    let stream = null;
    if (streamMatch) {
      dict = body.slice(0, streamMatch.index);
      const streamStart = start + streamMatch.index + streamMatch[0].length;
      const endStreamRel = body.indexOf('endstream', streamMatch.index + streamMatch[0].length);
      if (endStreamRel > 0) {
        const lenMatch = /\/Length\s+(\d+)(?!\s+\d+\s+R)\b/.exec(dict);
        const declaredLen = lenMatch ? Number.parseInt(lenMatch[1], 10) : -1;
        let streamEnd = start + endStreamRel;
        if (declaredLen >= 0 && streamStart + declaredLen <= streamEnd) {
          streamEnd = streamStart + declaredLen;
        } else if (streamEnd > streamStart && buf[streamEnd - 1] === 0x0a) {
          streamEnd -= 1;
          if (streamEnd > streamStart && buf[streamEnd - 1] === 0x0d) streamEnd -= 1;
        } else if (streamEnd > streamStart && buf[streamEnd - 1] === 0x0d) {
          streamEnd -= 1;
        }
        try {
          const decoded = decompressStream(buf.subarray(streamStart, streamEnd), dict);
          totalStreamBytes += decoded.length;
          if (totalStreamBytes > MAX_PDF_TOTAL_STREAM_BYTES) {
            throw Object.assign(new Error('PDF decompressed content exceeds total size limit'), { code: 'corrupt_pdf' });
          }
          stream = decoded;
        } catch (error) {
          if (error?.code === 'corrupt_pdf') throw error;
          stream = null;
        }
      }
    }
    objects.set(id, { id, dict, stream });
    objRe.lastIndex = endIdx + 6;
  }
  unpackObjectStreams(objects);
  return objects;
}

function unpackObjectStreams(objects) {
  for (const obj of [...objects.values()]) {
    if (!obj.stream || !/\/Type\s*\/ObjStm\b/.test(obj.dict)) continue;
    const nMatch = /\/N\s+(\d+)/.exec(obj.dict);
    const firstMatch = /\/First\s+(\d+)/.exec(obj.dict);
    if (!nMatch || !firstMatch) continue;
    const count = Number.parseInt(nMatch[1], 10);
    const first = Number.parseInt(firstMatch[1], 10);
    if (!Number.isFinite(count) || !Number.isFinite(first) || first <= 0 || first > obj.stream.length) continue;
    const header = obj.stream.subarray(0, first).toString('latin1').trim().split(/\s+/);
    const entries = [];
    for (let k = 0; k < count && k * 2 + 1 < header.length; k += 1) {
      const id = Number.parseInt(header[k * 2], 10);
      const offset = Number.parseInt(header[k * 2 + 1], 10);
      if (Number.isFinite(id) && Number.isFinite(offset) && offset >= 0) {
        entries.push({ id, offset });
      }
    }
    for (let k = 0; k < entries.length; k += 1) {
      const start = first + entries[k].offset;
      const end = k + 1 < entries.length ? first + entries[k + 1].offset : obj.stream.length;
      if (start >= obj.stream.length || end <= start) continue;
      if (!objects.has(entries[k].id)) {
        objects.set(entries[k].id, {
          id: entries[k].id,
          dict: obj.stream.subarray(start, end).toString('latin1'),
          stream: null,
        });
      }
    }
  }
}

function hexToUtf16String(hex) {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 0) return '';
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  if (padded.length >= 4 && padded.length % 4 === 0) {
    const raw = Buffer.from(padded, 'hex');
    raw.swap16();
    return raw.toString('utf16le');
  }
  return Buffer.from(padded, 'hex').toString('latin1');
}

function parseToUnicodeCMap(text) {
  const map = new Map();
  const keyLengths = new Set();
  const record = (codeHex, targetHex) => {
    const key = codeHex.toUpperCase();
    keyLengths.add(key.length);
    map.set(key, hexToUtf16String(targetHex));
  };
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const pair of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      record(pair[1], pair[2]);
    }
  }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const line of block[1].split(/\r?\n/)) {
      const rangeDirect = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/.exec(line);
      if (rangeDirect) {
        const start = Number.parseInt(rangeDirect[1], 16);
        const end = Number.parseInt(rangeDirect[2], 16);
        let dst = Number.parseInt(rangeDirect[3], 16);
        const width = rangeDirect[1].length;
        const limit = Math.min(end, start + 4096);
        for (let code = start; code <= limit; code += 1, dst += 1) {
          record(code.toString(16).padStart(width, '0'), dst.toString(16).padStart(4, '0'));
        }
        continue;
      }
      const rangeArr = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([^\]]+)\]/.exec(line);
      if (rangeArr) {
        const start = Number.parseInt(rangeArr[1], 16);
        const width = rangeArr[1].length;
        const targets = [...rangeArr[3].matchAll(/<([0-9a-fA-F]+)>/g)].map((m) => m[1]);
        for (let i = 0; i < targets.length; i += 1) {
          record((start + i).toString(16).padStart(width, '0'), targets[i]);
        }
      }
    }
  }
  return map.size > 0 ? { map, keyLengths: [...keyLengths].sort((a, b) => b - a) } : null;
}

function buildFontCMapIndex(objects) {
  const byObjId = new Map();
  const byFontName = new Map();
  for (const obj of objects.values()) {
    const toUni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(obj.dict);
    if (!toUni) continue;
    const cmapObj = objects.get(Number.parseInt(toUni[1], 10));
    if (!cmapObj?.stream) continue;
    const parsed = parseToUnicodeCMap(cmapObj.stream.toString('latin1'));
    if (parsed) byObjId.set(obj.id, parsed);
  }
  for (const obj of objects.values()) {
    for (const ref of obj.dict.matchAll(/\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+\d+\s+R/g)) {
      const cmap = byObjId.get(Number.parseInt(ref[2], 10));
      if (cmap) byFontName.set(ref[1], cmap);
    }
  }
  return { byObjId, byFontName };
}

function readBalancedDict(src, startIdx) {
  let depth = 0;
  let i = startIdx;
  while (i < src.length) {
    if (src[i] === '(') {
      i = readBalancedLiteral(src, i).end;
      continue;
    }
    if (src[i] === '<' && src[i + 1] === '<') {
      depth += 1;
      i += 2;
      continue;
    }
    if (src[i] === '>' && src[i + 1] === '>') {
      depth -= 1;
      i += 2;
      if (depth === 0) return { text: src.slice(startIdx, i), end: i };
      continue;
    }
    i += 1;
  }
  return { text: src.slice(startIdx), end: src.length };
}

function resolvePageFontCMaps(pageDict, objects, byObjId) {
  let resText = pageDict;
  const resRef = /\/Resources\s+(\d+)\s+\d+\s+R/.exec(pageDict);
  if (resRef) {
    resText = objects.get(Number.parseInt(resRef[1], 10))?.dict ?? pageDict;
  } else {
    const inlineRes = /\/Resources\s*<</.exec(pageDict);
    if (inlineRes) {
      resText = readBalancedDict(pageDict, inlineRes.index + inlineRes[0].length - 2).text;
    }
  }
  let fontText = resText;
  const fontRef = /\/Font\s+(\d+)\s+\d+\s+R/.exec(resText);
  if (fontRef) {
    fontText = objects.get(Number.parseInt(fontRef[1], 10))?.dict ?? resText;
  } else {
    const inlineFont = /\/Font\s*<</.exec(resText);
    if (inlineFont) {
      fontText = readBalancedDict(resText, inlineFont.index + inlineFont[0].length - 2).text;
    }
  }
  const pageMap = new Map();
  for (const ref of fontText.matchAll(/\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+\d+\s+R/g)) {
    const cmap = byObjId.get(Number.parseInt(ref[2], 10));
    if (cmap) pageMap.set(ref[1], cmap);
  }
  return pageMap;
}

function resolvePageContentIds(pageDict) {
  const single = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(pageDict);
  if (single) return [Number.parseInt(single[1], 10)];
  const arr = /\/Contents\s*\[([^\]]+)\]/.exec(pageDict);
  if (arr) {
    return [...arr[1].matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number.parseInt(m[1], 10));
  }
  return [];
}

function decodeHexPayload(hexRaw, cmap) {
  const hex = hexRaw.replace(/\s+/g, '').toUpperCase();
  if (hex.length === 0) return '';
  if (cmap) {
    let out = '';
    let i = 0;
    while (i < hex.length) {
      let matched = false;
      for (const len of cmap.keyLengths) {
        const chunk = hex.slice(i, i + len);
        if (chunk.length === len && cmap.map.has(chunk)) {
          out += cmap.map.get(chunk);
          i += len;
          matched = true;
          break;
        }
      }
      if (!matched) i += 2;
    }
    return out;
  }
  if (hex.startsWith('FEFF') && hex.length % 4 === 0) {
    return hexToUtf16String(hex.slice(4));
  }
  const even = hex.length % 2 === 1 ? `${hex}0` : hex;
  return Buffer.from(even, 'hex').toString('latin1');
}

function decodeLiteralString(raw, cmap) {
  const bytes = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== '\\') {
      bytes.push(raw.charCodeAt(i) & 0xff);
      continue;
    }
    i += 1;
    if (i >= raw.length) break;
    const next = raw[i];
    if (next === 'n') bytes.push(0x0a);
    else if (next === 'r') bytes.push(0x0d);
    else if (next === 't') bytes.push(0x09);
    else if (next === 'b') bytes.push(0x08);
    else if (next === 'f') bytes.push(0x0c);
    else if (next === '\r' || next === '\n') {
      if (next === '\r' && raw[i + 1] === '\n') i += 1;
    } else if (/[0-7]/.test(next)) {
      let oct = next;
      if (/[0-7]/.test(raw[i + 1] ?? '')) { i += 1; oct += raw[i]; }
      if (/[0-7]/.test(raw[i + 1] ?? '')) { i += 1; oct += raw[i]; }
      bytes.push(Number.parseInt(oct, 8) & 0xff);
    } else {
      bytes.push(next.charCodeAt(0) & 0xff);
    }
  }
  if (cmap) {
    return decodeHexPayload(Buffer.from(bytes).toString('hex'), cmap);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return hexToUtf16String(Buffer.from(bytes.slice(2)).toString('hex'));
  }
  return Buffer.from(bytes).toString('latin1');
}

function readBalancedLiteral(src, startIdx) {
  let depth = 0;
  let i = startIdx + 1;
  let out = '';
  for (; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === '\\') {
      out += ch + (src[i + 1] ?? '');
      i += 1;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      if (depth === 0) return { text: out, end: i + 1 };
      depth -= 1;
    }
    out += ch;
  }
  return { text: out, end: src.length };
}

function decodeActualTextFromDict(dictText) {
  const hexMatch = /\/ActualText\s*<([0-9a-fA-F\s]+)>/.exec(dictText);
  if (hexMatch) return decodeHexPayload(hexMatch[1], null);
  const litMatch = /\/ActualText\s*\(/.exec(dictText);
  if (litMatch) {
    const lit = readBalancedLiteral(dictText, litMatch.index + litMatch[0].length - 1);
    return decodeLiteralString(lit.text, null);
  }
  return null;
}

function findArrayEnd(src, startIdx) {
  let i = startIdx + 1;
  while (i < src.length) {
    if (src[i] === '(') {
      i = readBalancedLiteral(src, i).end;
      continue;
    }
    if (src[i] === ']') return i;
    i += 1;
  }
  return -1;
}

function decodeTjArray(arrBody, activeCMap, blockParts) {
  let j = 0;
  while (j < arrBody.length) {
    if (arrBody[j] === '(') {
      const lit = readBalancedLiteral(arrBody, j);
      blockParts.push(decodeLiteralString(lit.text, activeCMap));
      j = lit.end;
    } else if (arrBody[j] === '<') {
      const hexEnd = arrBody.indexOf('>', j + 1);
      if (hexEnd < 0) break;
      blockParts.push(decodeHexPayload(arrBody.slice(j + 1, hexEnd), activeCMap));
      j = hexEnd + 1;
    } else {
      const num = /^-?\d+(?:\.\d+)?/.exec(arrBody.slice(j));
      if (num) {
        if (Number.parseFloat(num[0]) < -120) blockParts.push(' ');
        j += num[0].length;
      } else {
        j += 1;
      }
    }
  }
}

function applyTextOperator(op, state) {
  if (op === 'T*') {
    if (state.actualTextDepth === 0) state.blockParts.push('\n');
  } else if (op === 'Td' || op === 'TD') {
    const ty = state.numStack.length >= 2 ? state.numStack[state.numStack.length - 1] : 0;
    if (state.actualTextDepth === 0 && Math.abs(ty) > 0.5) state.blockParts.push('\n');
  } else if (op === 'Tm') {
    if (state.numStack.length >= 6) {
      const tmY = state.numStack[state.numStack.length - 1];
      if (state.actualTextDepth === 0 && state.lastTmY !== null && Math.abs(tmY - state.lastTmY) > 1) {
        state.blockParts.push('\n');
      }
      state.lastTmY = tmY;
    }
  } else if (op === 'BDC' || op === 'BMC') {
    if (state.actualTextDepth > 0) state.actualTextDepth += 1;
  } else if (op === 'EMC') {
    if (state.actualTextDepth > 0) state.actualTextDepth -= 1;
  }
  state.numStack.length = 0;
}

function consumeTextOperand(block, i, state, activeCMap) {
  const ch = block[i];
  if (ch === '(') {
    const lit = readBalancedLiteral(block, i);
    let next = lit.end;
    const op = /^\s*(Tj|'|")/.exec(block.slice(next));
    if (op) {
      next += op[0].length;
      if (state.actualTextDepth === 0) {
        if (op[1] === '\'' || op[1] === '"') state.blockParts.push('\n');
        state.blockParts.push(decodeLiteralString(lit.text, activeCMap));
      }
    }
    state.numStack.length = 0;
    return next;
  }
  if (ch === '<') {
    const close = block.indexOf('>', i + 1);
    if (close < 0) return block.length;
    const hex = block.slice(i + 1, close);
    let next = close + 1;
    const op = /^\s*(Tj|'|")/.exec(block.slice(next));
    if (op) {
      next += op[0].length;
      if (state.actualTextDepth === 0) {
        if (op[1] === '\'' || op[1] === '"') state.blockParts.push('\n');
        state.blockParts.push(decodeHexPayload(hex, activeCMap));
      }
    }
    state.numStack.length = 0;
    return next;
  }
  const close = findArrayEnd(block, i);
  if (close < 0) return block.length;
  const arrBody = block.slice(i + 1, close);
  let next = close + 1;
  const tjOp = /^\s*TJ\b/.exec(block.slice(next));
  if (tjOp) next += tjOp[0].length;
  if (state.actualTextDepth === 0) decodeTjArray(arrBody, activeCMap, state.blockParts);
  state.numStack.length = 0;
  return next;
}

function extractTextFromContentStream(content, fontCMaps) {
  const chunks = [];
  let activeCMap = null;
  for (const btMatch of content.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)) {
    const block = btMatch[1];
    let i = 0;
    /** @type {{ blockParts: string[], numStack: number[], lastTmY: number | null, actualTextDepth: number }} */
    const state = { blockParts: [], numStack: [], lastTmY: null, actualTextDepth: 0 };
    while (i < block.length) {
      const ch = block[i];
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { i += 1; continue; }
      if (ch === '<' && block[i + 1] === '<') {
        const dict = readBalancedDict(block, i);
        i = dict.end;
        state.numStack.length = 0;
        const bdc = /^\s*BDC\b/.exec(block.slice(i));
        if (bdc) {
          i += bdc[0].length;
          if (state.actualTextDepth > 0) {
            state.actualTextDepth += 1;
          } else {
            const actual = decodeActualTextFromDict(dict.text);
            if (actual) { state.blockParts.push(actual); state.actualTextDepth = 1; }
          }
        }
        continue;
      }
      if (ch === '/') {
        const tf = /^\/([A-Za-z0-9_+.-]+)\s+-?\d+(?:\.\d+)?\s+Tf\b/.exec(block.slice(i));
        if (tf) { activeCMap = fontCMaps.get(tf[1]) ?? null; i += tf[0].length; state.numStack.length = 0; continue; }
        const nameMatch = /^\/[A-Za-z0-9_+.-]+/.exec(block.slice(i));
        i += nameMatch ? nameMatch[0].length : 1;
        continue;
      }
      if (ch === '(' || ch === '<' || ch === '[') {
        i = consumeTextOperand(block, i, state, activeCMap);
        continue;
      }
      const numToken = /^-?(?:\d+\.?\d*|\.\d+)(?=[\s/\[\]()<>]|$)/.exec(block.slice(i));
      if (numToken) {
        state.numStack.push(Number.parseFloat(numToken[0]));
        if (state.numStack.length > 6) state.numStack.shift();
        i += numToken[0].length;
        continue;
      }
      const opToken = /^(?:T\*|Td|TD|Tm|EMC|BDC|BMC|[A-Za-z*']+)/.exec(block.slice(i));
      if (opToken) { i += opToken[0].length; applyTextOperator(opToken[0], state); continue; }
      i += 1;
    }
    const joined = state.blockParts.join('').trim();
    if (joined) chunks.push(joined);
  }
  return chunks.join('\n');
}

function cleanExtractedText(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Pure-Node PDF text-layer extractor with encrypted-PDF and scanned-PDF detection.
 * @param {Buffer} buf
 * @returns {{ status: 'ok' | 'scanned_pdf' | 'encrypted_pdf', text: string, pageCount: number, charCount: number }}
 */
export function extractPdfText(buf) {
  if (!Buffer.isBuffer(buf) || !buf.subarray(0, 1024).toString('latin1').includes('%PDF-')) {
    throw Object.assign(new Error('file is not a valid PDF document'), { code: 'corrupt_pdf' });
  }
  const latin = buf.toString('latin1');
  if (/\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(latin)) {
    return { status: 'encrypted_pdf', text: '', pageCount: 0, charCount: 0 };
  }
  const objects = parsePdfObjects(buf);
  const pageObjs = [...objects.values()].filter((obj) => /\/Type\s*\/Page\b(?!s)/.test(obj.dict));
  const pageCount = Math.max(1, pageObjs.length, (latin.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length);
  const { byObjId, byFontName } = buildFontCMapIndex(objects);

  const pieces = [];
  const visitedStreams = new Set();
  const extractStreamObj = (obj, cmaps) => {
    if (!obj?.stream) return;
    const raw = obj.stream.toString('latin1');
    if (raw.includes('begincmap') || raw.includes('beginbfchar')) return;
    if (!/\bBT\b/.test(raw)) return;
    const extracted = extractTextFromContentStream(raw, cmaps);
    if (extracted) pieces.push(extracted);
  };

  for (const page of pageObjs) {
    const contentIds = resolvePageContentIds(page.dict);
    if (contentIds.length === 0) continue;
    const pageCMaps = resolvePageFontCMaps(page.dict, objects, byObjId);
    const effectiveCMaps = pageCMaps.size > 0 ? pageCMaps : byFontName;
    for (const cid of contentIds) {
      if (visitedStreams.has(cid)) continue;
      visitedStreams.add(cid);
      extractStreamObj(objects.get(cid), effectiveCMaps);
    }
  }
  for (const obj of objects.values()) {
    if (visitedStreams.has(obj.id)) continue;
    extractStreamObj(obj, byFontName);
  }
  const text = cleanExtractedText(pieces.join('\n\n'));
  const nonWs = text.replace(/\s+/g, '').length;
  const threshold = Math.max(MIN_TOTAL_CHARS, pageCount * MIN_CHARS_PER_PAGE);
  if (nonWs < threshold) {
    return { status: 'scanned_pdf', text, pageCount, charCount: nonWs };
  }
  return { status: 'ok', text: `${text}\n`, pageCount, charCount: nonWs };
}
