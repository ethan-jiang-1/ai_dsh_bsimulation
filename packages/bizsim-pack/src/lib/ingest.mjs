import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canonicalPath, dshHomeRoots, insidePath, packRoot } from './paths.mjs';
import { assertWorkspace, runSetDir } from './workspace.mjs';
import { ensureRunsDir } from './case-create.mjs';
import { parseJsonObject } from './read.mjs';
import { extractDocxMarkdown, extractPptxMarkdown, extractXlsxMarkdown } from './ingest-ooxml.mjs';
import { extractPdfText } from './ingest-pdf.mjs';

export const STANDALONE_EXTENSIONS = new Set(['.md', '.markdown', '.txt', '.docx', '.pptx', '.pdf']);
const EXCEL_EXTENSIONS = new Set(['.xlsx', '.xls', '.xlsm', '.xlsb', '.csv', '.tsv']);
const LEGACY_OFFICE_EXTENSIONS = new Set(['.doc', '.ppt']);
const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', '.git', 'node_modules', '__MACOSX']);
const UTF8_STRICT = new TextDecoder('utf-8', { fatal: true });
const MAX_DIR_DEPTH = 8;

export const INGEST_LIMITS = {
  maxFiles: 30,
  maxFileBytes: 20 * 1024 * 1024,
  maxTotalBytes: 50 * 1024 * 1024,
  maxAssembledChars: 400_000,
};

/**
 * @param {string} code
 * @param {string} message
 * @param {unknown} [details]
 */
