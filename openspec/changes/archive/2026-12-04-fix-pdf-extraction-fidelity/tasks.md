# Tasks

## 1. Fix & regression proof

- [x] 1.1 Write 8 red-first regression tests in `tests/lib/run/ingest.spec.mjs` (`BUG-437`, `BUG-442`, `BUG-443`, `BUG-444`, `BUG-445`, `BUG-450`, `BUG-466`, `BUG-473`) and confirm 8/8 fail RED on unpatched code
- [x] 1.2 Implement PDF extraction fixes in `packages/bizsim-pack/src/lib/ingest-pdf.mjs` and confirm all 16 tests in `tests/lib/run/ingest.spec.mjs` pass GREEN
- [x] 1.3 Sync `checks/test/suite-census.json` via `pnpm test:census` and verify `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `extractPdfText` / `ingestToInbox` / `bsim ingest` tested against all 8 PDF defect shapes in `tests/lib/run/ingest.spec.mjs`
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` executed per card against its minimal reverse patch (`RED` then `GREEN`)

## Delivery Record

- 外部行为: `bsim ingest` and `POST /bizsim/intake/import` accurately extract text from PDFs containing `ET`/`BT` inside text strings, inherited `/Pages /Resources`, multiline `beginbfrange`, trailing-dot `Tf`, horizontal `Td`/`Tm` advances, stream-embedded `/Encrypt`/`endobj` literals, unmapped 2-byte CID glyphs, inline `/Font` dicts, and FlateDecode PNG/TIFF predictors + `/ObjStm` partial 1-byte CMaps.
- 影响面: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `tests/lib/run/ingest.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: PDF stream/CMap/layout extraction fidelity
- 选层理由: `tests/lib/run/ingest.spec.mjs` directly exercises `extractPdfText` in-process without child-process overhead; CLI & cockpit import wrappers are also checked
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/run/ingest.spec.mjs tests/cli/ingest-init.spec.mjs tests/lib/cockpit/intake-import.spec.mjs`, `node checks/gates/complexity.mjs`, `pnpm verify:fast`
- 证据坐标: `tests/lib/run/ingest.spec.mjs#L628-L826`
- 先红检查: All 8 new regression tests confirmed RED before `ingest-pdf.mjs` edits (8 fail / 8 pass on baseline)
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final full-repo settlement after all bug clusters land)

## Deviation Register

- none: strictly scoped to PDF extraction in `ingest-pdf.mjs`
