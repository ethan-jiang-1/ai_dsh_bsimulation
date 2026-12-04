# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-437` | Literal `(Market ET sizing) Tj` inside `BT..ET` | Block truncated early; flagged `scanned_pdf` | `tests/lib/run/ingest.spec.mjs :: extractPdfText does not truncate BT..ET blocks on ET/BT words inside text strings` |
| `BUG-442` | Page 1 inherits `/Pages /Resources`, Page 2 overrides `/F1` | Page 1 glyphs decoded with Page 2 `/F1` CMap | `tests/lib/run/ingest.spec.mjs :: extractPdfText inherits /Pages /Resources along /Parent while isolating page /F1 CMaps` |
| `BUG-443` | Multiline `beginbfrange [...]` or `/F1 12. Tf` | CMap/font miss -> `scanned_pdf` | `tests/lib/run/ingest.spec.mjs :: extractPdfText parses multiline beginbfrange arrays and trailing-dot Tf sizes` |
| `BUG-444` | Horizontal `50 0 Td` / `Tm` column advances | Words and columns glued without spaces | `tests/lib/run/ingest.spec.mjs :: extractPdfText inserts word spaces on horizontal Td and Tm column advances without splitting inline kerning` |
| `BUG-445` | Stream text with `/Encrypt <<` or `endobj`/`endstream` | False `encrypted_pdf` or early stream truncation | `tests/lib/run/ingest.spec.mjs :: extractPdfText ignores literal /Encrypt and endobj/endstream inside streams while rejecting encrypted trailers` |
| `BUG-450` | Unmapped 4-hex CID `<9900>` in Type0 CMap | `i += 2` desynchronizes subsequent CIDs | `tests/lib/run/ingest.spec.mjs :: extractPdfText advances by 2-byte CID code width on unmapped glyphs without desynchronizing subsequent characters` |
| `BUG-466` | Inline `/Resources << /Font << /F1 << /ToUnicode ... >> >> >>` | Font CMap ignored -> `scanned_pdf` | `tests/lib/run/ingest.spec.mjs :: extractPdfText resolves inline font dictionaries inside /Resources /Font with /ToUnicode CMaps` |
| `BUG-473` | `/FlateDecode /DecodeParms /Predictor` or `/ObjStm` partial 1-byte CMap | Corrupted scanlines or dropped ASCII -> `scanned_pdf` | `tests/lib/run/ingest.spec.mjs :: extractPdfText decodes FlateDecode PNG/TIFF predictors and preserves unmapped ASCII alongside ObjStm /ToUnicode` |

## Context

`packages/bizsim-pack/src/lib/ingest-pdf.mjs` implements deterministic software-plane PDF text extraction used by `bsim ingest` and `POST /bizsim/intake/import` with zero external dependencies.

## Goals / Non-Goals

- **Goals**: Make pure-Node PDF extraction robust against standard PDF 1.4/1.5 syntax (`BT..ET` lexical state, `/Pages` inheritance, inline `/Font`, multiline `beginbfrange`, trailing-dot `Tf`, horizontal `Td`/`Tm` spacing, `/Length`-bounded stream parsing, trailer-scoped `/Encrypt`, CID unmapped stride, PNG/TIFF predictors, and 1-byte literal CMap fallback).
- **Non-Goals**: Adding external npm PDF parsers or OCR.

## Decisions

1. **Single-pass lexical scanner for content streams**: Eliminates regex `BT..ET` truncation on string operands while preserving comment/dict/literal boundaries.
2. **Width-estimated horizontal advance spacing**: Track estimated emitted run width at the run's active `fontSize` so `50 0 Td` inserts a space while `13.2 0 Td` after a 22pt glyph keeps `'2026'` contiguous.
3. **Deleted duplicated/fragile assumption**: Replaced regex-based `BT..ET` slicing and line-by-line `beginbfrange` splitting with single lexical/range parsers.

## Alternatives

- `none: pure-Node parser improvements are localized to ingest-pdf.mjs without changing the public API`.

## Risks / Trade-offs

- **Risk**: Over-eager horizontal `Td` spacing could split kerning digits. **Mitigation**: Keep `13.2 0 Td` kerning test in `ingest.spec.mjs` green by sizing against `lastRunWidth` and `lastRunFontSize`.

## Migration Plan

- none
