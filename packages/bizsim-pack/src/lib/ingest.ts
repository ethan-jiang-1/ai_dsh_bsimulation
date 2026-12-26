import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import {
  ensurePrivateDir,
  listDirEntries,
  lstatOrNull,
  readKernelBytes,
  readKernelText,
  removeDirIfEmpty,
  removePathForce,
  renameKernelPath,
  statOrNull,
  writeKernelFileAtomic,
} from './case-ops.ts'
import { canonicalPath, dshHomeRoots, insidePath, packRoot } from './paths.ts'
import { assertWorkspace, runSetDir } from './workspace.ts'
import { ensureRunsDir } from './case-create.ts'
import { parseJsonObject } from './read.ts'
import {
  compactIngestSignals,
  deriveIngestFileNotices,
  validateIngestManifestShape,
  type IngestFileRecord,
  type IngestFileSignals,
  type IngestResult,
  type IngestSummary,
} from '../shared/ingest-contract.ts'
import { extractDocxResult, extractPptxMarkdown, extractXlsxMarkdown } from './ingest-ooxml.ts'
import { extractPdfText } from './ingest-pdf.ts'
import { errorCodeOf } from './value.ts'

export type { IngestFileRecord, IngestFileSignals, IngestResult, IngestSummary }

export const STANDALONE_EXTENSIONS = new Set(['.md', '.markdown', '.txt', '.docx', '.pptx', '.pdf'])
const EXCEL_EXTENSIONS = new Set(['.xlsx', '.xls', '.xlsm', '.xlsb', '.csv', '.tsv'])
const LEGACY_OFFICE_EXTENSIONS = new Set(['.doc', '.ppt'])
const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', '.git', 'node_modules', '__MACOSX'])
const UTF8_STRICT = new TextDecoder('utf-8', { fatal: true })
const MAX_DIR_DEPTH = 8

export interface IngestLimits {
  readonly maxFiles: number
  readonly maxFileBytes: number
  readonly maxTotalBytes: number
  readonly maxAssembledChars: number
}

export const INGEST_LIMITS: IngestLimits = {
  maxFiles: 30,
  maxFileBytes: 20 * 1024 * 1024,
  maxTotalBytes: 50 * 1024 * 1024,
  maxAssembledChars: 400_000,
}

export interface IngestError extends Error {
  readonly code: string
  readonly details?: unknown
}

function ingestError(code: string, message: string, details?: unknown): IngestError {
  return Object.assign(new Error(message), { code, ...(details !== undefined ? { details } : {}) })
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex')
}

