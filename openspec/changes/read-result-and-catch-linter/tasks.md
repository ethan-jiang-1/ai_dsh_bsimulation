# Tasks

## 1. Red tests, ReadResult kernel, caller cleanup, and AST linter rules

- [ ] 1.1 Write failing red tests first: `caseFiles.stat` propagating `GrammarError` (`G18`) + `readTextResult`/`readJsonObject` discrimination in a `tests/lib/method/` spec suite, plus positive/negative AST tests for `no-silent-error-collapse` and `no-unchecked-json-deref` in `tests/checks/gates/document-only.test.mjs`
- [ ] 1.2 Implement `readTextResult`, `parseJsonObject`, `readJsonObject` (`ReadResult`: `ok | absent | escaped | corrupt | unreadable`) in `packages/bizsim-pack/src/lib/read.mjs`, and fix `caseFiles.stat` to return `null` only on `ENOENT`/`ENOTDIR`
- [ ] 1.3 Audit and close all 45 unguarded `catch -> null/false/[]/{}` blocks and 8 raw `JSON.parse(...).prop` dereferences across `packages/bizsim-pack/src/` and `packages/bizsim-pack/scripts/bsim/` via `ReadResult`/`readJsonObject` or explicit `error?.code`/`GrammarError` discrimination
- [ ] 1.4 Implement `no-silent-error-collapse` and `no-unchecked-json-deref` in `checks/gates/document-only.mjs`, register the new read spec in `tests/lib/README.md` and `checks/test/suite-census.json`, add wiring mutants in `checks/mutants/run.mjs`, and re-cut `0.5.6` with `pnpm export-dist`

## 2. Sighting & verification

- [ ] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree
- [ ] 2.2 Falsifier: restore raw `catch { return null; }` in `caseFiles.stat` or add raw `JSON.parse(x).items` in a product file; verify unit tests and `document-only` fail red, then restore

## Delivery Record

- 外部行为: planned — discriminate read outcomes (`ok | absent | escaped | corrupt | unreadable`) in `read.mjs`, propagate `GrammarError` from `caseFiles.stat`, eliminate bare `JSON.parse(...).prop` crashes and unguarded catch collapse, and enforce `no-silent-error-collapse` + `no-unchecked-json-deref` in `document-only`.
- 影响面: `packages/bizsim-pack/src/lib/read.mjs`, `checks/gates/document-only.mjs`, `tests/checks/gates/document-only.test.mjs`, `checks/mutants/run.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not run
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: `pnpm verify`, `pnpm test`, `pnpm test:mutants` (open phase; run on Beat 2 apply)

## Deviation Register

- none: implementing planned scope of Issue 2 Change 1/3
