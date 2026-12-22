# Tasks

## 1. Parser, math, and session/trace hardening

- [x] 1.1 Fix PDF, XLSX, CSV/TSV, and ZIP parser defects (`BUG-1016..1019`, `1026..1029`)
- [x] 1.2 Fix currency/unit, `roundCashflow2`, prototype-key, and gate/calc parity defects (`BUG-1021..1025`)
- [x] 1.3 Fix `extractText` depth, BOM/flat `data.isError`, zstd magic collision, unavailable cataloged children, ISO time, dup `callId`, and `errorCode` alignment (`BUG-1020`, `1030..1033`)
- [x] 1.4 Add 18 regression tests across 7 existing suites and update 2 synthetic ZIP test builders to emit real CRC32
- [ ] 1.5 Pass `pnpm typecheck`, `pnpm lint`, `pnpm openspec:check`, commit checkpoint, run per-card `prove-red`, complete independent review, and archive

## 2. Sighting

- [x] 2.1 Real entry: `extractPdfText`, `extractXlsxMarkdown`, `ingestToInbox`, `readZipEntries`, `parseUnitSpec`, `formulaUnitError`, `roundCashflow2`, `computeMetric`, `checkWhatIfScenario`, `runWhatIfCalc`, `readSessionHeader`, `readSessionTailText`, `childSessionsForRun`, `diagnoseRun`, `diagnoseExportZip` exercised directly
- [ ] 2.2 Falsifier: per-card fix-only reverse patches verified RED→GREEN via `pnpm backlog:prove-red`

## Delivery Record

- 外部行为: 18 条 Round 6 parser/math/session-trace 缺陷已修复并受永久回归覆盖。
- 影响面: `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-zip.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: ReDoS / OOM / encryption bypass / silent data corruption / math drift / omitted child failure
- 选层理由: 直接覆盖每个解析器、数学公式校验器与日志诊断适配器函数及端到端 `ingestToInbox` / `diagnoseRun` / `diagnoseExportZip`
- 台阶: 2
- 实际跑了什么: 10 targeted suites (`129/129` passed across `task-838`, `task-852`, `task-862`, `task-868`), `pnpm typecheck` (`PASS`)
- 证据坐标: pending checkpoint commit + `prove-red` + reviewer ID
- 先红检查: pending `pnpm backlog:prove-red`
- 未执行的检查: `pnpm lint`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify --strict-warnings`, `pnpm test:mutants`

## Deviation Register

- `BUG-1018` item 3 (>64B trailer gap): preserved the pinned `< 64` trailer dict window asserted by `tests/lib/run/round2-parser-budgets.e2e.ts:540` (`BUG-933`) while still fixing no-space `/Encrypt<<` and `#XX` hex name escapes.
- `BUG-1022` `calc.runway.v1` period check and `calc.revenue.v1` `arpu` period check: preserved the pinned `BUG-850` invariant asserted by `tests/lib/method/round1-numeric-truth.spec.ts:64` and `tests/contracts/cockpit-charts-whatif.spec.ts:514` (`{ cash: 'EUR', monthly_burn: 'EUR' }`, `{ cash: 'EUR/month', monthly_burn: 'EUR/month' }`, and `{ arpu: 'EUR/month', customers: 'users' }` remain accepted) while fixing per-magnitude denominator scales and currency-typed counts.
