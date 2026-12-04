# Design: fix-ooxml-and-folder-ingest-fidelity

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-440` | `<w:t xml:space="preserve" />` / `<a:t xml:space="preserve" />` | Self-closing open-tag regex swallows trailing XML | `tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown and extractPptxMarkdown do not leak raw XML on self-closing w:t and a:t tags` |
| `BUG-441` | `<mc:AlternateContent>` with `<mc:Choice>` + `<mc:Fallback>` | Textbox extracted twice (DrawingML + VML) | `tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown unwraps mc:Choice and drops mc:Fallback inside mc:AlternateContent` |
| `BUG-449` | Tracked changes `<w:del>`, `<w:moveFrom>`, `*PrChange` | Deleted revision text leaks into BP | `tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown excludes tracked w:del and w:moveFrom deletions while keeping w:ins text` |
| `BUG-465` | PPTX slide with `show="0"` / `"false"` | Hidden slides included in extracted deck | `tests/lib/run/ingest.spec.mjs :: extractPptxMarkdown skips hidden slides marked with show="0" or show="false"` |
| `BUG-474` | XML comments `<!-- ... -->` in DOCX/PPTX | Commented XML nodes extracted as real text | `tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown and extractPptxMarkdown ignore nodes inside XML comments` |
| `BUG-476` | DOCX `word/footnotes.xml` / `word/endnotes.xml` | Footnotes and endnotes dropped | `tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown appends user footnotes and endnotes while skipping separator entries` |
| `BUG-438` | Folder with narrative BP + `.xlsx`/`.csv`/`.xls` | Spreadsheets skipped with `unsupported_format` despite UI guidance | `tests/lib/run/ingest.spec.mjs :: ingestToInbox converts Excel spreadsheets inside folders while rejecting standalone Excel files` |
| `BUG-446` | Folder with <=30 docs and many `.png`/`.jpg` assets | Hits `file_limit_exceeded` before filtering assets | `tests/lib/run/ingest.spec.mjs :: ingestToInbox does not count unsupported asset files toward maxFiles limit` |

## Context

Pure deterministic software plane (`ingest-ooxml.mjs` + `ingest.mjs`), zero network calls, zero native addons (`readZipEntries` only).

## Goals / Non-Goals

- Goals: Clean OOXML preprocessing pipeline; pure-Node `.xlsx`/`.xlsm`/`.csv`/`.tsv` folder table extraction + `.xls`/`.xlsb` raw preservation; actionable-only `maxFiles` accounting.
- Non-Goals: Changing standalone `.xlsx` refusal (`unsupported_standalone_excel`) or formula recalculation engine.

## Decisions

1. Preprocess every XML payload in `ingest-ooxml.mjs` in deterministic order: strip XML comments -> unwrap balanced `<mc:AlternateContent>` preferring `<mc:Choice>` -> strip balanced revision-deletion blocks (`w:del`, `w:moveFrom`, `*PrChange`).
2. Match self-closing `<textTag .../>` before `<textTag ...>...</textTag>` inside `extractInlineText`, and use `extractBalancedTags` / negative-lookbehind `(?<!/)>` for paragraph matching (`w:p`, `a:p`) so empty/self-closing runs or paragraphs never swallow subsequent nodes.
3. Filter hidden slides when `<p:sld>` carries `show="0"` or `show="false"`; extract DOCX footnotes/endnotes skipping separator/continuation entries.
4. Implement `extractXlsxMarkdown(buf)` (shared strings minus phonetic `<rPh>`, sheet order via `workbook.xml`, sparse cell col resolution, bounded row/col counts) and RFC 4180 CSV/TSV table formatting in `ingest.mjs`, requiring `narrativeCount > 0` in `processDirectory` so spreadsheet-only directories still fail `no_readable_documents`.
5. Count only actionable documents (`supported` + `excel`) against `limits.maxFiles` in `scanDirectoryEntries` while bounding raw directory traversal safely (`Math.max(limits.maxFiles * 20, 500)`).

## Alternatives

- Full DOM XML parser dependency: rejected; pack ships zero external dependencies in `ingest-zip.mjs` / `ingest-ooxml.mjs`.

## Risks / Trade-offs

- Bounded row/column caps (200 rows / 64 cols per sheet) prevent `BP.md` bloat from huge workbooks while still copying full raw workbook to `raw/`.

## Migration Plan

`none`
