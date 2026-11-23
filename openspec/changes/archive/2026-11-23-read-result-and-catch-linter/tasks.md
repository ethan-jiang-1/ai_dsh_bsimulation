# Tasks

## 1. Red tests, ReadResult kernel, caller cleanup, and AST linter rules

- [x] 1.1 Write failing red tests first: `caseFiles.stat` propagating `GrammarError` (`G18`) + `readTextResult`/`readJsonObject` discrimination in `tests/lib/method/read.spec.mjs`, plus positive/negative AST tests for `no-silent-error-collapse` and `no-unchecked-json-deref` in `tests/checks/gates/document-only.test.mjs`
- [x] 1.2 Implement `readTextResult`, `parseJsonObject`, `readJsonObject` (`ReadResult`: `ok | absent | escaped | corrupt | unreadable`) in `packages/bizsim-pack/src/lib/read.mjs`, and fix `caseFiles.stat` to return `null` only on `ENOENT`/`ENOTDIR`
- [x] 1.3 Audit and close all 38 unguarded `catch -> null/false/[]/{}` blocks and 8 raw `JSON.parse(...).prop` dereferences across `packages/bizsim-pack/src/` and `packages/bizsim-pack/scripts/bsim/` via `ReadResult`/`readJsonObject` or explicit `error?.code`/`GrammarError` discrimination
- [x] 1.4 Implement `no-silent-error-collapse` and `no-unchecked-json-deref` in `checks/gates/document-only.mjs`, register `tests/lib/method/read.spec.mjs` in `tests/lib/README.md` and `checks/test/suite-census.json`, and add wiring mutants `M30`–`M32` in `checks/mutants/run.mjs`

## 2. Sighting & verification

- [x] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree after `export-dist` re-cut
- [x] 2.2 Falsifier: verify `no-silent-error-collapse`, `no-unchecked-json-deref`, and `caseFiles.stat` fail red on pre-fix code before turning green (`M30`–`M32`)

## Delivery Record

- 外部行为: discriminate read outcomes (`ok | absent | escaped | corrupt | unreadable`) via `ReadResult` and `readJsonObject` in `read.mjs`, propagate `GrammarError` from `caseFiles.stat`, eliminate raw `JSON.parse(...).prop` crashes and unguarded catch collapse across product modules, and enforce `no-silent-error-collapse` + `no-unchecked-json-deref` in `document-only`.
- 影响面: `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/lib/check.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/navigation.mjs`, `packages/bizsim-pack/src/lib/pack.mjs`, `packages/bizsim-pack/src/lib/present-receipt.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `packages/bizsim-pack/src/lib/state.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/src/lib/case-create.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/hitl/answers.mjs`, `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/client.js`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `checks/gates/document-only.mjs`, `tests/lib/method/read.spec.mjs`, `tests/checks/gates/document-only.test.mjs`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify` (21 gates incl. `pack-install` PASS); `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test` (188 files, 1651/1651 PASS, 0 fail, 0 skipped); `pnpm test:mutants` (32/32 KILLED, M1–M32); `pnpm openspec:check` PASS
- 证据坐标: `tests/lib/method/read.spec.mjs`, `tests/checks/gates/document-only.test.mjs`, `checks/mutants/run.mjs#M30-M32`
- 先红检查: all 3 new test blocks (`caseFiles.stat`, `readTextResult`/`readJsonObject`, `no-silent-error-collapse`/`no-unchecked-json-deref`) failed RED before implementation
- 未执行的检查: none

## Deviation Register

- none: implementing planned scope of Issue 2 Change 1/3
