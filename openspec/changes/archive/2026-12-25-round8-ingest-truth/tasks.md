# Tasks

## 1. Ingest and session-evidence reader truth fixes

- [x] 1.1 Red tests landed in `tests/lib/run/round8-ingest-truth.spec.ts` (registered in `tests/lib/README.md`)
- [x] 1.2 Fixes landed in `session-log.ts`, `ingest-pdf.ts`, `ingest.ts`, `ingest-ooxml.ts`, `trace.ts`
- [x] 1.3 Existing ingest/evidence suites stay green (11 files, 161 passed)

## 2. Sighting

- [x] 2.1 Real entry: `summarizeSessionLog` goal null after clear; `extractPdfText` reads indirect `/Contents`; TSV/CSV/OOXML parse clean; zstd header read; malformed frozen summary rejected; BP.md within budget; CDATA literal
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1161 … BUG-1168` shows per-card RED→GREEN

## Delivery Record

- 外部行为: the session-evidence readers read goal clear tombstones, fat zstd headers and shape-checked frozen summaries; ingest readers read indirect PDF content arrays, multiline quoted TSV, escaped GFM cells, CDATA text, and assemble BP.md inside the configured budget.
- 影响面: `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `tests/lib/run/round8-ingest-truth.spec.ts`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: format-read fidelity / hostile-format heuristic parse / silent truncation / session-trace read fidelity
- 选层理由: the in-process reader suites call the exact functions the CLI paths call; a CLI spawn adds no predicate for these parsers.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/run/round8-ingest-truth.spec.ts` (8 passed), `pnpm exec vitest run … tests/lib/run/ingest.spec.ts tests/lib/run/round8-ingest-truth.spec.ts tests/lib/evidence/*.spec.ts` (11 files, 161 passed), `pnpm typecheck`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, `pnpm backlog:prove-red --batch` (8/8)
- 证据坐标: `tests/lib/run/round8-ingest-truth.spec.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants`
- 删除项: the line-scoped TSV closing-quote heuristic, the old pipe-only escapeGfmCell, the header-frame `HEADER_HEAD_BYTES` bound, and the opaque isRecord-only frozen summary guard are deleted.
- 归属文件: `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `tests/lib/run/round8-ingest-truth.spec.ts`, `tests/lib/README.md`

## Deviation Register

- none: all eight cards land inside their planned owner files without expanding scope.
