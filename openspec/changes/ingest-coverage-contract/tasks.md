# Tasks

## 1. Readability Contract, Extractors & Sources Gate

- [x] 1.1 Write RED tests first in `tests/lib/run/ingest.spec.ts` (PPTX XML charts/images/hidden slides, DOCX XML charts/images, mixed PDF true `/Pages /Kids` order + `/Subtype /Form` expansion + broken-tree `pageOrderApprox`, XLSX hidden sheet + uncached formulas + >200 rows honest truncation, `.xls` `raw_only` bucket, `bpTruncated`/`omittedFromBp`) and `tests/lib/gates/sources.spec.ts` (missing/available/partial-collision/matching/malformed/symlink/absent `input/materials/manifest.json`).
- [x] 1.2 Add zero-`node:*` shared contract (`ingest-contract.ts` under `packages/bizsim-pack/src/shared/`) with full JSDoc and pure-string boundary matching.
- [x] 1.3 Implement XML chart extraction, image/hidden-slide/hidden-sheet/uncached-formula signals, honest truncation text, PDF `/Pages /Kids` + `/Subtype /Form` traversal, `raw_only` bucket, and `bpTruncated`/`omittedFromBp` across `ingest-ooxml.ts`, `ingest-pdf.ts`, and `ingest.ts`.
- [x] 1.4 Implement `checkIngestManifestCoverage` in `packages/bizsim-pack/src/lib/gates/sources.ts` using contained `readJsonObject` and shared contract helpers.

## 2. Sighting & Falsifier

- [x] 2.1 Real entry: run `node packages/bizsim-pack/scripts/bsim/cli.mjs ingest` on a temp multi-file folder (`01-bp.md` + `02-old.xls`) and verify `summary.rawOnly === 1`, `status: 'raw_only'`, `notices: ['raw_only_spreadsheet']`.
- [x] 2.2 Falsifier: temporarily comment out `checkIngestManifestCoverage` in `sources.ts`, confirm `tests/lib/gates/sources.spec.ts` fails RED (`RC=1`), restore, and confirm GREEN (19/19).

## Delivery Record

- 外部行为: `bsim ingest` extracts native PPTX/DOCX XML charts into GFM tables, follows PDF `/Root -> /Pages -> /Kids` true page order expanding `/Subtype /Form` XObjects to report `imageOnlyPages`, splits `.xls`/`.xlsb` into `status: 'raw_only'` (`summary.rawOnly`), reports XLSX `uncachedFormulaCount`/`hiddenSheetCount`, fixes misleading `preserved in raw/` truncation copy, persists `bpTruncated`/`omittedFromBp`, and emits shared `notices`; `bsim check --gate sources` fails closed on invalid/symlinked `input/materials/manifest.json` and enforces `BASIS.md ## Coverage` disclosure (`partial`/`missing`) for blind-spot or BP-omitted files.
- 影响面: `_backlog/issues/2026-12-26-01-ingest-coverage-and-readability-receipt.md`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/shared/ingest-contract.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/run/ingest.spec.ts`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: schema / gate / parser
- 选层理由: `tests/lib/run/ingest.spec.ts` and `tests/lib/gates/sources.spec.ts` execute the real ingest kernel and real `checkSources` gate directly without browser overhead (cheaper static lint checks cannot catch PDF page-order, Form XObject, chart XML, or filename-boundary regressions).
- 台阶: 2
- 实际跑了什么: targeted `npx vitest run tests/lib/run/ingest.spec.ts tests/lib/run/round8-ingest-truth.spec.ts tests/lib/gates/sources.spec.ts tests/contracts/doc-structure.spec.ts tests/lib/cockpit/intake-import.spec.ts` (5/5 files, 93/93 PASS); `pnpm build:pack`; `pnpm verify --strict-warnings` (32/32 PASS, 0 warnings); `pnpm test:spec` (187/187 files, 1890 cases PASS); `pnpm test:e2e` (69/69 files, 664 cases PASS); `pnpm test:checks` (119/119 files, 1021 cases PASS); real CLI `bsim ingest` sighting; falsifier RED->GREEN (`RC=1` -> 19/19 PASS).
- 证据坐标: `runtime/reports/verify/2026-12-26T07-24-49-673Z.json`, `tests/lib/run/ingest.spec.ts`, `tests/lib/gates/sources.spec.ts`, `tests/contracts/doc-structure.spec.ts`, CLI sighting (`summary: { total: 2, converted: 1, rawOnly: 1, scannedPdf: 0, skipped: 0 }`, `notices: ['raw_only_spreadsheet']`), falsifier `FALSIFIER RED RC=1` -> 19/19 PASS.
- 先红检查: `npx vitest run tests/lib/run/ingest.spec.ts tests/lib/gates/sources.spec.ts` (7 failed | 59 passed: `sources` returned `true !== false`, `legacy.xls` counted as `converted: 3 !== 2`, PPTX/DOCX chart missing, `extractDocxResult is not a function`, PDF returned `scanned_pdf`, XLSX `sheetCount: 2 !== 1`, `summary.rawOnly` `undefined !== 1`).
- 未执行的检查: `pnpm test:client:whole`, `pnpm test:page:dsh` (no cockpit/UI files changed in 1/3; scheduled for 2/3 `ingest-receipt-cockpit`).
- 删除项: removed duplicated `IngestFileRecord`/`IngestSummary`/`IngestResult` interface declarations in `packages/bizsim-pack/src/lib/ingest.ts` (consolidated into `packages/bizsim-pack/src/shared/ingest-contract.ts`) and removed misleading `preserved in raw/` truncation notes.
- 复审: `reviewer: subagent:f390042b-64ae-4770-9392-07de7fc44ccc` (`VERDICT: APPROVED` on `1147be3b`, all 10 findings from `83eb96b0-4155-4360-a1ac-c91a8858ff5d` closed, zero blockers)

## Deviation Register

- none: scoped cleanly to `run/lifecycle` and `artifacts/basis`
