# Tasks

## 1. Fix & regression proof

- [x] 1.1 Add 2 red-first regression tests in `tests/lib/run/ingest.spec.mjs` (`BUG-430`, `BUG-431`) and verify both fail RED on unpatched code
- [x] 1.2 Fix `packages/bizsim-pack/src/lib/ingest-pdf.mjs` (`ObjStm`, per-page font CMaps, balanced `<<...>>` / `/ActualText`, `(tx, ty) Td/TD`, `Tm` y-shift, and `/Length`-respecting stream boundary so binary `0x0d`/`0x0a` bytes are never stripped)
- [x] 1.3 Fix `packages/bizsim-pack/src/lib/ingest-ooxml.mjs` (balanced `<w:tbl>` scanning, typed `<w:br>` and non-self-closing `<a:br>`) and `packages/bizsim-pack/src/lib/ingest.mjs` (escape `|` in directory `BP.md` table)
- [x] 1.4 Sync `checks/test/suite-census.json`, commit fix, record `## 红绿证据`, and verify `pnpm backlog:prove-red` RED -> GREEN on `BUG-430` and `BUG-431`
- [x] 1.5 Independent read-only review and archive

## Delivery Record

- 外部行为: Pure-Node PDF, DOCX, PPTX, and directory Markdown extractors preserve real Chrome/Skia numbers, CJK `/ActualText`, `/Length`-bounded streams ending in `0x0d`, `Tm` line breaks, per-page CMaps, PDF 1.5 `/ObjStm`, nested Word tables, typed/PPTX line breaks, and pipe filenames.
- 影响面: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`, `tests/lib/run/ingest.spec.mjs`, `checks/test/suite-census.json`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/lib/case-export.mjs`
- 验收面: L0
- 失败类: format extraction fidelity (PDF content stream / CMap / ObjStm & OOXML nested table / line break / GFM escaping)
- 选层理由: deterministic unit tests in `tests/lib/run/ingest.spec.mjs` directly exercise pure-Node parsers plus real Chrome PDF validation
- 台阶: unit/lib (.spec.mjs)
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/ingest.spec.mjs tests/cli/ingest-init.spec.mjs tests/lib/cockpit/intake-import.spec.mjs`, real Chrome `Page.printToPDF` Chinese+English BP PDF extraction (100% character-exact), `pnpm backlog:prove-red` (2/2 RED->GREEN), independent read-only review (`subagent:d05d00ea-e056-435d-a926-f950d1160061` APPROVE)
- 证据坐标: `tests/lib/run/ingest.spec.mjs#L491-L625`
- 先红检查: Both regression tests confirmed RED before code edits and under `prove-red`
- 未执行的检查: none

## Deviation Register

- sibling-wave overlap: `registration.mjs`/`client.js` (Change 1 live-GUI Cordis follow-up) and `case-export.mjs` (Change 3) landed in the same review window before archive; Change 2 owns only `ingest-pdf.mjs`, `ingest-ooxml.mjs`, and `ingest.mjs`.
