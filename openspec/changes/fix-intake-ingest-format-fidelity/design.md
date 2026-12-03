# Design

## Context

Real-world Chrome `Page.printToPDF` Chinese+English business plans, multi-page PDFs with per-page `/F1` font names, PDF 1.5 `/ObjStm` files, Word documents with nested tables or typed `<w:br>`, PowerPoint decks with `<a:br><a:rPr/></a:br>`, and folders containing `|` filenames exposed concrete parsing gaps in `ingest-pdf.mjs`, `ingest-ooxml.mjs`, and `ingest.mjs` (`BUG-430`, `BUG-431`).

## Bug cluster

| Card | Severity | Owner | Fix |
|---|---|---|---|
| `BUG-430` (primary) | P0 | `src/lib/ingest-pdf.mjs` | Unpack `/ObjStm`, resolve per-page `/Resources /Font` CMaps, skip balanced `<<...>>` dicts (honoring `/ActualText`), parse `(tx, ty)` for `Td`/`TD`, and break lines on `Tm` y-shift |
| `BUG-431` | P1 | `src/lib/ingest-ooxml.mjs`, `src/lib/ingest.mjs` | Balanced-tag scanner for DOCX `<w:tbl>`/`<w:p>`/`<w:tr>`/`<w:tc>`, attribute/non-self-closing `<w:br>` & `<a:br>`, and `\|` escaping in directory `BP.md` index table |

## Goals / Non-Goals

- **Goals**: Produce clean, readable Markdown from real Chrome/Skia & Office PDF/DOCX/PPTX documents with zero third-party dependencies while preserving all security/size/scanned/encrypted guards.
- **Non-Goals**: Adding OCR for scanned PDFs, supporting legacy binary `.doc`/`.ppt`, or bundling external parsers.

## Decisions

1. **PDF balanced `<<...>>` + `/ActualText`**: When scanning a `BT..ET` block, skip balanced `<< ... >>` dictionaries cleanly so embedded hex strings (such as `/ActualText <FEFF8FB0>`) never fall into the `<hex>` glyph decoder. When a `/Span << /ActualText <...> >> BDC ... EMC` span is encountered, emit the decoded `/ActualText` directly and skip the wrapped fallback glyph inside that span so Kangxi radicals emitted by macOS PingFang SC decode cleanly as standard CJK (`星辰` instead of `星⾠`).
2. **PDF `Td`/`TD` and `Tm` line positioning**: Track the last numeric operands preceding `Td`/`TD` (emit `\n` only when `|ty| > 0.5`) and track `lastTmY` for `a b c d e f Tm` (emit `\n` when `|f - lastTmY| > 1`). Only decode `<hex>` when followed by `Tj`/`'`/`"` (not arbitrary dictionary operands).
3. **PDF per-page CMap isolation & `/ObjStm`**: Unpack `/Type /ObjStm` streams using `/N` and `/First` (respecting `MAX_PDF_TOTAL_STREAM_BYTES`), then resolve each `/Page`'s `/Resources` (inline or indirect) `/Font` dictionary for that page's `/Contents` stream(s), with fallback to the global font map for unlinked streams.
4. **Balanced OOXML table scanning**: Replace greedy/lazy nested regexes on `<w:tbl>` with a tiny depth-counting scanner so outer table rows after a nested `<w:tbl>` remain part of the outer GFM table.

## Alternatives

- Pulling in `pdfjs-dist` or `mammoth`: rejected — violates the pack's zero runtime npm dependency invariant.

## Risks / Trade-offs

- Pure-Node PDF parsing covers standard PDF 1.4/1.5 content streams, `/ObjStm`, `/ToUnicode`, and `/ActualText`; exotic custom encodings or image-only PDFs continue to fail closed cleanly via `scanned_pdf` / `corrupt_pdf`.