function ingestError(code, message, details = undefined) {
  /** @type {Error & { code: string, details?: unknown }} */
  const err = Object.assign(new Error(message), { code });
  if (details !== undefined) err.details = details;
  return err;
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function hasBinaryMagic(buf) {
  if (buf.includes(0x00)) return true;
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return true; // ZIP/OOXML
  if (buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return true;
  if (buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return true; // OLE2
  return false;
}

/**
 * Fail-closed UTF-8 text guard shared by `bsim init --bp` and `ingest`.
 * Refuses binary/ZIP/PDF/OLE/NUL-bearing files before they can pollute `input/BP.md`.
 */
export function assertSafeTextBpBuffer(buf, label = 'BP') {
  if (!Buffer.isBuffer(buf)) throw ingestError('binary_bp', `${label} is not a readable byte buffer`);
  if (hasBinaryMagic(buf)) {
    throw ingestError(
      'binary_bp',
      `${label} appears to be a binary document (Word/PDF/PPT or binary data); run "bsim ingest <file> --workspace <dir>" first and pass --inbox to bsim init`,
    );
  }
  let text;
  try {
    text = UTF8_STRICT.decode(buf);
  } catch {
    throw ingestError(
      'binary_bp',
      `${label} is not valid UTF-8 text; run "bsim ingest <file> --workspace <dir>" first or save as UTF-8 Markdown/text`,
    );
  }
  if (text.trim().length === 0) {
    throw ingestError('empty_bp', `${label} is empty; provide a readable business plan document`);
  }
  return text;
}

function sensitiveSourceRoots(home) {
  const userHome = os.homedir();
  const roots = [
    { label: 'pack root', path: packRoot() },
    { label: 'SSH credentials directory', path: path.join(userHome, '.ssh') },
    { label: 'AWS credentials directory', path: path.join(userHome, '.aws') },
    { label: 'GnuPG directory', path: path.join(userHome, '.gnupg') },
  ];
  const dshRoots = [...dshHomeRoots()];
  if (typeof home === 'string' && home.trim() !== '') dshRoots.push(path.resolve(home));
  for (const dshRoot of dshRoots) {
    roots.push({ label: 'DSH home', path: dshRoot });
  }
  return roots;
}

function isAllowedAttachmentSubpath(canonicalTarget, home) {
  const dshRoots = [...dshHomeRoots()];
  if (typeof home === 'string' && home.trim() !== '') dshRoots.push(path.resolve(home));
  return dshRoots.some((dshRoot) => {
    const attRoot = path.join(dshRoot, 'attachments');
    try {
      // bizsim-lint-allow no-raw-case-fs: verifies DSH attachments root is a real directory before allowing single-file read
      const attStat = fs.lstatSync(attRoot);
      if (attStat.isSymbolicLink() || !attStat.isDirectory()) return false;
    } catch (error) {
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
      throw error;
    }
    return insidePath(attRoot, canonicalTarget);
  });
}

function assertSafeSourceRoot(rawSource, { workspace, home }) {
  if (typeof rawSource !== 'string' || rawSource.trim() === '' || rawSource.includes('\0')) {
    throw ingestError('invalid_source_path', 'source path must be a non-empty string');
  }
  const resolved = path.resolve(rawSource.trim());
  const label = path.basename(resolved) || 'source';
  let lstat;
  try {
    // bizsim-lint-allow no-raw-case-fs: inspects external user-selected source before read-only copy
    lstat = fs.lstatSync(resolved);
  } catch {
    throw ingestError('source_not_found', `source path not found: ${label}`);
  }
  const canonical = canonicalPath(resolved);
  if (path.dirname(canonical) === canonical) {
    throw ingestError('sensitive_source_path', 'cannot ingest the filesystem root; choose a document or project folder');
  }
  let stat;
  try {
    // bizsim-lint-allow no-raw-case-fs: resolves external user-selected source metadata
    stat = fs.statSync(canonical);
  } catch {
    throw ingestError('source_not_found', `source target is unreadable or a dangling symlink: ${label}`);
  }
  if (!stat.isFile() && !stat.isDirectory()) {
    throw ingestError('invalid_source_path', 'source path must be a regular file or directory');
  }
  // Allow single files inside `<DSH_HOME>/attachments/` (uploaded via DSH native ComposerAttachments),
  // while refusing all other DSH home / credential / pack paths.
  const allowDshAttachment = stat.isFile() && !lstat.isSymbolicLink() && isAllowedAttachmentSubpath(canonical, home);
  if (!allowDshAttachment) {
    for (const root of sensitiveSourceRoots(home)) {
      if (insidePath(root.path, canonical) || insidePath(canonical, root.path)) {
        throw ingestError('sensitive_source_path', `refusing to ingest protected path (${root.label})`);
      }
    }
  }
  if (stat.isDirectory() && insidePath(canonical, workspace)) {
    throw ingestError('source_contains_workspace', 'source directory contains the target workspace; choose a specific materials folder');
  }
  const runsDir = runSetDir(workspace);
  if (insidePath(runsDir, canonical)) {
    throw ingestError('source_inside_run_set', 'source path is inside the workspace runs directory; choose an external file or materials folder');
  }
  return { resolved, canonical, isDir: stat.isDirectory(), isFile: stat.isFile() };
}

function sanitizeStem(name) {
  const stem = path.basename(name, path.extname(name))
    .replace(/[^A-Za-z0-9\u4e00-\u9fff._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return stem || 'document';
}

function classifyExtension(ext) {
  const lower = ext.toLowerCase();
  if (STANDALONE_EXTENSIONS.has(lower)) return { kind: 'supported', ext: lower };
  if (EXCEL_EXTENSIONS.has(lower)) return { kind: 'excel', ext: lower };
  if (LEGACY_OFFICE_EXTENSIONS.has(lower)) return { kind: 'legacy_office', ext: lower };
  return { kind: 'unsupported', ext: lower };
}

function convertSupportedBuffer(buf, ext, relPath) {
  if (ext === '.md' || ext === '.markdown' || ext === '.txt') {
    const text = assertSafeTextBpBuffer(buf, relPath);
    return { status: 'converted', format: ext.slice(1), markdown: `${text.trim()}\n`, meta: {} };
  }
  if (ext === '.docx') {
    const markdown = extractDocxMarkdown(buf);
    if (markdown.trim().length === 0) {
      return { status: 'empty_document', format: 'docx', markdown: '', meta: {} };
    }
    return { status: 'converted', format: 'docx', markdown, meta: {} };
  }
  if (ext === '.pptx') {
    const { markdown, slideCount } = extractPptxMarkdown(buf);
    if (markdown.trim().length === 0) {
      return { status: 'empty_document', format: 'pptx', markdown: '', meta: { slideCount } };
    }
    return { status: 'converted', format: 'pptx', markdown, meta: { slideCount } };
  }
  if (ext === '.pdf') {
    const pdf = extractPdfText(buf);
    if (pdf.status === 'scanned_pdf') {
      return { status: 'scanned_pdf', format: 'pdf', markdown: '', meta: { pageCount: pdf.pageCount, charCount: pdf.charCount } };
    }
    if (pdf.status === 'encrypted_pdf') {
      return { status: 'encrypted_pdf', format: 'pdf', markdown: '', meta: {} };
    }
    return { status: 'converted', format: 'pdf', markdown: pdf.text, meta: { pageCount: pdf.pageCount, charCount: pdf.charCount } };
  }
  throw ingestError('unsupported_format', `unsupported file extension: ${ext}`);
}

function parseDelimitedTextRows(text, delim) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
      if (rows.length >= 200) break;
    } else {
      field += ch;
    }
  }
  if (rows.length < 200 && (field !== '' || row.length > 0)) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

function convertFolderSpreadsheetBuffer(buf, ext, relPath) {
  if (ext === '.xlsx' || ext === '.xlsm') {
    const { markdown, sheetCount } = extractXlsxMarkdown(buf);
    if (markdown.trim().length === 0) {
      return { status: 'empty_document', format: ext.slice(1), markdown: '', meta: { sheetCount } };
    }
    return { status: 'converted', format: ext.slice(1), markdown, meta: { sheetCount } };
  }
  if (ext === '.csv' || ext === '.tsv') {
    const rawText = UTF8_STRICT.decode(buf);
    const rows = parseDelimitedTextRows(rawText, ext === '.tsv' ? '\t' : ',');
    if (rows.length === 0) {
      return { status: 'empty_document', format: ext.slice(1), markdown: '', meta: {} };
    }
    const width = Math.min(64, Math.max(...rows.map((r) => r.length)));
    const pad = (r) => Array.from({ length: width }, (_, idx) => escapeGfmCell(r[idx] ?? '').trim());
    const lines = [
      `| ${pad(rows[0]).join(' | ')} |`,
      `| ${Array.from({ length: width }, () => '---').join(' | ')} |`,
      ...rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`),
    ];
    return { status: 'converted', format: ext.slice(1), markdown: `# ${path.basename(relPath)}\n\n${lines.join('\n')}\n`, meta: {} };
  }
  // Binary spreadsheets (.xls, .xlsb) inside folders: preserve raw copy in inbox & emit reference note
  const note = `# Supporting Spreadsheet: ${relPath}\n\nBinary spreadsheet preserved raw inside inbox \`raw/\`; consult source file for tabular figures.\n`;
  return { status: 'converted', format: ext.slice(1), markdown: note, meta: { rawOnly: true } };
}

function scanDirectoryEntries(rootDir, limits) {
  const discovered = [];
  const skipped = [];
  const maxEntriesVisited = Math.max(limits.maxFiles * 20, 500);
  let visited = 0;
  let actionableCount = 0;
  const walk = (dir, relPrefix, depth) => {
    if (depth > MAX_DIR_DEPTH) {
      throw ingestError('directory_too_deep', `folder nesting exceeds maximum depth (${MAX_DIR_DEPTH})`);
    }
    // bizsim-lint-allow no-raw-case-fs: enumerates read-only external directory selected by user
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (IGNORED_NAMES.has(entry.name) || entry.name.startsWith('.')) continue;
      visited += 1;
      if (visited > maxEntriesVisited) {
        throw ingestError('file_limit_exceeded', `folder contains too many entries (limit ${limits.maxFiles} files); narrow the folder to core business materials`);
      }
      const abs = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) {
        skipped.push({ relPath: rel, status: 'skipped', reason: 'symlink_skipped' });
        continue;
      }
      if (entry.isDirectory()) {
        walk(abs, rel, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const cls = classifyExtension(path.extname(entry.name));
      if (cls.kind === 'supported' || cls.kind === 'excel') {
        if (actionableCount >= limits.maxFiles) {
          throw ingestError('file_limit_exceeded', `folder contains more than ${limits.maxFiles} files; narrow the folder to the core business materials`);
        }
        actionableCount += 1;
      }
      discovered.push({ abs, rel, cls });
    }
  };
  walk(rootDir, '', 0);
  return { discovered, skipped };
}

function escapeGfmCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function buildDirectoryBpMarkdown(convertedFiles, warnings, maxChars) {
  const lines = [
    '# Business Plan & Project Materials (Ingested)',
    '',
    '> Assembled deterministically from imported project folder files inside this workspace.',
    '',
    '## Imported Files',
    '',
    '| # | Source File | Format | Extracted Copy |',
    '|---|---|---|---|',
    ...convertedFiles.map((f, idx) => `| ${idx + 1} | ${escapeGfmCell(f.relPath)} | ${f.format} | \`input/materials/${f.extractedRel}\` |`),
    '',
  ];
  if (warnings.length > 0) {
    lines.push('## Warnings & Skipped Files', '');
    for (const w of warnings) lines.push(`- ${w}`);
    lines.push('');
  }
  let body = `${lines.join('\n')}\n`;
  for (const file of convertedFiles) {
    const header = `---\n\n## Source: ${file.relPath}\n\n`;
    const remaining = maxChars - body.length - header.length;
    if (remaining <= 200) {
      body += `\n> [Truncated for summary budget; read full converted text at \`input/materials/${file.extractedRel}\`]\n`;
      break;
    }
    const content = file.markdown.length > remaining
      ? `${file.markdown.slice(0, remaining)}\n\n> [Truncated; see full text in \`input/materials/${file.extractedRel}\`]\n`
      : file.markdown;
    body += `${header}${content.trim()}\n\n`;
  }
  return `${body.trim()}\n`;
}

function processSingleFile(source, inboxDir, limits) {
  const relPath = path.basename(source.resolved);
  const cls = classifyExtension(path.extname(relPath));
  if (cls.kind === 'excel') {
    throw ingestError(
      'unsupported_standalone_excel',
      'Excel/spreadsheet files cannot serve as a standalone business plan; upload a Word/PDF/PPT/MD/TXT plan or import a project folder containing the plan alongside supporting materials',
    );
  }
  if (cls.kind === 'legacy_office') {
    throw ingestError(
      'unsupported_legacy_office',
      `legacy binary Office format (${cls.ext}) is not supported; re-save as ${cls.ext}x or PDF first`,
    );
  }
  if (cls.kind !== 'supported') {
    throw ingestError(
      'unsupported_format',
      `unsupported standalone BP format (${cls.ext || 'none'}); supported formats are .docx, .pdf, .pptx, .md, .txt`,
    );
  }
  // bizsim-lint-allow no-raw-case-fs: reads external source file size before copying into workspace inbox
  const stat = fs.statSync(source.canonical);
  if (stat.size > limits.maxFileBytes) {
    throw ingestError('file_too_large', `${relPath} exceeds maximum file size (${Math.round(limits.maxFileBytes / (1024 * 1024))} MB)`);
  }
  // bizsim-lint-allow no-raw-case-fs: reads external source file bytes into memory for read-only copy & conversion
  const buf = fs.readFileSync(source.canonical);
  const converted = convertSupportedBuffer(buf, cls.ext, relPath);
  if (converted.status === 'scanned_pdf') {
    throw ingestError(
      'scanned_pdf',
      `${relPath} appears to be an image-only scanned PDF with no extractable text layer; export a selectable-text PDF or convert to Word/Markdown first`,
      converted.meta,
    );
  }
  if (converted.status === 'encrypted_pdf') {
    throw ingestError('encrypted_pdf', `${relPath} is password-protected or encrypted; remove encryption before importing`);
  }
  if (converted.status === 'empty_document') {
    throw ingestError('empty_bp', `${relPath} produced no readable text content`);
  }
  const rawName = `01-${sanitizeStem(relPath)}${cls.ext}`;
  const extName = `01-${sanitizeStem(relPath)}.md`;
  // bizsim-lint-allow no-raw-case-fs: writes raw copy inside isolated workspace inbox
  fs.writeFileSync(path.join(inboxDir, 'raw', rawName), buf);
  // bizsim-lint-allow no-raw-case-fs: writes converted Markdown inside isolated workspace inbox
  fs.writeFileSync(path.join(inboxDir, 'extracted', extName), converted.markdown, 'utf8');
  // bizsim-lint-allow no-raw-case-fs: writes BP.md inside isolated workspace inbox
  fs.writeFileSync(path.join(inboxDir, 'BP.md'), converted.markdown, 'utf8');

  const fileRecord = {
    relPath,
    format: converted.format,
    status: 'converted',
    bytes: buf.length,
    sha256: sha256Buffer(buf),
    rawRel: `raw/${rawName}`,
    extractedRel: `extracted/${extName}`,
    ...converted.meta,
  };
  return {
    mode: 'file',
    sourceName: relPath,
    files: [fileRecord],
    warnings: [],
    summary: { total: 1, converted: 1, scannedPdf: 0, skipped: 0 },
  };
}

function processDirectory(source, inboxDir, limits) {
  const { discovered, skipped } = scanDirectoryEntries(source.canonical, limits);
  const files = [...skipped];
  const convertedItems = [];
  const warnings = [];
  let totalBytes = 0;
  let scannedCount = 0;
  let narrativeCount = 0;
  let skippedCount = skipped.length;
  let seq = 0;

  for (const item of discovered) {
    const cls = item.cls ?? classifyExtension(path.extname(item.rel));
    if (cls.kind !== 'supported' && cls.kind !== 'excel') {
      skippedCount += 1;
      const reason = cls.kind === 'legacy_office' ? 'unsupported_legacy_office' : 'unsupported_format';
      files.push({ relPath: item.rel, format: cls.ext.slice(1) || 'unknown', status: 'skipped', reason });
      warnings.push(`Skipped ${item.rel} (${reason})`);
      continue;
    }
    // bizsim-lint-allow no-raw-case-fs: checks external directory file size before read-only copy
    const stat = fs.statSync(item.abs);
    if (stat.size > limits.maxFileBytes) {
      throw ingestError('file_too_large', `${item.rel} exceeds maximum file size (${Math.round(limits.maxFileBytes / (1024 * 1024))} MB)`);
    }
    totalBytes += stat.size;
    if (totalBytes > limits.maxTotalBytes) {
      throw ingestError('total_size_exceeded', `folder total size exceeds limit (${Math.round(limits.maxTotalBytes / (1024 * 1024))} MB)`);
    }
    // bizsim-lint-allow no-raw-case-fs: reads external file bytes for copy & conversion
    const buf = fs.readFileSync(item.abs);
    let converted;
    try {
      converted = cls.kind === 'excel'
        ? convertFolderSpreadsheetBuffer(buf, cls.ext, item.rel)
        : convertSupportedBuffer(buf, cls.ext, item.rel);
    } catch (error) {
      skippedCount += 1;
      const reason = error?.code ?? 'convert_error';
      files.push({ relPath: item.rel, format: cls.ext.slice(1), status: 'skipped', reason });
      warnings.push(`Skipped ${item.rel} (${reason})`);
      continue;
    }
    if (converted.status === 'scanned_pdf') {
      scannedCount += 1;
      files.push({ relPath: item.rel, format: 'pdf', status: 'scanned_pdf', reason: 'scanned_pdf', bytes: buf.length, sha256: sha256Buffer(buf), ...converted.meta });
      warnings.push(`Scanned PDF without text layer: ${item.rel}`);
      continue;
    }
    if (converted.status !== 'converted') {
      skippedCount += 1;
      files.push({ relPath: item.rel, format: converted.format, status: 'skipped', reason: converted.status });
      warnings.push(`Skipped ${item.rel} (${converted.status})`);
      continue;
    }
    if (cls.kind === 'supported') narrativeCount += 1;
    seq += 1;
    const prefix = String(seq).padStart(2, '0');
    const stem = sanitizeStem(item.rel);
    const rawName = `${prefix}-${stem}${cls.ext}`;
    const extName = `${prefix}-${stem}.md`;
    // bizsim-lint-allow no-raw-case-fs: writes raw copy into workspace inbox
    fs.writeFileSync(path.join(inboxDir, 'raw', rawName), buf);
    // bizsim-lint-allow no-raw-case-fs: writes extracted Markdown into workspace inbox
    fs.writeFileSync(path.join(inboxDir, 'extracted', extName), converted.markdown, 'utf8');
    const record = {
      relPath: item.rel,
      format: converted.format,
      status: 'converted',
      bytes: buf.length,
      sha256: sha256Buffer(buf),
      rawRel: `raw/${rawName}`,
      extractedRel: `extracted/${extName}`,
      ...converted.meta,
    };
    files.push(record);
    convertedItems.push({ ...record, markdown: converted.markdown });
  }

  if (narrativeCount === 0) {
    if (scannedCount > 0) {
      throw ingestError('all_scanned_pdf', 'folder contains only scanned PDFs with no extractable text layer; run OCR or export text PDFs first', { files, warnings });
    }
    throw ingestError('no_readable_documents', 'folder contains no readable business plan documents (.docx, .pdf, .pptx, .md, .txt)', { files, warnings });
  }

  const assembledBp = buildDirectoryBpMarkdown(convertedItems, warnings, limits.maxAssembledChars);
  // bizsim-lint-allow no-raw-case-fs: writes assembled BP.md into workspace inbox
  fs.writeFileSync(path.join(inboxDir, 'BP.md'), assembledBp, 'utf8');

  return {
    mode: 'directory',
    sourceName: path.basename(source.resolved),
    files,
    warnings,
    summary: {
      total: files.length,
      converted: convertedItems.length,
      scannedPdf: scannedCount,
      skipped: skippedCount,
    },
  };
}

function dirPresent(dir) {
  try {
    // bizsim-lint-allow no-raw-case-fs: checks whether workspace runs/ pre-existed before staging
    return fs.lstatSync(dir).isDirectory();
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
    throw error;
  }
}

/**
 * Shared ingest kernel: safely copy & convert an external file or directory into
 * `<workspace>/runs/_inbox-<id>/` with zero residue on failure and relative-only metadata.
 * @param {{ workspace: string, sourcePath: string, home?: string | undefined, limits?: Partial<typeof INGEST_LIMITS> }} options
 */
export function ingestToInbox({ workspace, sourcePath, home = undefined, limits = INGEST_LIMITS }) {
  const effectiveLimits = { ...INGEST_LIMITS, ...limits };
  const validWorkspace = assertWorkspace(path.resolve(workspace), {
    packRoot: packRoot(),
    home: typeof home === 'string' && home.trim() !== '' ? path.resolve(home) : undefined,
  });
  const source = assertSafeSourceRoot(sourcePath, { workspace: validWorkspace, home });
  const runs = runSetDir(validWorkspace);
  const runsExistedBefore = dirPresent(runs);

  const inboxId = `_inbox-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const inboxDir = path.join(runs, inboxId);

  try {
    // bizsim-lint-allow no-raw-case-fs: creates isolated workspace inbox directories
    fs.mkdirSync(path.join(inboxDir, 'raw'), { recursive: true, mode: 0o700 });
    // bizsim-lint-allow no-raw-case-fs: creates isolated workspace inbox directories
    fs.mkdirSync(path.join(inboxDir, 'extracted'), { recursive: true, mode: 0o700 });

    const outcome = source.isDir
      ? processDirectory(source, inboxDir, effectiveLimits)
      : processSingleFile(source, inboxDir, effectiveLimits);

    ensureRunsDir(validWorkspace);

    const manifest = {
      schema: 1,
      inboxId,
      mode: outcome.mode,
      sourceName: outcome.sourceName,
      createdAt: new Date().toISOString(),
      summary: outcome.summary,
      warnings: outcome.warnings,
      files: outcome.files,
    };
    // bizsim-lint-allow no-raw-case-fs: writes relative-only manifest.json into workspace inbox
    fs.writeFileSync(path.join(inboxDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    return {
      inboxId,
      inboxRel: `runs/${inboxId}`,
      manifestRel: `runs/${inboxId}/manifest.json`,
      bpRel: `runs/${inboxId}/BP.md`,
      mode: outcome.mode,
      sourceName: outcome.sourceName,
      summary: outcome.summary,
      warnings: outcome.warnings,
      files: outcome.files,
    };
  } catch (error) {
    // bizsim-lint-allow no-raw-case-fs: removes failed inbox so refusals leave zero residue
    fs.rmSync(inboxDir, { recursive: true, force: true });
    if (!runsExistedBefore) {
      try {
        // bizsim-lint-allow no-raw-case-fs: removes empty newly-created runs/ dir after refused ingest
        fs.rmdirSync(runs);
      } catch {
        // Ignore if runs/ is non-empty or already removed.
      }
    }
    throw error;
  }
}

/**
 * Validate that `inboxPath` is a real, symlink-free `_inbox-*` directory contained
 * inside `<workspace>/runs/` with valid `BP.md` and `manifest.json`.
 */
export function assertContainedInbox(workspace, inboxPath) {
  if (typeof inboxPath !== 'string' || inboxPath.trim() === '' || inboxPath.includes('\0')) {
    throw ingestError('invalid_inbox', 'inbox path must be a non-empty string');
  }
  const runs = runSetDir(workspace);
  const resolved = path.isAbsolute(inboxPath) ? path.resolve(inboxPath) : path.resolve(workspace, inboxPath);
  const canonicalRuns = canonicalPath(runs);
  let lstat;
  try {
    // bizsim-lint-allow no-raw-case-fs: checks staged inbox directory inside workspace/runs
    lstat = fs.lstatSync(resolved);
  } catch {
    throw ingestError('inbox_not_found', `staged inbox not found: ${resolved}`);
  }
  if (lstat.isSymbolicLink() || !lstat.isDirectory()) {
    throw ingestError('invalid_inbox', `inbox must be a real directory inside ${runs}`);
  }
  const canonicalInbox = canonicalPath(resolved);
  const parentDir = path.dirname(canonicalInbox);
  const baseName = path.basename(canonicalInbox);
  if (parentDir !== canonicalRuns || !/^_inbox-[A-Za-z0-9-]+$/.test(baseName)) {
    throw ingestError('invalid_inbox', `inbox must be a direct _inbox-* directory inside ${runs}`);
  }
  const verifyTreeNoSymlinks = (dir) => {
    // bizsim-lint-allow no-raw-case-fs: audits staged inbox tree for symlinks before freeze
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) {
        throw ingestError('symlink_in_inbox', `refusing inbox containing symlink: ${entry.name}`);
      }
      if (entry.isDirectory()) verifyTreeNoSymlinks(path.join(dir, entry.name));
    }
  };
  verifyTreeNoSymlinks(canonicalInbox);
  const bpFile = path.join(canonicalInbox, 'BP.md');
  const manifestFile = path.join(canonicalInbox, 'manifest.json');
  let bpStat;
  let manifestStat;
  try {
    // bizsim-lint-allow no-raw-case-fs: verifies required BP.md is a regular file inside staged inbox
    bpStat = fs.lstatSync(bpFile);
    // bizsim-lint-allow no-raw-case-fs: verifies required manifest.json is a regular file inside staged inbox
    manifestStat = fs.lstatSync(manifestFile);
  } catch {
    throw ingestError('invalid_inbox', 'staged inbox is missing BP.md or manifest.json');
  }
  if (!bpStat.isFile() || !manifestStat.isFile()) {
    throw ingestError('invalid_inbox', 'staged inbox BP.md and manifest.json must be regular files');
  }
  // bizsim-lint-allow no-raw-case-fs: pre-validates staged inbox BP.md text safety before case init writes
  assertSafeTextBpBuffer(fs.readFileSync(bpFile), 'BP.md');
  // bizsim-lint-allow no-raw-case-fs: pre-validates staged inbox manifest.json object before case init writes
  const parsedManifest = parseJsonObject(fs.readFileSync(manifestFile, 'utf8'), 'manifest.json');
  if (!parsedManifest.ok) {
    throw ingestError('invalid_inbox', `staged inbox manifest.json is invalid: ${parsedManifest.error?.message ?? 'not a JSON object'}`);
  }
  return canonicalInbox;
}
