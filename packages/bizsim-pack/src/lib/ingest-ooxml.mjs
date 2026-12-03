import path from 'node:path';
import { readZipEntries } from './ingest-zip.mjs';

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: '\'',
  nbsp: ' ',
};

export function decodeXmlEntities(text) {
  return String(text ?? '').replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    if (entity.charCodeAt(0) === 0x23) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return Object.hasOwn(NAMED_ENTITIES, entity) ? NAMED_ENTITIES[entity] : match;
  });
}

/**
 * @param {string} xml
 * @param {string} textTag
 * @param {string | null} [breakTag]
 */
function extractInlineText(xml, textTag, breakTag = null) {
  const tokenRe = breakTag
    ? new RegExp(`<${textTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${textTag}>|<${breakTag}(?:\\s[^>]*)?(?:\\/>|>[\\s\\S]*?<\\/${breakTag}>)|<w:tab(?:\\s[^>]*)?\\/>`, 'g')
    : new RegExp(`<${textTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${textTag}>`, 'g');
  const parts = [];
  for (const match of xml.matchAll(tokenRe)) {
    if (match[1] !== undefined) {
      parts.push(decodeXmlEntities(match[1]));
    } else if (match[0].startsWith('<w:tab')) {
      parts.push('\t');
    } else {
      parts.push('\n');
    }
  }
  return parts.join('').replace(/[ \t]+\n/g, '\n').trim();
}

