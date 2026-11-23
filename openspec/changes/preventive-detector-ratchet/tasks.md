# Tasks

## 1. Harden AST rules, strict null coverage, live siblings, and mutants

- [x] 1.1 Write failing unit tests in `tests/checks/gates/document-only.test.mjs` and `tests/checks/gates/static-shapes.test.mjs` for tail sentinel fallthroughs, empty Map/Set returns, unguarded catch assignments, multi-statement `JSON.parse` derefs, and expanded `STRICT_FILES`
- [x] 1.2 Tighten `no-silent-error-collapse` and `no-unchecked-json-deref` in `checks/gates/document-only.mjs`, annotate `src/client/react.mjs`, and expand `STRICT_FILES` in `checks/gates/static-shapes.mjs`
- [x] 1.3 Remediate live hits in `packages/bizsim-pack/src/` (`gates/assessment.mjs`, `gates/sources.mjs`, `gates/scenario.mjs`, `gates/structure.mjs`, `pack-id.mjs`, `scripts/bsim/env.mjs`), rebuild `client.js`, and add regression mutants `M37`..`M42` in `checks/mutants/run.mjs` (covering AST rules, `assessment.mjs`, `manual.mjs`, `session-log.mjs`, and `digest.mjs`)
- [x] 1.4 Verify `node --test tests/checks/gates/*.test.mjs tests/lib/gates/*.spec.mjs`, `pnpm test:census`, `pnpm test:mutants`, `pnpm verify`, and complete independent review

## 2. Sighting

- [x] 2.1 Real entry: `node checks/gates/document-only.mjs` and `node checks/verify/typecheck.mjs` across full product tree
- [x] 2.2 Falsifier: newly added mutants (`M37`..`M42`) in `checks/mutants/run.mjs` are all `KILLED` and injected test cases trigger expected violations

## Delivery Record

- 外部行为: `document-only` AST linter 拦截尾跌落哨兵、`new Map()`/`new Set()` 吞错与多句未校验 `JSON.parse` 解引用；`static-shapes` `STRICT_FILES` 扩展覆盖 `Bug-227..247` 域/客户端模块（含 `client/react.mjs` 标注）；`gates/{assessment,sources,scenario,structure}.mjs`、`pack-id.mjs`、`env.mjs` 同类敞口收口；新增 `M37`..`M42` 回归 mutant
- 影响面: `checks/gates/document-only.mjs`, `checks/gates/static-shapes.mjs`, `checks/mutants/run.mjs`, `packages/bizsim-pack/src/client/react.mjs`, `packages/bizsim-pack/src/client/client.js`, `packages/bizsim-pack/src/lib/gates/assessment.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `tests/checks/gates/document-only.test.mjs`, `tests/checks/gates/static-shapes.test.mjs`, `tests/lib/gates/sources.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `node checks/gates/document-only.mjs`, `node checks/verify/typecheck.mjs`, `node --test tests/checks/gates/*.test.mjs tests/lib/gates/*.spec.mjs`, `pnpm test:census`, `pnpm test:mutants`, `pnpm verify`
- 证据坐标: `checks/gates/document-only.mjs`, `checks/gates/static-shapes.mjs`, `checks/mutants/run.mjs#M37-M42`, `tests/checks/gates/document-only.test.mjs`, `tests/checks/gates/static-shapes.test.mjs`
- 先红检查: `node --test tests/checks/gates/document-only.test.mjs tests/checks/gates/static-shapes.test.mjs` -> FAIL (`actual: ''` on `catch { return new Map(); }`; `STRICT_FILES must include ...settings.mjs`)
- 未执行的检查: none

## Deviation Register

- none: scoped to `2026-11-24-preventive-detector-ratchet`