function hasBinaryMagic(buf: Buffer): boolean {
  if (buf.includes(0x00)) return true
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return true // ZIP/OOXML
  if (buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return true
  if (buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return true // OLE2
  return false
}

/**
 * Fail-closed UTF-8 text guard shared by `bsim init --bp` and `ingest`.
 * Refuses binary/ZIP/PDF/OLE/NUL-bearing files before they can pollute `input/BP.md`.
 */
export function assertSafeTextBpBuffer(buf: unknown, label = 'BP'): string {
  if (!Buffer.isBuffer(buf)) throw ingestError('binary_bp', `${label} is not a readable byte buffer`)
  if (hasBinaryMagic(buf)) {
    throw ingestError(
      'binary_bp',
      `${label} appears to be a binary document (Word/PDF/PPT or binary data); `
        + 'run "bsim ingest <file> --workspace <dir>" first and pass --inbox to bsim init',
    )
  }
  let text: string
  try {
    text = UTF8_STRICT.decode(buf)
  } catch {
    throw ingestError(
      'binary_bp',
      `${label} is not valid UTF-8 text; run "bsim ingest <file> --workspace <dir>" first or save as UTF-8 Markdown/text`,
    )
  }
  if (text.trim().length === 0) throw ingestError('empty_bp', `${label} is empty; provide a readable business plan document`)
  return text
}

function sensitiveSourceRoots(home: string | undefined): { readonly label: string; readonly path: string }[] {
  const userHome = os.homedir()
  const roots = [
    { label: 'pack root', path: packRoot() },
    { label: 'SSH credentials directory', path: path.join(userHome, '.ssh') },
    { label: 'AWS credentials directory', path: path.join(userHome, '.aws') },
    { label: 'GnuPG directory', path: path.join(userHome, '.gnupg') },
  ]
  const dshRoots = [...dshHomeRoots()]
  if (typeof home === 'string' && home.trim() !== '') dshRoots.push(path.resolve(home))
  for (const dshRoot of dshRoots) roots.push({ label: 'DSH home', path: dshRoot })
  return roots
}

function isAllowedAttachmentSubpath(canonicalTarget: string, home: string | undefined): boolean {
  const dshRoots = [...dshHomeRoots()]
  if (typeof home === 'string' && home.trim() !== '') dshRoots.push(path.resolve(home))
  return dshRoots.some((dshRoot) => {
    const attRoot = path.join(dshRoot, 'attachments')
    const attStat = lstatOrNull(attRoot)
    if (!attStat || attStat.isSymbolicLink() || !attStat.isDirectory()) return false
    return insidePath(attRoot, canonicalTarget)
  })
}

interface SafeSourceRoot {
  readonly resolved: string
  readonly canonical: string
  readonly isDir: boolean
  readonly isFile: boolean
}

function assertSafeSourceRoot(
  rawSource: unknown,
  { workspace, home }: { readonly workspace: string; readonly home: string | undefined },
): SafeSourceRoot {
  if (typeof rawSource !== 'string' || rawSource.trim() === '' || rawSource.includes('\0')) {
    throw ingestError('invalid_source_path', 'source path must be a non-empty string')
  }
  const resolved = path.resolve(rawSource.trim())
  const label = path.basename(resolved) || 'source'
  const lstat = lstatOrNull(resolved)
  if (!lstat) throw ingestError('source_not_found', `source path not found: ${label}`)
  const canonical = canonicalPath(resolved)
  if (path.dirname(canonical) === canonical) {
    throw ingestError('sensitive_source_path', 'cannot ingest the filesystem root; choose a document or project folder')
  }
  const stat = statOrNull(canonical)
  if (!stat) throw ingestError('source_not_found', `source target is unreadable or a dangling symlink: ${label}`)
  if (!stat.isFile() && !stat.isDirectory()) throw ingestError('invalid_source_path', 'source path must be a regular file or directory')
  // Allow single files inside `<DSH_HOME>/attachments/` (uploaded via DSH native ComposerAttachments),
  // while refusing all other DSH home / credential / pack paths.
  const allowDshAttachment = stat.isFile() && !lstat.isSymbolicLink() && isAllowedAttachmentSubpath(canonical, home)
  if (!allowDshAttachment) {
    for (const root of sensitiveSourceRoots(home)) {
      if (insidePath(root.path, canonical) || insidePath(canonical, root.path)) {
        throw ingestError('sensitive_source_path', `refusing to ingest protected path (${root.label})`)
      }
    }
  }
  if (stat.isDirectory() && insidePath(canonical, workspace)) {
    throw ingestError('source_contains_workspace', 'source directory contains the target workspace; choose a specific materials folder')
  }
  const runsDir = runSetDir(workspace)
  if (insidePath(runsDir, canonical)) {
    throw ingestError('source_inside_run_set', 'source path is inside the workspace runs directory; choose an external file or materials folder')
  }
  return { resolved, canonical, isDir: stat.isDirectory(), isFile: stat.isFile() }
}

function sanitizeStem(name: string): string {
  const stem = path.basename(name, path.extname(name))
    .replace(/[^A-Za-z0-9\u4e00-\u9fff._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return stem || 'document'
}

interface ExtensionClass {
  readonly kind: 'supported' | 'excel' | 'legacy_office' | 'unsupported'
  readonly ext: string
}

function classifyExtension(ext: string): ExtensionClass {
  const lower = ext.toLowerCase()
  if (STANDALONE_EXTENSIONS.has(lower)) return { kind: 'supported', ext: lower }
  if (EXCEL_EXTENSIONS.has(lower)) return { kind: 'excel', ext: lower }
  if (LEGACY_OFFICE_EXTENSIONS.has(lower)) return { kind: 'legacy_office', ext: lower }
  return { kind: 'unsupported', ext: lower }
}

interface ConversionMeta {
  readonly pageCount?: number
  readonly charCount?: number
  readonly slideCount?: number
  readonly sheetCount?: number
  readonly truncated?: boolean
  readonly rawOnly?: boolean
  readonly signals?: IngestFileSignals | undefined
}

interface ConversionResult {
  readonly status: 'converted' | 'raw_only' | 'empty_document' | 'scanned_pdf' | 'encrypted_pdf'
  readonly format: string
  readonly markdown: string
  readonly meta: ConversionMeta
}

function convertSupportedBuffer(buf: Buffer, ext: string, relPath: string): ConversionResult {
  if (ext === '.md' || ext === '.markdown' || ext === '.txt') {
    const text = assertSafeTextBpBuffer(buf, relPath)
    return { status: 'converted', format: ext.slice(1), markdown: `${text.trim()}\n`, meta: {} }
  }
  if (ext === '.docx') {
    const { markdown, signals } = extractDocxResult(buf)
    return markdown.trim().length === 0
      ? { status: 'empty_document', format: 'docx', markdown: '', meta: { ...(signals ? { signals } : {}) } }
      : { status: 'converted', format: 'docx', markdown, meta: { ...(signals ? { signals } : {}) } }
  }
  if (ext === '.pptx') {
    const { markdown, slideCount, signals } = extractPptxMarkdown(buf)
    const meta: ConversionMeta = { slideCount, ...(signals ? { signals } : {}) }
    return markdown.trim().length === 0
      ? { status: 'empty_document', format: 'pptx', markdown: '', meta }
      : { status: 'converted', format: 'pptx', markdown, meta }
  }
  if (ext === '.pdf') {
    const pdf = extractPdfText(buf)
    if (pdf.status === 'scanned_pdf') {
      return { status: 'scanned_pdf', format: 'pdf', markdown: '', meta: { pageCount: pdf.pageCount, charCount: pdf.charCount } }
    }
    if (pdf.status === 'encrypted_pdf') return { status: 'encrypted_pdf', format: 'pdf', markdown: '', meta: {} }
    return {
      status: 'converted',
      format: 'pdf',
      markdown: pdf.text,
      meta: { pageCount: pdf.pageCount, charCount: pdf.charCount, ...(pdf.signals ? { signals: pdf.signals } : {}) },
    }
  }
  throw ingestError('unsupported_format', `unsupported file extension: ${ext}`)
}

const MAX_DELIMITED_ROWS = 200

function parseDelimitedTextRows(text: string, delim: string): { rows: string[][]; truncated: boolean } {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let truncated = false
  const pushRow = (): void => {
    row.push(field.trim())
    if (row.some(c => c !== '')) {
      if (rows.length < MAX_DELIMITED_ROWS) rows.push(row)
      else truncated = true
    }
    row = []
    field = ''
  }
  const clean = text.replace(/^\uFEFF/, '')
  const isTsv = delim === '\t'
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i] ?? ''
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"' && (field === '' || (!isTsv && field.trim() === ''))) {
      if (isTsv) {
        // Recover from an unclosed leading quote in TSV without swallowing the
        // remaining rows (BUG-1028), while allowing a legitimate quoted field
        // to span a newline: its closing quote is followed by delim or EOL.
        let closes = false
        for (let j = i + 1; j < clean.length; j += 1) {
          if (clean[j] !== '"') continue
          if (clean[j + 1] === '"') { j += 1; continue }
          const after = clean[j + 1]
          closes = after === undefined || after === delim || after === '\n' || after === '\r'
          break
        }
        if (!closes) {
          field += ch
          continue
        }
      }
      field = ''
      inQuotes = true
    } else if (ch === delim) {
      row.push(field.trim())
      field = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1
      pushRow()
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) pushRow()
  return { rows, truncated }
}

function escapeGfmCell(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('`', '\\`')
    .replaceAll('<!--', '&lt;!--')
    .replaceAll('-->', '--&gt;')
    .replace(/[\r\n]+/g, ' ')
}

function convertFolderSpreadsheetBuffer(buf: Buffer, ext: string, relPath: string): ConversionResult {
  if (ext === '.xlsx' || ext === '.xlsm') {
    const { markdown, sheetCount, truncated, signals } = extractXlsxMarkdown(buf)
    const meta: ConversionMeta = {
      sheetCount,
      ...(truncated ? { truncated: true } : {}),
      ...(signals ? { signals } : {}),
    }
    return markdown.trim().length === 0
      ? { status: 'empty_document', format: ext.slice(1), markdown: '', meta }
      : { status: 'converted', format: ext.slice(1), markdown, meta }
  }
  if (ext === '.csv' || ext === '.tsv') {
    const rawText = assertSafeTextBpBuffer(buf, relPath)
    const { rows, truncated } = parseDelimitedTextRows(rawText, ext === '.tsv' ? '\t' : ',')
    const headerRow = rows[0]
    if (!headerRow) return { status: 'empty_document', format: ext.slice(1), markdown: '', meta: {} }
    const width = Math.max(...rows.map(r => r.length))
    const pad = (r: readonly string[]): string[] => Array.from({ length: width }, (_, idx) => escapeGfmCell(r[idx] ?? '').trim())
    const lines = [
      `| ${pad(headerRow).join(' | ')} |`,
      `| ${Array.from({ length: width }, () => '---').join(' | ')} |`,
      ...rows.slice(1).map(r => `| ${pad(r).join(' | ')} |`),
    ]
    if (truncated) lines.push('', `> Truncated to first ${MAX_DELIMITED_ROWS} rows; supply remaining rows from the original file if needed.`)
    return {
      status: 'converted',
      format: ext.slice(1),
      markdown: `# ${path.basename(relPath)}\n\n${lines.join('\n')}\n`,
      meta: truncated ? { truncated: true } : {},
    }
  }
  // Binary spreadsheets (.xls, .xlsb) inside folders: keep raw copy in staging inbox & record raw_only (not converted).
  const note = `# Unparsed Binary Spreadsheet: ${relPath}\n\nLegacy binary spreadsheet (${ext}) could not be parsed automatically. Re-save as \`.xlsx\` or supply key figures in chat.\n`
  return { status: 'raw_only', format: ext.slice(1), markdown: note, meta: { rawOnly: true } }
}

interface DiscoveredEntry {
  readonly abs: string
  readonly rel: string
  readonly cls: ExtensionClass
}

function scanDirectoryEntries(rootDir: string, limits: IngestLimits): { discovered: DiscoveredEntry[]; skipped: IngestFileRecord[] } {
  const discovered: DiscoveredEntry[] = []
  const skipped: IngestFileRecord[] = []
  const maxEntriesVisited = Math.max(limits.maxFiles * 20, 500)
  let visited = 0
  let actionableCount = 0
  const walk = (dir: string, relPrefix: string, depth: number): void => {
    if (depth > MAX_DIR_DEPTH) throw ingestError('directory_too_deep', `folder nesting exceeds maximum depth (${MAX_DIR_DEPTH})`)
    const entries = listDirEntries(dir).sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (IGNORED_NAMES.has(entry.name) || entry.name.startsWith('.')) continue
      visited += 1
      if (visited > maxEntriesVisited) {
        throw ingestError(
          'file_limit_exceeded',
          `folder contains too many entries (limit ${limits.maxFiles} files); narrow the folder to core business materials`,
        )
      }
      const abs = path.join(dir, entry.name)
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name
      if (entry.isSymbolicLink()) {
        skipped.push({ relPath: rel, status: 'skipped', reason: 'symlink_skipped' })
        continue
      }
      if (entry.isDirectory()) {
        walk(abs, rel, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      const cls = classifyExtension(path.extname(entry.name))
      if (cls.kind === 'supported' || cls.kind === 'excel') {
        if (actionableCount >= limits.maxFiles) {
          throw ingestError(
            'file_limit_exceeded',
            `folder contains more than ${limits.maxFiles} files; narrow the folder to the core business materials`,
          )
        }
        actionableCount += 1
      }
      discovered.push({ abs, rel, cls })
    }
  }
  walk(rootDir, '', 0)
  return { discovered, skipped }
}

interface ConvertedItem extends IngestFileRecord {
  readonly format: string
  readonly extractedRel: string
  readonly markdown: string
}

function buildDirectoryBpMarkdown(
  includedFiles: readonly ConvertedItem[],
  warnings: readonly string[],
  maxChars: number,
): { markdown: string; bpTruncated: boolean; omittedFromBp: string[]; truncatedInBp: string[] } {
  const lines = [
    '# Business Plan & Project Materials (Ingested)',
    '',
    '> Assembled deterministically from imported project folder files inside this workspace.',
    '',
    '## Imported Files',
    '',
    '| # | Source File | Format | Status | Extracted Copy |',
    '|---|---|---|---|---|',
    ...includedFiles.map((f, idx) => `| ${idx + 1} | ${escapeGfmCell(f.relPath)} | ${f.format} | ${f.status} | \`input/materials/${f.extractedRel}\` |`),
    '',
  ]
  if (warnings.length > 0) {
    lines.push('## Warnings & Skipped Files', '')
    for (const w of warnings) lines.push(`- ${w}`)
    lines.push('')
  }
  let body = `${lines.join('\n')}\n`
  let bpTruncated = false
  const omittedFromBp: string[] = []
  const truncatedInBp: string[] = []
  for (let i = 0; i < includedFiles.length; i += 1) {
    const file = includedFiles[i]
    if (!file) continue
    const header = `---\n\n## Source: ${file.relPath}\n\n`
    const remaining = maxChars - body.length - header.length
    if (remaining <= 200) {
      bpTruncated = true
      for (const omitted of includedFiles.slice(i)) omittedFromBp.push(omitted.relPath)
      const note = '\n> [Truncated for summary budget; read remaining converted text under `input/materials/extracted/`]\n'
      if (body.length + note.length <= maxChars) body += note
      else if (note.length < maxChars) body = `${body.slice(0, maxChars - note.length).trimEnd()}${note}`
      break
    }
    const truncatedNote = `\n\n> [Truncated; see full text in \`input/materials/${file.extractedRel}\`]`
    // `content.trim()` drops the note's trailing blank and the piece appends two
    // newlines, so reserve that exact suffix before slicing (BUG-1167 review).
    const contentBudget = Math.max(0, remaining - 2)
    const fileTruncated = file.markdown.length > contentBudget
    const content = fileTruncated
      ? `${file.markdown.slice(0, Math.max(0, contentBudget - truncatedNote.length))}${truncatedNote}`
      : file.markdown
    if (fileTruncated) bpTruncated = true
    const piece = `${header}${content.trim()}\n\n`
    if (body.length + piece.length > maxChars) {
      bpTruncated = true
      for (const omitted of includedFiles.slice(i)) omittedFromBp.push(omitted.relPath)
      const note = '\n> [Truncated for summary budget; read remaining converted text under `input/materials/extracted/`]\n'
      if (body.length + note.length <= maxChars) body += note
      break
    }
    if (fileTruncated) truncatedInBp.push(file.relPath)
    body += piece
  }
  const out = `${body.trim()}\n`
  return {
    markdown: out.length <= maxChars ? out : out.slice(0, maxChars),
    bpTruncated,
    omittedFromBp,
    truncatedInBp,
  }
}

interface ProcessOutcome {
  readonly mode: 'file' | 'directory'
  readonly sourceName: string
  readonly files: IngestFileRecord[]
  readonly warnings: string[]
  readonly summary: IngestSummary
  readonly bpTruncated?: boolean | undefined
  readonly omittedFromBp?: string[] | undefined
}

function formatFileNoticeWarnings(relPath: string, file: IngestFileRecord): string[] {
  const out: string[] = []
  for (const code of file.notices ?? []) {
    if (code === 'pdf_image_pages') {
      out.push(`Image-only PDF pages without text layer in ${relPath}: ${(file.signals?.imageOnlyPages ?? []).join(', ')}`)
    } else if (code === 'pdf_page_order_approx') {
      out.push(`Approximate PDF page order used for ${relPath}`)
    } else if (code === 'pptx_embedded_images') {
      out.push(`Embedded images not OCR-read in ${relPath} (slides: ${(file.signals?.imageSlides ?? []).join(', ')})`)
    } else if (code === 'pptx_hidden_slides') {
      out.push(`Hidden slides skipped in ${relPath}: ${file.signals?.hiddenSlideCount ?? 0}`)
    } else if (code === 'docx_embedded_images') {
      out.push(`Embedded images not OCR-read in ${relPath}: ${file.signals?.imageCount ?? 0}`)
    } else if (code === 'xlsx_uncached_formulas') {
      out.push(`Uncached formula cells in ${relPath}: ${file.signals?.uncachedFormulaCount ?? 0}`)
    } else if (code === 'xlsx_hidden_sheets') {
      out.push(`Hidden worksheets skipped in ${relPath}: ${file.signals?.hiddenSheetCount ?? 0}`)
    } else if (code === 'spreadsheet_truncated') {
      out.push(`Spreadsheet truncated in ${relPath}`)
    } else if (code === 'raw_only_spreadsheet') {
      out.push(`Binary spreadsheet not parsed (${relPath}); re-save as .xlsx`)
    }
  }
  return out
}

function buildPublicFileRecord(
  relPath: string,
  buf: Buffer,
  rawName: string,
  extName: string,
  converted: ConversionResult,
): IngestFileRecord {
  const signals = compactIngestSignals(converted.meta.signals)
  const base: IngestFileRecord = {
    relPath,
    format: converted.format,
    status: converted.status,
    bytes: buf.length,
    sha256: sha256Buffer(buf),
    rawRel: `raw/${rawName}`,
    extractedRel: `extracted/${extName}`,
    ...(converted.meta.pageCount !== undefined ? { pageCount: converted.meta.pageCount } : {}),
    ...(converted.meta.charCount !== undefined ? { charCount: converted.meta.charCount } : {}),
    ...(converted.meta.slideCount !== undefined ? { slideCount: converted.meta.slideCount } : {}),
    ...(converted.meta.sheetCount !== undefined ? { sheetCount: converted.meta.sheetCount } : {}),
    ...(converted.meta.truncated === true ? { truncated: true } : {}),
    ...(converted.meta.rawOnly === true ? { rawOnly: true } : {}),
    ...(signals ? { signals } : {}),
  }
  const notices = deriveIngestFileNotices(base)
  return notices.length > 0 ? { ...base, notices } : base
}

function processSingleFile(source: SafeSourceRoot, inboxDir: string, limits: IngestLimits): ProcessOutcome {
  const relPath = path.basename(source.resolved)
  const cls = classifyExtension(path.extname(relPath))
  if (cls.kind === 'excel') {
    throw ingestError(
      'unsupported_standalone_excel',
      'Excel/spreadsheet files cannot serve as a standalone business plan; '
        + 'upload a Word/PDF/PPT/MD/TXT plan or import a project folder containing the plan alongside supporting materials',
    )
  }
  if (cls.kind === 'legacy_office') {
    throw ingestError('unsupported_legacy_office', `legacy binary Office format (${cls.ext}) is not supported; re-save as ${cls.ext}x or PDF first`)
  }
  if (cls.kind !== 'supported') {
    throw ingestError(
      'unsupported_format',
      `unsupported standalone BP format (${cls.ext || 'none'}); supported formats are .docx, .pdf, .pptx, .md, .txt`,
    )
  }
  const stat = statOrNull(source.canonical)
  if (!stat || stat.size > limits.maxFileBytes) {
    throw ingestError('file_too_large', `${relPath} exceeds maximum file size (${Math.round(limits.maxFileBytes / (1024 * 1024))} MB)`)
  }
  const buf = readKernelBytes(source.canonical)
  const converted = convertSupportedBuffer(buf, cls.ext, relPath)
  if (converted.status === 'scanned_pdf') {
    throw ingestError(
      'scanned_pdf',
      `${relPath} appears to be an image-only scanned PDF with no extractable text layer; export a selectable-text PDF or convert to Word/Markdown first`,
      converted.meta,
    )
  }
  if (converted.status === 'encrypted_pdf') {
    throw ingestError('encrypted_pdf', `${relPath} is password-protected or encrypted; remove encryption before importing`)
  }
  if (converted.status === 'empty_document') throw ingestError('empty_bp', `${relPath} produced no readable text content`)
  const rawName = `01-${sanitizeStem(relPath)}${cls.ext}`
  const extName = `01-${sanitizeStem(relPath)}.md`
  writeKernelFileAtomic(path.join(inboxDir, 'raw', rawName), buf, 0o644)
  writeKernelFileAtomic(path.join(inboxDir, 'extracted', extName), converted.markdown, 0o644)
  writeKernelFileAtomic(path.join(inboxDir, 'BP.md'), converted.markdown, 0o644)

  const fileRecord = buildPublicFileRecord(relPath, buf, rawName, extName, converted)
  const warnings = formatFileNoticeWarnings(relPath, fileRecord)
  return {
    mode: 'file',
    sourceName: relPath,
    files: [fileRecord],
    warnings,
    summary: { total: 1, converted: 1, rawOnly: 0, scannedPdf: 0, skipped: 0 },
  }
}

function processDirectory(source: SafeSourceRoot, inboxDir: string, limits: IngestLimits): ProcessOutcome {
  const { discovered, skipped } = scanDirectoryEntries(source.canonical, limits)
  const files: IngestFileRecord[] = [...skipped]
  const includedItems: ConvertedItem[] = []
  const warnings: string[] = []
  let totalBytes = 0
  let scannedCount = 0
  let convertedCount = 0
  let rawOnlyCount = 0
  let narrativeCount = 0
  let skippedCount = skipped.length
  let seq = 0

  for (const item of discovered) {
    const cls = item.cls
    if (cls.kind !== 'supported' && cls.kind !== 'excel') {
      skippedCount += 1
      const reason = cls.kind === 'legacy_office' ? 'unsupported_legacy_office' : 'unsupported_format'
      files.push({ relPath: item.rel, format: cls.ext.slice(1) || 'unknown', status: 'skipped', reason })
      warnings.push(`Skipped ${item.rel} (${reason})`)
      continue
    }
    const stat = statOrNull(item.abs)
    const size = stat?.size ?? 0
    if (size > limits.maxFileBytes) {
      throw ingestError('file_too_large', `${item.rel} exceeds maximum file size (${Math.round(limits.maxFileBytes / (1024 * 1024))} MB)`)
    }
    totalBytes += size
    if (totalBytes > limits.maxTotalBytes) {
      throw ingestError('total_size_exceeded', `folder total size exceeds limit (${Math.round(limits.maxTotalBytes / (1024 * 1024))} MB)`)
    }
    const buf = readKernelBytes(item.abs)
    let converted: ConversionResult
    try {
      converted = cls.kind === 'excel'
        ? convertFolderSpreadsheetBuffer(buf, cls.ext, item.rel)
        : convertSupportedBuffer(buf, cls.ext, item.rel)
    } catch (error) {
      skippedCount += 1
      const reason = errorCodeOf(error) ?? 'convert_error'
      files.push({ relPath: item.rel, format: cls.ext.slice(1), status: 'skipped', reason })
      warnings.push(`Skipped ${item.rel} (${reason})`)
      continue
    }
    if (converted.status === 'scanned_pdf') {
      scannedCount += 1
      const scannedRecord: IngestFileRecord = {
        relPath: item.rel,
        format: 'pdf',
        status: 'scanned_pdf',
        reason: 'scanned_pdf',
        bytes: buf.length,
        sha256: sha256Buffer(buf),
        ...(converted.meta.pageCount !== undefined ? { pageCount: converted.meta.pageCount } : {}),
        ...(converted.meta.charCount !== undefined ? { charCount: converted.meta.charCount } : {}),
        notices: ['scanned_pdf'],
      }
      files.push(scannedRecord)
      warnings.push(`Scanned PDF without text layer: ${item.rel}`)
      continue
    }
    if (converted.status !== 'converted' && converted.status !== 'raw_only') {
      skippedCount += 1
      const skippedSignals = compactIngestSignals(converted.meta.signals)
      const skippedBase: IngestFileRecord = {
        relPath: item.rel,
        format: converted.format,
        status: 'skipped',
        reason: converted.status,
        ...(skippedSignals ? { signals: skippedSignals } : {}),
      }
      const skippedNotices = deriveIngestFileNotices(skippedBase)
      const skippedRecord: IngestFileRecord = skippedNotices.length > 0
        ? { ...skippedBase, notices: skippedNotices }
        : skippedBase
      files.push(skippedRecord)
      warnings.push(`Skipped ${item.rel} (${converted.status})`)
      warnings.push(...formatFileNoticeWarnings(item.rel, skippedRecord))
      continue
    }
    if (converted.status === 'raw_only') rawOnlyCount += 1
    else {
      convertedCount += 1
      if (cls.kind === 'supported') narrativeCount += 1
    }
    seq += 1
    const prefix = String(seq).padStart(2, '0')
    const stem = sanitizeStem(item.rel)
    const rawName = `${prefix}-${stem}${cls.ext}`
    const extName = `${prefix}-${stem}.md`
    writeKernelFileAtomic(path.join(inboxDir, 'raw', rawName), buf, 0o644)
    writeKernelFileAtomic(path.join(inboxDir, 'extracted', extName), converted.markdown, 0o644)
    const publicRecord = buildPublicFileRecord(item.rel, buf, rawName, extName, converted)
    warnings.push(...formatFileNoticeWarnings(item.rel, publicRecord))
    files.push(publicRecord)
    includedItems.push({
      ...publicRecord,
      format: converted.format,
      extractedRel: `extracted/${extName}`,
      markdown: converted.markdown,
    })
  }

  if (narrativeCount === 0) {
    if (scannedCount > 0) {
      throw ingestError(
        'all_scanned_pdf',
        'folder contains only scanned PDFs with no extractable text layer; run OCR or export text PDFs first',
        { files, warnings },
      )
    }
    throw ingestError(
      'no_readable_documents',
      'folder contains no readable business plan documents (.docx, .pdf, .pptx, .md, .txt)',
      { files, warnings },
    )
  }

  const assembled = buildDirectoryBpMarkdown(includedItems, warnings, limits.maxAssembledChars)
  if (assembled.truncatedInBp.length > 0) {
    const truncatedSet = new Set(assembled.truncatedInBp)
    for (let i = 0; i < files.length; i += 1) {
      const rec = files[i]
      if (!rec || !truncatedSet.has(rec.relPath)) continue
      const nextNotices = [...(rec.notices ?? [])]
      if (!nextNotices.includes('bp_assembled_truncated')) nextNotices.push('bp_assembled_truncated')
      files[i] = { ...rec, notices: nextNotices }
    }
    warnings.push(`BP.md summary budget reached; partially truncated files: ${assembled.truncatedInBp.join(', ')}`)
  }
  if (assembled.bpTruncated && assembled.omittedFromBp.length > 0) {
    warnings.push(`BP.md summary budget reached; omitted files: ${assembled.omittedFromBp.join(', ')}`)
  }
  writeKernelFileAtomic(path.join(inboxDir, 'BP.md'), assembled.markdown, 0o644)

  return {
    mode: 'directory',
    sourceName: path.basename(source.resolved),
    files,
    warnings,
    summary: {
      total: files.length,
      converted: convertedCount,
      rawOnly: rawOnlyCount,
      scannedPdf: scannedCount,
      skipped: skippedCount,
    },
    ...(assembled.bpTruncated ? { bpTruncated: true } : {}),
    ...(assembled.omittedFromBp.length > 0 ? { omittedFromBp: assembled.omittedFromBp } : {}),
  }
}

function dirPresent(dir: string): boolean {
  return Boolean(lstatOrNull(dir)?.isDirectory())
}

/**
 * Shared ingest kernel: safely copy & convert an external file or directory into
 * `<workspace>/runs/_inbox-<id>/` with zero residue on failure and relative-only metadata.
 */
export function ingestToInbox({
  workspace,
  sourcePath,
  home,
  limits = INGEST_LIMITS,
}: {
  readonly workspace: string
  readonly sourcePath: string
  readonly home?: string | undefined
  readonly limits?: Partial<IngestLimits> | undefined
}): IngestResult {
  const effectiveLimits: IngestLimits = { ...INGEST_LIMITS, ...limits }
  const validWorkspace = assertWorkspace(path.resolve(workspace), {
    packRoot: packRoot(),
    home: typeof home === 'string' && home.trim() !== '' ? path.resolve(home) : undefined,
  })
  const source = assertSafeSourceRoot(sourcePath, { workspace: validWorkspace, home })
  const runs = runSetDir(validWorkspace)
  const runsExistedBefore = dirPresent(runs)

  const inboxId = `_inbox-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
  const inboxDir = path.join(runs, inboxId)
  const stagingDir = path.join(runs, `.${inboxId}.staging`)
  let publishedInbox = false

  try {
    ensurePrivateDir(path.join(stagingDir, 'raw'), 0o700)
    ensurePrivateDir(path.join(stagingDir, 'extracted'), 0o700)

    const outcome = source.isDir
      ? processDirectory(source, stagingDir, effectiveLimits)
      : processSingleFile(source, stagingDir, effectiveLimits)

    const commonMeta = {
      mode: outcome.mode,
      sourceName: outcome.sourceName,
      summary: outcome.summary,
      warnings: outcome.warnings,
      files: outcome.files,
      ...(outcome.bpTruncated ? { bpTruncated: true } : {}),
      ...(outcome.omittedFromBp && outcome.omittedFromBp.length > 0 ? { omittedFromBp: outcome.omittedFromBp } : {}),
    }
    const manifest = { schema: 1, inboxId, createdAt: new Date().toISOString(), ...commonMeta }
    writeKernelFileAtomic(path.join(stagingDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 0o644)
    renameKernelPath(stagingDir, inboxDir)
    publishedInbox = true
    ensureRunsDir(validWorkspace)

    return {
      inboxId,
      inboxRel: `runs/${inboxId}`,
      manifestRel: `runs/${inboxId}/manifest.json`,
      bpRel: `runs/${inboxId}/BP.md`,
      ...commonMeta,
    }
  } catch (error) {
    removePathForce(stagingDir, { recursive: true })
    if (publishedInbox) removePathForce(inboxDir, { recursive: true })
    if (!runsExistedBefore) {
      try { removeDirIfEmpty(runs) } catch { /* Ignore if runs/ is non-empty or already removed. */ }
    }
    throw error
  }
}

/**
 * Validate that `inboxPath` is a real, symlink-free `_inbox-*` directory contained
 * inside `<workspace>/runs/` with valid `BP.md` and `manifest.json`.
 */
export function assertContainedInbox(workspace: string, inboxPath: unknown): string {
  if (typeof inboxPath !== 'string' || inboxPath.trim() === '' || inboxPath.includes('\0')) {
    throw ingestError('invalid_inbox', 'inbox path must be a non-empty string')
  }
  const runs = runSetDir(workspace)
  const resolved = path.isAbsolute(inboxPath) ? path.resolve(inboxPath) : path.resolve(workspace, inboxPath)
  const canonicalRuns = canonicalPath(runs)
  const lstat = lstatOrNull(resolved)
  if (!lstat) throw ingestError('inbox_not_found', `staged inbox not found: ${resolved}`)
  if (lstat.isSymbolicLink() || !lstat.isDirectory()) {
    throw ingestError('invalid_inbox', `inbox must be a real directory inside ${runs}`)
  }
  const canonicalInbox = canonicalPath(resolved)
  const parentDir = path.dirname(canonicalInbox)
  const baseName = path.basename(canonicalInbox)
  if (parentDir !== canonicalRuns || !/^_inbox-[A-Za-z0-9-]+$/.test(baseName)) {
    throw ingestError('invalid_inbox', `inbox must be a direct _inbox-* directory inside ${runs}`)
  }
  const verifyTreeNoSymlinks = (dir: string): void => {
    for (const entry of listDirEntries(dir)) {
      if (entry.isSymbolicLink()) throw ingestError('symlink_in_inbox', `refusing inbox containing symlink: ${entry.name}`)
      if (entry.isDirectory()) verifyTreeNoSymlinks(path.join(dir, entry.name))
    }
  }
  verifyTreeNoSymlinks(canonicalInbox)
  const bpFile = path.join(canonicalInbox, 'BP.md')
  const manifestFile = path.join(canonicalInbox, 'manifest.json')
  const bpStat = lstatOrNull(bpFile)
  const manifestStat = lstatOrNull(manifestFile)
  if (!bpStat || !manifestStat) throw ingestError('invalid_inbox', 'staged inbox is missing BP.md or manifest.json')
  if (!bpStat.isFile() || !manifestStat.isFile()) {
    throw ingestError('invalid_inbox', 'staged inbox BP.md and manifest.json must be regular files')
  }
  assertSafeTextBpBuffer(readKernelBytes(bpFile), 'BP.md')
  const parsedManifest = parseJsonObject(readKernelText(manifestFile), 'manifest.json')
  if (!parsedManifest.ok) {
    throw ingestError('invalid_inbox', `staged inbox manifest.json is invalid: ${parsedManifest.error.message || 'not a JSON object'}`)
  }
  const shapeErrors = validateIngestManifestShape(parsedManifest.value)
  if (shapeErrors.length > 0) {
    throw ingestError('invalid_inbox', `staged inbox manifest.json is invalid: ${shapeErrors.join('; ')}`)
  }
  return canonicalInbox
}
