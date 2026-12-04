# Tasks

## 1. Per-page PDF CMap isolation

- [x] 1.1 Write RED regression test in `tests/lib/run/ingest.spec.mjs` (`extractPdfText isolates per-page Type0 ToUnicode CMaps from standard Type1 fonts sharing F1`).
- [x] 1.2 Implement `hasFontResources` tracking and `pageMap.delete(fontName)` overrides in `packages/bizsim-pack/src/lib/ingest-pdf.mjs`.
- [x] 1.3 Verify GREEN on `tests/lib/run/ingest.spec.mjs` and `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim ingest <pdf>` (`extractPdfText`).
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-526-ingest-pdf-cross-page-cmap-bleed` reproduces `scanned_pdf` failure when reverted and passes when restored.

## Delivery Record

- 外部行为: Standard-font PDF pages sharing `/F1` with custom `/ToUnicode` pages decode accurately without cross-page CMap bleed.
- 影响面: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `checks/test/suite-census.json`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: Cross-page font CMap corruption causing missing text or false `scanned_pdf` classification.
- 选层理由: `tests/lib/run/ingest.spec.mjs` invokes `extractPdfText` directly on synthesized multi-page PDF buffers.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/run/ingest.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (34/34 pass), `pnpm verify:fast`.
- 证据坐标: `tests/lib/run/ingest.spec.mjs`.
- 先红检查: `extractPdfText` returned `scanned_pdf` (`'X'` only) prior to the fix.
- 未执行的检查: full suite deferred to final batch settlement.

## Deviation Register

- none: fixed within existing PDF ingest contract.
