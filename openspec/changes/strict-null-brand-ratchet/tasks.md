# Tasks

## 1. Strict-null gate tests, JSDoc brands, assertNever, and closure fixes

- [ ] 1.1 Write failing red tests first: `checkStaticShapes` failing on unguarded `strictNullChecks` null dereferences when `strictFiles` is checked in `tests/checks/gates/static-shapes.test.mjs`, and `assertNever` throwing on unexpected values in `tests/lib/method/read.spec.mjs`
- [ ] 1.2 Add JSDoc `@typedef` branded path types (`CaseRootPath`, `WorkspaceRootPath`, `ContainedPath`), discriminated `ReadResult` typedefs, and `assertNever` helper in `packages/bizsim-pack/src/lib/`, and resolve all `strictNullChecks` errors across the 10 `STRICT_FILES` core boundary modules and their closure
- [ ] 1.3 Export `STRICT_FILES` (10 core boundary modules) and run the pass-2 `strictNullChecks` check in `checks/gates/static-shapes.mjs` using a shared `runTsc` helper; add wiring mutants in `checks/mutants/run.mjs`

## 2. Sighting & verification

- [ ] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree after `export-dist` re-cut
- [ ] 2.2 Falsifier: verify `STRICT_FILES` `strictNullChecks` pass and `assertNever` mutants go red when broken and green when restored (`M33`–`M34`)

## Delivery Record

- 外部行为: planned — enforce `strictNullChecks` over `STRICT_FILES` (10 core boundary modules) in `static-shapes`, add `@typedef` branded path and discriminated `ReadResult` types plus `assertNever`, and fix nullable signature / null-access bugs across the strict closure.
- 影响面: `checks/gates/static-shapes.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/read.mjs`, `tests/checks/gates/static-shapes.test.mjs`, `checks/mutants/run.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not run
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: `pnpm verify`, `pnpm test`, `pnpm test:mutants` (open phase; run on Beat 2 apply)

## Deviation Register

- none: implementing planned scope of Issue 2 Change 2/3
