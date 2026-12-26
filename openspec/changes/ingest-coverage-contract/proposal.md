# Proposal: ingest-coverage-contract

## Why

Current folder/file ingestion (`bsim ingest`) extracts plain text only and silently loses critical readability signals:
- Mixed PDFs containing selectable text plus image-only financial/table pages report `status: 'ok'` with zero page warnings.
- Native OOXML charts (`ppt/charts/chart*.xml`, `word/charts/chart*.xml`) and embedded bitmaps (`<a:blip>`), plus PPTX hidden slides and XLSX hidden sheets, are dropped silently.
- Binary spreadsheets (`.xls`/`.xlsb`) in folders emit a placeholder note yet report `status: 'converted'` and increment `summary.converted`.
- XLSX formula cells lacking cached `<v>` values emit raw `=FORMULA` strings with no count or warning.
- Truncation notes claim `preserved in raw/` even though `bsim init --inbox` does not copy `raw/` into the case bundle, and `BP.md` assembly truncation at `maxAssembledChars` omits trailing files silently.
- `bsim check --gate sources` never cross-checks `input/materials/manifest.json`, allowing blind-spot materials to look 100% complete in `BASIS.md ## Coverage`.

## 可观察断言

- 入口: `bsim ingest <source> --workspace <dir>` and `bsim check <run> --gate sources`
- 看到: Native PPTX/DOCX XML charts extract into GFM Markdown tables; mixed PDFs report true 1-based `imageOnlyPages` (expanding `/Subtype /Form` XObjects); `.xls`/`.xlsb` record `status: 'raw_only'` in `summary.rawOnly`; XLSX reports `uncachedFormulaCount` and `hiddenSheetCount`; `manifest.json` records `notices`, `bpTruncated`, and `omittedFromBp`; `bsim check --gate sources` fails when any blind-spot file is missing from `BASIS.md ## Coverage` as `partial` or `missing`
- 反例: Commenting out `checkIngestManifestCoverage` in `packages/bizsim-pack/src/lib/gates/sources.ts` makes the blind-spot coverage tests in `tests/lib/gates/sources.spec.ts` go red; counting `.xls` as `converted` makes `tests/lib/run/ingest.spec.ts` go red

## What Changes

- Add one zero-`node:*` shared ingest readability contract (`ingest-contract.ts` under `packages/bizsim-pack/src/shared/`) defining `IngestFileStatus`, `IngestNoticeCode`, `IngestFileSignals`, `IngestSummary` (with `rawOnly`), `deriveIngestFileNotices`, `summarizeManifestCoverageGaps`, and `coverageItemMatchesFile`.
- Extract native OOXML XML charts (`ppt/charts/chart*.xml`, `word/charts/chart*.xml`) to GFM Markdown tables; report `chartCount`, `imageCount`, `imageSlides`, `hiddenSlideCount` (PPTX), `imageCount` (DOCX), and `uncachedFormulaCount` / `hiddenSheetCount` (XLSX, skipping hidden/veryHidden sheets).
- Walk PDF `/Root -> /Pages -> /Kids` for true 1-based page order (falling back with `pageOrderApprox: true` on broken multi-page trees) and expand `/Subtype /Form` XObjects before classifying `imageOnlyPages`.
- Reclassify folder `.xls`/`.xlsb` from `converted` to `raw_only` (still preserving `raw/` copy and unparsed placeholder in `extracted/` and `BP.md`, counted in `summary.rawOnly`).
- Fix misleading `preserved in raw/` truncation notes and record top-level `bpTruncated` and `omittedFromBp` on `manifest.json` and `IngestResult`.
- Extend `bsim check --gate sources` to validate `input/materials/manifest.json` (fail closed on malformed/unreadable/symlink) and require `BASIS.md ## Coverage` rows with `state ∈ { partial, missing }` matching every file carrying a gating readability blind spot or omitted from `BP.md`.
- 明确不做：不改 `vendor/dsh/`，不引入 OCR 或第三方运行时依赖，不硬阻断含盲区材料入库建案，不改 `preset.patch.yml`，不在本片修改驾驶舱 UI 或 `start/SKILL.md`（归属 2/3 `ingest-receipt-cockpit` 与 3/3 `ingest-h0-skill-disclosure`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/lifecycle`: extend `Intake ingest copies and converts closed-format documents or directories into a workspace inbox` with native chart extraction, true-order PDF Form/image-only detection, `raw_only` binary spreadsheet bucket, XLSX/PPTX/DOCX readability signals, honest truncation notes, `bpTruncated`/`omittedFromBp`, and shared `notices[]`.
- `artifacts/basis`: extend `Source readiness and sensitivity are declared` so `bsim check --gate sources` fails closed on invalid `input/materials/manifest.json` and verifies blind-spot disclosure in `BASIS.md ## Coverage`.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/` (`ingest-contract.ts`), `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`
- Compatibility: additive `signals`/`notices`/`bpTruncated`/`omittedFromBp` fields on `manifest.json`; `raw_only` is split out of `converted` into `summary.rawOnly` (old manifests without `signals` pass `sources` cleanly); runs without `input/materials/manifest.json` are unaffected.
- Acceptance: `tests/lib/run/ingest.spec.ts`, `tests/lib/run/round8-ingest-truth.spec.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/cockpit/intake-import.spec.ts`, `pnpm build:pack`, `pnpm verify:closeout`

## Decomposition

- source_issue: `2026-12-26-01-ingest-coverage-and-readability-receipt`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: per `R-049` (`<= 2` capabilities per change), Issue 01 splits into backend ingest/gate contract (`run/lifecycle`, `artifacts/basis`), cockpit read-only receipt UI (`cockpit/projection`, `cockpit/ui`), and H0 skill disclosure (`agent/orchestration`).
- not_split_because: OOXML/PDF/ingest extraction, the zero-`node:*` shared contract, and `sources` gate verification form one coherent backend readability contract that shares one `IngestFileSignals` schema.
- landing_order: ingest-coverage-contract → ingest-receipt-cockpit → ingest-h0-skill-disclosure

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ingest.ts` and `packages/bizsim-pack/src/lib/gates/sources.ts`
- seam: gate
- bounded question: how to extract deterministic XML charts, detect PDF/OOXML/XLSX/`.xls`/truncation blind spots without OCR deps, and require honest `BASIS.md ## Coverage` disclosure?
- adjacent contracts: `run/lifecycle` (`bsim init --inbox`), `cockpit/projection` (consumes `manifest.json` in change 2/3)
- evidence seam: `tests/lib/run/ingest.spec.ts`, `tests/lib/gates/sources.spec.ts`, real `bsim ingest` + `bsim check --gate sources` sighting
- not in scope: cockpit UI components, `projection.ts`, `start/SKILL.md`, OCR dependencies, `vendor/dsh/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/` (`ingest-contract.ts`)
- discovery entry: `bsim ingest`, `bsim check --gate sources`
- earliest capture layer: `tests/lib/run/ingest.spec.ts` and `tests/lib/gates/sources.spec.ts`
