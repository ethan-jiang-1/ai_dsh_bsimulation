# Tasks

## 1. Parser, math, and session/trace hardening

- [x] 1.1 Fix PDF, XLSX, CSV/TSV, and ZIP parser defects (`BUG-1016..1019`, `1026..1029`)
- [x] 1.2 Fix currency/unit, `roundCashflow2`, prototype-key, and gate/calc parity defects (`BUG-1021..1025`)
- [x] 1.3 Fix `extractText` depth, BOM/flat `data.isError`, zstd magic collision, unavailable cataloged children, ISO time, dup `callId`, and `errorCode` alignment (`BUG-1020`, `1030..1033`)
- [x] 1.4 Add 18 regression tests across 7 existing suites and update 2 synthetic ZIP test builders to emit real CRC32
- [x] 1.5 Resolve all 4 independent reviewer findings (`45d13e95`, `48df0663`), rebuild `lib/client.js` (`pnpm build:pack`), pass `pnpm typecheck`, `pnpm lint`, `pnpm openspec:check`, `pnpm test:spec`, `pnpm test:e2e`, and receive `APPROVED` from `subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d`

## 2. Sighting

- [x] 2.1 Real entry: `extractPdfText`, `extractXlsxMarkdown`, `ingestToInbox`, `readZipEntries`, `parseUnitSpec`, `formulaUnitError`, `roundCashflow2`, `computeMetric`, `checkWhatIfScenario`, `runWhatIfCalc`, `readSessionHeader`, `readSessionTailText`, `childSessionsForRun`, `diagnoseRun`, `diagnoseExportZip` exercised directly
- [x] 2.2 Falsifier: 18/18 per-card fix-only reverse patches verified RED→GREEN via `pnpm backlog:prove-red` (`task-939`)

## Delivery Record

- 外部行为: 18 条 Round 6 parser/math/session-trace 缺陷已修复并受永久回归覆盖。
- 影响面: `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-zip.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: ReDoS / OOM / encryption bypass / silent data corruption / math drift / omitted child failure
- 选层理由: 直接覆盖每个解析器、数学公式校验器与日志诊断适配器函数及端到端 `ingestToInbox` / `diagnoseRun` / `diagnoseExportZip`
- 台阶: 2
- 实际跑了什么: `pnpm test:spec` (1748/1749; rebuilt `lib/client.js` via `pnpm build:pack` → `client-modules.spec.ts` 5/5 pass), `pnpm test:e2e` (68/68 files, 646/646 pass), `pnpm typecheck` (`PASS`), `pnpm lint` (`PASS`), `pnpm backlog:prove-red` (`18/18` RED→GREEN in `task-939`)
- 证据坐标: commits `beb75c05`, `45d13e95`, `572db871`, `48df0663`, `941ccf0f`; reviewer `subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d` (`APPROVED`)
- 先红检查: 18/18 individual `pnpm backlog:prove-red <stem>` runs exited 0 printing RED then GREEN
- 未执行的检查: `pnpm verify --strict-warnings`, `pnpm test:mutants` (deferred to final Round 6 sweep after Changes 4–5)

## Deviation Register

- `BUG-1018` item 3 (>64B trailer gap): preserved the pinned `< 64` trailer dict window asserted by `tests/lib/run/round2-parser-budgets.e2e.ts:540` (`BUG-933`) while still fixing no-space `/Encrypt<<` and `#XX` hex name escapes.
- `BUG-1022` `calc.runway.v1` period check and `calc.revenue.v1` `arpu` period check: preserved the pinned `BUG-850` invariant asserted by `tests/lib/method/round1-numeric-truth.spec.ts:64` and `tests/contracts/cockpit-charts-whatif.spec.ts:514` (`{ cash: 'EUR', monthly_burn: 'EUR' }`, `{ cash: 'EUR/month', monthly_burn: 'EUR/month' }`, and `{ arpu: 'EUR/month', customers: 'users' }` remain accepted) while fixing per-magnitude denominator scales and currency-typed counts.
