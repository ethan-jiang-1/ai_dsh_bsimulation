# Design

## Context

- Checked rejected: R-024 (deterministic software plane: PDF text extraction in `ingest-pdf.mjs`).

## Goals / Non-Goals

- Goal: Isolate per-page `/Resources /Font` bindings so pages declaring standard fonts (without `/ToUnicode`) do not inherit another page's custom `/ToUnicode` CMap under the same resource name (`/F1`).
- Non-Goal: Change orphan content stream decoding when neither the page nor its `/Parent` nodes declare `/Resources /Font`.

## Decisions

- `parseFontDictIntoMap` deletes `fontName` from `pageMap` when an inline font dict or font ref has no `/ToUnicode` CMap, preventing ancestor Type0 `/F1` CMaps from leaking past child Type1 `/F1` overrides.
- `resolvePageFontCMaps` returns `{ pageMap, hasFontResources }`, and `extractPdfText` uses `hasFontResources ? pageMap : byFontName`.

## Alternatives

- Remove `byFontName` fallback completely: rejected because orphan PDFs/streams without `/Resources /Font` on the page chain rely on document-level `byFontName` lookup.
- Promote to openspec/rejected/: no (standard PDF resource scoping fix within existing ingest contract)

## Risks / Trade-offs

- Low risk: existing parent `/Resources` inheritance and orphan stream fallback are explicitly preserved.

## Migration Plan

none
