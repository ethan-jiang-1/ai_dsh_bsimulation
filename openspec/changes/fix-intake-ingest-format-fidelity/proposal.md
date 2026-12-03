# Proposal: fix-intake-ingest-format-fidelity

## Why

Exploratory testing on real Chrome-printed Chinese+English PDFs (`Page.printToPDF`), multi-page PDFs, PDF 1.5 `/ObjStm` files, nested Word tables, PowerPoint `<a:br><a:rPr/></a:br>` breaks, and pipe-containing filenames uncovered 2 high-impact defects in pure-Node format ingest:
- `BUG-430` (P0): `extractPdfText` splits every inline `dx 0 Td` glyph onto a new line (`2\n0\n2\n6`, `$\n2\n.\n4\nM`), misparses `/Span<</ActualText <FEFF...>>> BDC` dictionaries as hex text glyphs (producing `†` garbage and dropping characters), ignores `Tm` y-coordinate line breaks, flattens per-page `/F1` CMaps globally so later pages overwrite earlier pages, and ignores PDF 1.5 `/Type /ObjStm` compressed object streams.
- `BUG-431` (P1): `extractDocxMarkdown` truncates outer Word tables containing nested `<w:tbl>` cells, `extractInlineText` drops typed `<w:br w:type="textWrapping"/>` and PowerPoint `<a:br><a:rPr .../></a:br>` line breaks, and `buildDirectoryBpMarkdown` leaves unescaped `|` characters in directory filenames inside the GFM index table.

Cards: [`BUG-430-pdf-extractor-corrupts-chrome-text-and-cmaps`](../../../_backlog/bugs/BUG-430-pdf-extractor-corrupts-chrome-text-and-cmaps.md), [`BUG-431-ooxml-nested-table-br-and-bp-pipe`](../../../_backlog/bugs/BUG-431-ooxml-nested-table-br-and-bp-pipe.md).

## 可观察断言

- 入口: `bsim ingest <file|dir> --workspace <ws>` / `extractPdfText` / `extractDocxMarkdown` / `extractPptxMarkdown`.
- 看到: Real Chrome/Skia PDFs keep numbers (`2026`, `$2.4M`) intact on one line, honor/skip `/ActualText <<...>>` marked-content dicts cleanly without `†` corruption, break lines on `Tm` y-shift, isolate per-page `/F1` CMaps, and unpack PDF 1.5 `/ObjStm`; DOCX nested tables keep all outer rows intact, typed `<w:br>` and PowerPoint `<a:br><a:rPr/></a:br>` emit newlines, and `BP.md` index tables escape `|` in filenames.
- 反例: Reverting either fix hunk fails its dedicated regression test in `tests/lib/run/ingest.spec.mjs` RED under `pnpm backlog:prove-red`.

## What Changes

- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`: unpack `/Type /ObjStm` compressed objects, isolate per-page `/Resources /Font` CMaps, skip balanced `<< ... >>` dicts (and honor `/ActualText`), parse `(tx, ty)` operands for `Td`/`TD` (newline only when `|ty| > 0.5`), and break lines on `Tm` y-coordinate shift.
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`: scan balanced `<w:tbl>`/`<w:p>` top-level blocks and outer `<w:tr>`/`<w:tc>` cells without truncating on nested tables; match `<w:br .../>` with attributes and `<a:br>...</a:br>` non-self-closing breaks.
- `packages/bizsim-pack/src/lib/ingest.mjs`: escape `|` (and collapse newlines) in `buildDirectoryBpMarkdown` GFM index table cells.
- `tests/lib/run/ingest.spec.mjs`: add 2 permanent regression tests covering `BUG-430` and `BUG-431`.
- 明确不做：adding any third-party npm PDF/OOXML dependency or changing scanned-PDF/encrypted-PDF refusal semantics or ZIP-bomb limits.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`, `tests/lib/run/ingest.spec.mjs`.
- Compatibility: zero external dependencies preserved; all existing PDF/DOCX/PPTX/security tests stay green while real-world browser/Office exports now extract cleanly.
- Acceptance: `BUG-430` and `BUG-431` verified RED -> GREEN via `pnpm backlog:prove-red`, plus real Chrome-printed Chinese+English BP PDF verified readable.

## Decomposition

- source_issue: `BUG-430-pdf-extractor-corrupts-chrome-text-and-cmaps`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-431-ooxml-nested-table-br-and-bp-pipe`
- why_this_many: single contract family (pure-Node format ingest & Markdown conversion under `run/lifecycle`).
- not_split_because: both bugs belong to the same pure-Node ingest conversion subsystem (`ingest-pdf.mjs`, `ingest-ooxml.mjs`, `ingest.mjs`) and the same `run/lifecycle` requirement.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- seam: protocol
- bounded question: Do pure-Node PDF, DOCX, PPTX, and directory Markdown extractors preserve real-world text, numbers, CJK CMaps, line breaks, and tables without external dependencies?
- adjacent contracts: `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`.
- evidence seam: `tests/lib/run/ingest.spec.mjs`, `pnpm backlog:prove-red`.
- not in scope: case tar export/import (`BUG-432`) and client UI (`BUG-425..429`).
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- discovery entry: `bsim ingest <file|dir> --workspace <ws>`
- earliest capture layer: `tests/lib/run/ingest.spec.mjs`