function headingLevelOf(paragraphXml) {
  const styleMatch = /<w:pStyle\b[^>]*\bw:val=["']([^"']+)["']/.exec(paragraphXml);
  if (styleMatch) {
    const val = styleMatch[1].trim();
    const numMatch = /^(?:Heading|Title|标题|TOC)\s*([1-6])$/i.exec(val);
    if (numMatch) return Number.parseInt(numMatch[1], 10);
    if (/^Title$/i.test(val)) return 1;
  }
  const outlineMatch = /<w:outlineLvl\b[^>]*\bw:val=["']([0-5])["']/.exec(paragraphXml);
  if (outlineMatch) return Number.parseInt(outlineMatch[1], 10) + 1;
  return 0;
}

function renderGfmTable(rows) {
  if (rows.length === 0) return '';
  const width = Math.max(...rows.map((r) => r.length));
  if (width === 0) return '';
  const padRow = (row) => Array.from({ length: width }, (_, idx) => String(row[idx] ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim());
  const header = padRow(rows[0]);
  const sep = Array.from({ length: width }, () => '---');
  const body = rows.slice(1).map(padRow);
  return [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
}

function extractBalancedTags(xml, tagName) {
  const out = [];
  const re = new RegExp(`<(\\/?)${tagName}(?=[\\s/>])([^>]*)>`, 'g');
  let depth = 0;
  let start = -1;
  let match;
  while ((match = re.exec(xml))) {
    const isClose = match[1] === '/';
    const isSelfClose = !isClose && match[2].trimEnd().endsWith('/');
    if (isSelfClose) continue;
    if (!isClose) {
      if (depth === 0) start = match.index;
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        out.push(xml.slice(start, re.lastIndex));
        start = -1;
      }
    }
  }
  return out;
}

function extractTopLevelDocxBlocks(bodyXml) {
  const blocks = [];
  const re = /<(\/?)(w:tbl|w:p)(?=[\s/>])([^>]*)>/g;
  let tblDepth = 0;
  let pDepth = 0;
  let start = -1;
  let kind = null;
  let match;
  while ((match = re.exec(bodyXml))) {
    const isClose = match[1] === '/';
    const tag = match[2];
    const isSelfClose = !isClose && match[3].trimEnd().endsWith('/');
    if (isSelfClose) continue;
    if (tag === 'w:tbl') {
      if (!isClose) {
        if (tblDepth === 0 && pDepth === 0) {
          start = match.index;
          kind = 'tbl';
        }
        tblDepth += 1;
      } else if (tblDepth > 0) {
        tblDepth -= 1;
        if (tblDepth === 0 && kind === 'tbl' && start >= 0) {
          blocks.push({ kind: 'tbl', xml: bodyXml.slice(start, re.lastIndex) });
          start = -1;
          kind = null;
        }
      }
    } else if (tblDepth === 0) {
      if (!isClose) {
        if (pDepth === 0) {
          start = match.index;
          kind = 'p';
        }
        pDepth += 1;
      } else if (pDepth > 0) {
        pDepth -= 1;
        if (pDepth === 0 && kind === 'p' && start >= 0) {
          blocks.push({ kind: 'p', xml: bodyXml.slice(start, re.lastIndex) });
          start = -1;
          kind = null;
        }
      }
    }
  }
  return blocks;
}

function parseDocxTable(tableXml) {
  const innerStart = tableXml.indexOf('>');
  const innerEnd = tableXml.lastIndexOf('</w:tbl>');
  const inner = innerStart >= 0 && innerEnd > innerStart ? tableXml.slice(innerStart + 1, innerEnd) : tableXml;
  const rows = [];
  // Strip nested tables when scanning outer rows, while keeping nested table text inside their parent <w:tc>
  for (const rowXml of extractBalancedTags(inner, 'w:tr')) {
    const rowStart = rowXml.indexOf('>');
    const rowEnd = rowXml.lastIndexOf('</w:tr>');
    const rowInner = rowStart >= 0 && rowEnd > rowStart ? rowXml.slice(rowStart + 1, rowEnd) : rowXml;
    const cells = [];
    for (const cellXml of extractBalancedTags(rowInner, 'w:tc')) {
      const paras = [...cellXml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)]
        .map((p) => extractInlineText(p[1], 'w:t', 'w:br'))
        .filter(Boolean);
      cells.push(paras.join(' '));
    }
    if (cells.some((c) => c !== '')) rows.push(cells);
  }
  return renderGfmTable(rows);
}

/**
 * Extract Markdown (headings, paragraphs, and GFM tables) from a `.docx` buffer.
 * @param {Buffer} buf
 * @returns {string}
 */
export function extractDocxMarkdown(buf) {
  const entries = readZipEntries(buf);
  const docBuf = entries.get('word/document.xml');
  if (!docBuf) {
    throw Object.assign(new Error('DOCX archive is missing word/document.xml'), { code: 'corrupt_archive' });
  }
  const xml = docBuf.toString('utf8');
  const bodyMatch = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/.exec(xml);
  const body = bodyMatch ? bodyMatch[1] : xml;

  const blocks = [];
  for (const item of extractTopLevelDocxBlocks(body)) {
    if (item.kind === 'tbl') {
      const rendered = parseDocxTable(item.xml);
      if (rendered) blocks.push(rendered);
      continue;
    }
    const text = extractInlineText(item.xml, 'w:t', 'w:br');
    if (!text) continue;
    const level = headingLevelOf(item.xml);
    blocks.push(level > 0 ? `${'#'.repeat(level)} ${text.replace(/\s*\n\s*/g, ' ')}` : text);
  }
  return `${blocks.join('\n\n').trim()}\n`;
}

function parseRelsMap(xml) {
  const map = new Map();
  for (const match of String(xml ?? '').matchAll(/<Relationship\b([^>]+)\/?>/g)) {
    const attrs = match[1];
    const id = /\bId=["']([^"']+)["']/.exec(attrs)?.[1];
    const target = /\bTarget=["']([^"']+)["']/.exec(attrs)?.[1];
    const type = /\bType=["']([^"']+)["']/.exec(attrs)?.[1] ?? '';
    if (id && target) map.set(id, { target, type });
  }
  return map;
}

function resolveZipRelPath(baseDir, target) {
  if (target.startsWith('/')) return target.slice(1);
  return path.posix.normalize(path.posix.join(baseDir, target));
}

function orderedSlides(entries) {
  const presBuf = entries.get('ppt/presentation.xml');
  const relsBuf = entries.get('ppt/_rels/presentation.xml.rels');
  if (presBuf && relsBuf) {
    const rels = parseRelsMap(relsBuf.toString('utf8'));
    const ordered = [];
    for (const match of presBuf.toString('utf8').matchAll(/<p:sldId\b[^>]*\br:id=["']([^"']+)["']/g)) {
      const rel = rels.get(match[1]);
      if (!rel) continue;
      const target = resolveZipRelPath('ppt', rel.target);
      const slideBuf = entries.get(target);
      if (slideBuf) ordered.push({ path: target, buf: slideBuf });
    }
    if (ordered.length > 0) return ordered;
  }
  return [...entries.entries()]
    .filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort(([a], [b]) => Number.parseInt(a.match(/\d+/)?.[0] ?? '0', 10) - Number.parseInt(b.match(/\d+/)?.[0] ?? '0', 10))
    .map(([slidePath, buf]) => ({ path: slidePath, buf }));
}

function extractDrawingTable(tblXml) {
  const rows = [];
  for (const rowMatch of tblXml.matchAll(/<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/g)) {
    const cells = [];
    for (const cellMatch of rowMatch[1].matchAll(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g)) {
      const lines = [...cellMatch[1].matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)]
        .map((p) => extractInlineText(p[1], 'a:t', 'a:br'))
        .filter(Boolean);
      cells.push(lines.join(' '));
    }
    if (cells.some((c) => c !== '')) rows.push(cells);
  }
  return renderGfmTable(rows);
}

