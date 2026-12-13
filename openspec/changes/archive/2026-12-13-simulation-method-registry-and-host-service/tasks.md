# Tasks

## 1. Three-Layer Registry & v12 State

- [x] 1.1 Write failing unit/contract tests in `tests/lib/method/simulation-methods.spec.ts` covering shared/node method registration, duplicate/unknown fail-closed errors, `state.json` v12 `simulation` field, `v7..v11` read-only fallback, and `createBizSimHostService`.
- [x] 1.2 Implement `packages/bizsim-pack/src/shared/methods/{types,what-if,registry}.ts`, `packages/bizsim-pack/src/lib/methods/{types,studio-helpers,what-if,registry}.ts`, and `packages/bizsim-pack/src/client/decision/studio-labs.tsx`; wire `state.ts` (`RUN_SCHEMA_VERSION = 12`), `init.ts`, `scripts/bsim/commands/{calc,lifecycle}.ts`, `gates/{scenario,structure}.ts`, `cockpit/studio.ts`, and `client/decision/decision-studio.tsx`.

## 2. Host Cordis Service, Catalog, Docs & Tests

- [x] 2.1 Implement `packages/bizsim-pack/src/host/bizsim-service.ts`, register `ctx.provide('bizsim', service)` in `packages/bizsim-pack/src/index.ts`, and add Cordis lifecycle/dispose test in `tests/contracts/dsh-plugin-lifecycle.spec.ts` + Studio lab registry assertion in `tests/contracts/cockpit-studio.spec.ts`.
- [x] 2.2 Wire `tools/build/extension-catalog.ts` to registered simulation methods, regenerate `docs/reference/extension-catalog.generated.md`, update `v12` touchpoints (`snapshots/`, `openspec/changes/archive/STATUS.md`, canonical docs, module maps, `docs/reference/spec-trace.md`, `checks/quality/coverage-baseline.json`).

## 3. Sighting

- [x] 3.1 Real entry: `bsim init --method what-if`, `bsim calc`, `bsim check --gate scenario`, Cockpit Studio render, and real `CordisContext` plugin mount (`ctx.get('bizsim')`).
- [x] 3.2 Falsifier: verify duplicate method ID, unknown method lookup, invalid `--method` on `bsim init`, tampered `state.simulation`, and missing doc-map / spec-trace / catalog sync fail closed, then restore green.

## Delivery Record

- 外部行为: 新增三层同构 `SimulationMethod` 注册表（共享 `src/shared/methods/`、Node `src/lib/methods/`、Cockpit `STUDIO_LABS`）并将 `what-if` v1 包装为默认方法；`state.json` 升级至 `RUN_SCHEMA_VERSION = 12` 并写入 `simulation: { method, method_version }`（对 `v7..v11` 旧案例保持只读兼容、`R-028` 绝不自动改写）；`packages/bizsim-pack/src/index.ts` 通过 Cordis `ctx.provide('bizsim', service)` 注册零依赖 `ctx.bizsim` 服务并保持 `{ name, Config, apply }` 导出形态与卸载清理；`tools/build/extension-catalog.ts` 动态输出已注册模拟方法清单。
- 影响面: `packages/bizsim-pack/src/shared/methods/`, `packages/bizsim-pack/src/lib/methods/`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/init.ts`, `packages/bizsim-pack/src/lib/gates/scenario.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/decision/studio-labs.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `tools/build/extension-catalog.ts`, `checks/mutants/run.ts`, `checks/quality/coverage-baseline.json`, `docs/`, `openspec/specs/`, `snapshots/session/lead-bsim-init/workspace.expected/`, `tests/`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: method dispatch drift / v7-v11 legacy breakage / client DAG cycle / Cordis export leakage or dispose leak
- 选层理由: Real Cordis Context lifecycle (`tests/contracts/dsh-plugin-lifecycle.spec.ts`), full Node & client Vitest suites, real React `decisionDocument` render (`cockpit-studio.spec.ts`), snapshot replay (`snapshot-scenarios.e2e.ts`), and `pnpm verify --strict-warnings` verify every changed seam without live model keys.
- 台阶: Step 1-4 (export guard, behavior specs, Cordis provide/dispose lifecycle, REAL composition & snapshot replay)
- 实际跑了什么: `pnpm build:pack` PASS, `pnpm typecheck` PASS, `pnpm lint` PASS, `pnpm dup` PASS (0 clones across 296 files), `pnpm catalog:check` PASS, `pnpm test:client:whole` PASS (6/6 files, 43/43 tests), targeted Vitest suites (`tests/lib/method/simulation-methods.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/host-exports.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/contracts/extension-catalog.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/evidence/snapshot-scenarios.e2e.ts`, `tests/lib/cockpit/cockpit.e2e.ts`, `tests/lib/run/navigation.e2e.ts`, `tests/lib/run/state.e2e.ts`) PASS, and full `pnpm test` + `pnpm verify --strict-warnings` run before/after archive closeout.
- 证据坐标: `tests/lib/method/simulation-methods.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/host-exports.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/evidence/snapshot-scenarios.e2e.ts`
- 先红检查: Duplicate method ID registration, unknown method lookup, invalid `bsim init --method nonexistent-method`, tampered `state.simulation`, and version mismatch fail closed in `tests/lib/method/simulation-methods.spec.ts`; `validateState` complexity limit (>40) caught red and resolved cleanly before green.
- 未执行的检查: none

## Deviation Register

- `checks/mutants/run.ts`: Re-anchored `M57` file path from `decision-studio.tsx` to `studio-labs.tsx` after moving `WhatIfLab` into `src/client/decision/studio-labs.tsx`; all other invariants and mutant proofs remain intact.
