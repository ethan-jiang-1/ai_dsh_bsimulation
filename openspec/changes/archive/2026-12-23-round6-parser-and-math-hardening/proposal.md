# Proposal: round6-parser-and-math-hardening

## Why

Round 6 found 18 live P0/P1 defects across untrusted document parsing (PDF, XLSX, CSV/TSV, ZIP), financial math / what-if unit parity, and session-log / trace / trajectory diagnosis (`BUG-1016..1033`: 5 P0, 13 P1).

## 可观察断言

- 入口: `extractPdfText` / `extractXlsxMarkdown` / `readZipEntries` / `ingestToInbox` / `parseUnitSpec` / `formulaUnitError` / `roundCashflow2` / `computeMetric` / `checkWhatIfScenario` / `runWhatIfCalc` / `readSessionHeader` / `readSessionTailText` / `childSessionsForRun` / `diagnoseRun` / `diagnoseExportZip`
- 看到: 全部 18 条解析 ReDoS/OOM、加密/完整性绕过、静默数据损坏、财务舍入/单位/原型键漂移与会话日志诊断遗漏均被确定性修复或 fail-closed 拦截
- 反例: 任一修复被反向回退后，对应的回归测试立刻变红

## What Changes

- `src/lib/ingest-pdf.ts` (`BUG-1016`, `1018`, `1019`, `1027`): linear `bfrange` `[...]` scan, `/Encrypt<<` no-space + `#XX` hex name escapes (keeping existing `< 64` trailer window from `BUG-933`), preserve content streams mentioning `begincmap`/`beginbfchar`, remove 4096B dict window cap before `stream`, and only suppress text inside `ActualText BDC` when a matching `EMC` exists.
- `src/lib/ingest-ooxml.ts` (`BUG-1017`, `1026`): cap XLSX sparse column expansion at `XLSX_MAX_COLS = 128`, strip `<rPh>` from `inlineStr`, preserve `<f>` formulas on empty `<v></v>`, scan cells linearly so self-closing `<c/>` preserves column cursor without quadratic unclosed-tag backtracking, and resolve `xl/SharedStrings.xml` case-insensitively.
- `src/lib/ingest-zip.ts` + `src/lib/trajectory-diagnose.ts` (`BUG-1029`): reject encrypted ZIP flags (`0x0001`), CRC32 mismatch, uncompressed size mismatch, and duplicate normalized entry names.
- `src/lib/ingest.ts` (`BUG-1028`): trim leading whitespace before CSV quoted fields and recover from unclosed leading quotes in TSV instead of swallowing remaining rows.
- `src/shared/what-if.ts` + `src/shared/methods/multi-period-cashflow.ts` + `src/lib/methods/what-if.ts` + `src/lib/calc.ts` (`BUG-1021`, `1022`, `1023`, `1024`, `1025`): reject multi-char non-CNY CJK names and ambiguous bare `¥`; reject per-magnitude denominator scales and mismatched count/period units (preserving `BUG-850` `calc.runway.v1` pinned invariant); symmetric half-away-from-zero `roundCashflow2`; `Object.hasOwn` in `buildWhatIfStudioModel` and `computeMetric`; shared strict string `B-*` validation across `checkDerivedRow` and `runWhatIfCalc`.
- `src/lib/session-log.ts` + `src/lib/trace.ts` + `src/lib/trajectory-diagnose.ts` (`BUG-1020`, `1030`, `1031`, `1032`, `1033`): cap `extractText` depth at 5; strip leading UTF-8 BOM and count flat `data.isError === true`; skip false `ZSTD_MAGIC` collisions inside frame payload; report corrupt, missing, and unreadable-header local cataloged children (excluding `mode: 'external'`); parse ISO timestamps, track duplicate `callId` FIFO, and align `errorCode` with `toolErrors`.
- 明确不做：不放宽 `BUG-933` `< 64` trailer 窗口或 `BUG-850` `calc.runway.v1` 既有回归断言；不改动 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `ingest-pdf.ts`, `ingest-ooxml.ts`, `ingest-zip.ts`, `ingest.ts`, `shared/what-if.ts`, `shared/methods/multi-period-cashflow.ts`, `lib/methods/what-if.ts`, `lib/calc.ts`, `session-log.ts`, `trace.ts`, `trajectory-diagnose.ts`
- Compatibility: stricter untrusted-input rejection and consistent math/diagnostic semantics; updates two synthetic ZIP test helpers (`round2-parser-budgets.e2e.ts`, `round1-untrusted-input-containment.e2e.ts`) to write real CRC32 checksums.
- Acceptance: 10 targeted Vitest suites (`129/129`) + `pnpm typecheck` + `pnpm lint` + `pnpm openspec:check` + per-card `prove-red` + independent subagent review.

## Decomposition

- source_issue: `BUG-1016-pdf-bfrange-unclosed-bracket-redos`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1017-xlsx-unbounded-col-ref-oom`, `BUG-1018-pdf-encrypt-detection-bypass`, `BUG-1019-pdf-literal-begincmap-dropped`, `BUG-1020-diagnose-extract-text-stack-overflow`, `BUG-1021-currency-parser-yen-and-cjk-names`, `BUG-1022-per-magnitude-scale-and-unit-blindspots`, `BUG-1023-round-cashflow-half-cent-asymmetry`, `BUG-1024-whatif-prototype-key-lookup`, `BUG-1025-whatif-gate-calc-input-parity-drift`, `BUG-1026-xlsx-silent-data-corruption-four-bugs`, `BUG-1027-pdf-long-dict-and-unclosed-actualtext`, `BUG-1028-csv-tsv-quote-parsing-corruption`, `BUG-1029-zip-readers-accept-encrypted-corrupt-dup`, `BUG-1030-session-log-bom-and-data-iserror`, `BUG-1031-session-tail-zstd-magic-collision`, `BUG-1032-diagnose-trace-omit-unreadable-catalog-children`, `BUG-1033-diagnose-iso-time-dup-callid-errorcode`
- why_this_many: All 18 defects are deterministic parser, numeric math, and session/trace adapter bugs with no cockpit/UI or shell-guard surface changes.
- not_split_because: Grouping the 3 tight `src/lib/` + `src/shared/` data-plane clusters into one change minimizes OpenSpec overhead and keeps cross-file contracts (`zip`, `session-log`↔`trace`↔`diagnose`, `what-if` shared↔lib) consistent.
- landing_order: 3 of 5 in Round 6 remediation.

## Change Focus

- primary owner: `packages/bizsim-pack/src/{lib,shared}/`
- seam: gate
- bounded question: Do untrusted parsers, financial math/unit checks, and session/trace diagnostics stay bounded, fail-closed, and consistent?
- adjacent contracts: `CHARTER.md` §10, §11; `openspec/specs/run/lifecycle/spec.md`; `openspec/specs/run/evidence/spec.md`
- evidence seam: `tests/lib/run/*.spec.ts`, `tests/lib/run/*.e2e.ts`, `tests/lib/evidence/*.spec.ts`, `tests/lib/method/*.spec.ts`
- not in scope: shell/egress guards (Change 2), protocol/CLI/panel gates (Change 4), cockpit/client UI (Change 5), `vendor/dsh/**`.
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/{lib,shared}/`
- discovery entry: `bsim init` / `bsim calc` / `bsim check` / `diagnoseRun` / `diagnoseExportZip`
- earliest capture layer: `tests/lib/{run,evidence,method}/`
