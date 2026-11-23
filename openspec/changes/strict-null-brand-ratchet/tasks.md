# Tasks

## 1. Strict-null gate tests, JSDoc brands, assertNever, and closure fixes

- [x] 1.1 Write failing red tests first: `checkStaticShapes` failing on unguarded `strictNullChecks` null dereferences when `strictFiles` is checked in `tests/checks/gates/static-shapes.test.mjs`, and `assertNever` throwing on unexpected values in `tests/lib/method/read.spec.mjs`
- [x] 1.2 Add JSDoc `@typedef` branded path types (`CaseRootPath`, `WorkspaceRootPath`, `ContainedPath`), discriminated `ReadResult` typedefs, and `assertNever` helper in `packages/bizsim-pack/src/lib/`, and resolve all `strictNullChecks` errors across the 10 `STRICT_FILES` core boundary modules and their closure
- [x] 1.3 Export `STRICT_FILES` (10 core boundary modules) and run the pass-2 `strictNullChecks` check in `checks/gates/static-shapes.mjs` using a shared `runTsc` helper; add wiring mutants in `checks/mutants/run.mjs`

## 2. Sighting & verification

- [ ] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree after `export-dist` re-cut
- [x] 2.2 Falsifier: verify `STRICT_FILES` `strictNullChecks` pass and `assertNever` mutants go red when broken and green when restored (`M33`–`M34`)

## Delivery Record

- 外部行为: enforce `strictNullChecks` over `STRICT_FILES` (10 core boundary modules) in `static-shapes`, add `@typedef` branded path and discriminated `ReadResult` types plus `assertNever`, and fix nullable signature / null-access bugs across the strict closure.
- 影响面: `checks/gates/static-shapes.mjs`, `checks/mutants/run.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/gates/agent-pack.mjs`, `packages/bizsim-pack/src/lib/gates/basis.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/value.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `tests/checks/gates/static-shapes.test.mjs`, `tests/lib/method/read.spec.mjs`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node checks/verify/typecheck.mjs` PASS; `tests/checks/gates/static-shapes.test.mjs` + `tests/lib/method/read.spec.mjs` (12/12 PASS); `verify:fast` (18/19 gates before re-cut, only `release` awaited `export-dist`)
- 证据坐标: `tests/checks/gates/static-shapes.test.mjs`, `tests/lib/method/read.spec.mjs`, `checks/mutants/run.mjs#M33-M34`
- 先红检查: both `strictFiles` and `assertNever` tests failed RED before implementing `STRICT_FILES` and `assertNever`
- 未执行的检查: `pnpm verify`, `pnpm test`, `pnpm test:mutants` (queued immediately after `export-dist` re-cut)

## Deviation Register

- none: implementing planned scope of Issue 2 Change 2/3
