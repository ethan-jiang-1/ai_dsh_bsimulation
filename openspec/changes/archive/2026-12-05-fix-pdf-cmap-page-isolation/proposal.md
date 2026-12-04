# Proposal: fix-pdf-cmap-page-isolation

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

In multi-page PDFs where Page 1 binds `/F1` to a `/ToUnicode` Type0 font and Page 2 binds `/F1` to a standard Type1 font (no `/ToUnicode`), `resolvePageFontCMaps` (`packages/bizsim-pack/src/lib/ingest-pdf.mjs`) returned an empty map (`pageCMaps.size === 0`), causing `extractPdfText` to fall back to the shared document-wide `byFontName` map and apply Page 1's `/F1` CMap to Page 2's standard text (`BUG-526`).

## 可观察断言

- 入口: `bsim ingest` (`extractPdfText` in `packages/bizsim-pack/src/lib/ingest-pdf.mjs`).
- 看到: Standard-font pages with explicit `/Resources /Font` decode standard ASCII/Latin text independently instead of reusing another page's custom `/ToUnicode` CMap or falling below the `scanned_pdf` threshold.
- 反例: Reverting `resolvePageFontCMaps` / `extractPdfText` in `ingest-pdf.mjs` breaks the multi-page `/F1` isolation regression test in `tests/lib/run/ingest.spec.mjs`.

## What Changes

- Return `{ pageMap, hasFontResources }` from `resolvePageFontCMaps`, clear overridden font keys without `/ToUnicode` via `pageMap.delete(fontName)` in `parseFontDictIntoMap`, and fall back to `byFontName` in `extractPdfText` only when `!hasFontResources`.
- 明确不做：Does not alter single-page or orphan stream fallback decoding when `/Resources /Font` is absent.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible; standard Type1 and Type0 ToUnicode multi-page PDFs both extract accurately.
- Acceptance: `tests/lib/run/ingest.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-526-ingest-pdf-cross-page-cmap-bleed`
- change_count: 1
- this_change: `fix-pdf-cmap-page-isolation`
- carried_issues: none
- why_this_many: Single self-contained PDF resource scoping bug in `ingest-pdf.mjs`.
- not_split_because: Single owner file and single contract (`extractPdfText` page font scoping).
- landing_order: Single landing on `packages/bizsim-pack/src/lib/ingest-pdf.mjs`.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- seam: protocol
- bounded question: Does a page declaring `/Resources /Font` isolate its font CMap bindings from other pages' custom `/ToUnicode` maps?
- adjacent contracts: `run/lifecycle`
- evidence seam: `tests/lib/run/ingest.spec.mjs`
- not in scope: DOCX/PPTX/XLSX extractors
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- discovery entry: `bsim ingest` (`extractPdfText`)
- earliest capture layer: L0 (`tests/lib/run/ingest.spec.mjs`)
