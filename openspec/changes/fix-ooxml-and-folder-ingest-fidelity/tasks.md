# Tasks

## 1. OOXML and Folder Ingest Hardening

- [x] 1.1 Add 8 red regression tests (plus update folder Excel expectation) in `tests/lib/run/ingest.spec.mjs` for BUG-440, BUG-441, BUG-449, BUG-465, BUG-474, BUG-476, BUG-438, and BUG-446; verify 8/8 fail red first.
- [x] 1.2 Implement OOXML preprocessing, self-closing tag handling, hidden slide skip, footnotes/endnotes, `extractXlsxMarkdown` in `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, and folder spreadsheet + actionable-limit fixes in `packages/bizsim-pack/src/lib/ingest.mjs`.
- [x] 1.3 Run `tests/lib/run/ingest.spec.mjs`, `tests/cli/ingest-init.spec.mjs`, `tests/lib/cockpit/intake-import.spec.mjs`, `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x8, and independent subagent review.

## 2. Sighting

- [x] 2.1 Real entry: `extractDocxMarkdown`/`extractPptxMarkdown`/`ingestToInbox` on DOCX/PPTX/folder fixtures via `tests/lib/run/ingest.spec.mjs` (24/24 pass).
- [x] 2.2 Falsifier: restore self-closing `<w:t .../>` open-tag match or folder `.xlsx` skip; `ingest.spec.mjs` and `backlog:prove-red` fail red, then pass when restored.

## Delivery Record

- 外部行为: `bsim ingest` extracts clean OOXML Markdown (with footnotes/endnotes, without self-closing XML leakage, duplicate `<mc:Fallback>`, `<w:del>`, hidden slides, or XML comments) and ingests spreadsheets + narrative documents from folders without counting image assets against `maxFiles`.
- 影响面: `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`, `tests/lib/run/ingest.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / OOXML parsing / directory ingest limit accounting
- 选层理由: `ingest-ooxml.mjs` and `ingest.mjs` are pure-Node ingestion kernels directly exercised by `tests/lib/run/ingest.spec.mjs` + `ingest-init.spec.mjs`.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/run/ingest.spec.mjs tests/cli/ingest-init.spec.mjs tests/lib/cockpit/intake-import.spec.mjs` (28/28 pass), `node checks/gates/complexity.mjs` (pass), `pnpm verify:fast` (pass)
- 证据坐标: `tests/lib/run/ingest.spec.mjs`
- 先红检查: 16 pass / 8 fail before implementation (all 8 new OOXML/folder regression tests red)
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final full-repo settlement after all bug clusters land)

## Deviation Register

- none: scoped to OOXML and folder ingest contract family.