function extractSlideContent(slideXml) {
  const blocks = [];
  const withoutTables = slideXml.replace(/<a:tbl\b[^>]*>[\s\S]*?<\/a:tbl>/g, (tbl) => {
    const md = extractDrawingTable(tbl);
    if (md) blocks.push(md);
    return '';
  });
  const lines = [];
  for (const para of withoutTables.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
    const text = extractInlineText(para[1], 'a:t', 'a:br');
    if (text) lines.push(text);
  }
  const parts = [];
  if (lines.length > 0) parts.push(lines.join('\n\n'));
  parts.push(...blocks);
  return parts.join('\n\n').trim();
}

function extractSlideNotes(entries, slidePath) {
  const relPath = `ppt/slides/_rels/${path.posix.basename(slidePath)}.rels`;
  const relBuf = entries.get(relPath);
  if (!relBuf) return '';
  const rels = parseRelsMap(relBuf.toString('utf8'));
  for (const rel of rels.values()) {
    if (!rel.type.includes('notesSlide')) continue;
    const notesPath = resolveZipRelPath('ppt/slides', rel.target);
    const notesBuf = entries.get(notesPath);
    if (!notesBuf) continue;
    const lines = [...notesBuf.toString('utf8').matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)]
      .map((p) => extractInlineText(p[1], 'a:t', 'a:br'))
      .filter((line) => line && !/^\d+$/.test(line));
    if (lines.length > 0) return lines.join(' ');
  }
  return '';
}

/**
 * Extract Markdown from a `.pptx` buffer in true presentation slide order, with speaker notes.
 * @param {Buffer} buf
 * @returns {{ markdown: string, slideCount: number }}
 */
export function extractPptxMarkdown(buf) {
  const entries = readZipEntries(buf);
  const slides = orderedSlides(entries);
  if (slides.length === 0) {
    throw Object.assign(new Error('PPTX archive contains no readable slides'), { code: 'corrupt_archive' });
  }
  const sections = [];
  for (const [index, slide] of slides.entries()) {
    const xml = slide.buf.toString('utf8');
    const body = extractSlideContent(xml);
    const notes = extractSlideNotes(entries, slide.path);
    const parts = [`## Slide ${index + 1}`];
    if (body) parts.push(body);
    if (notes) parts.push(`> Speaker Notes: ${notes}`);
    sections.push(parts.join('\n\n'));
  }
  return {
    markdown: `${sections.join('\n\n').trim()}\n`,
    slideCount: slides.length,
  };
}
