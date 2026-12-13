# Proposal: customization-legibility-and-formula-single-source

## Why

1. Fresh Coding Agents inheriting this repo lack a single customization architecture map ("Immutable Governance Kernel vs Five Orthogonal Customization Surfaces") and task-oriented SOPs for adding industry profiles, closed formulas/gates, or new simulation methods without violating repo gates (`.agents/` git ban in `checks/gates/hygiene.ts`, client 3-layer DAG in `checks/gates/verify-client-domain-graph.ts`, `lib/` 3-file boundary in `checks/gates/pack.ts`).
2. Extension points (presets, skills, formula IDs, gates, CLI verbs, Cockpit slots) are spread across multiple source files with no deterministic source-generated catalog or drift guard.
3. The What-If deterministic formula registry (`SHARED_FORMULAS` in `packages/bizsim-pack/src/shared/what-if.ts` vs `FORMULAS` in `packages/bizsim-pack/src/lib/calc.ts`) and default metric labels (`packages/bizsim-pack/src/cockpit/studio.ts` vs `packages/bizsim-pack/src/client/contract/what-if-calc.ts`) currently duplicate the same definitions in two places.

## 可观察断言

- 入口: `CONTEXT-MAP.md` → `docs/engineering/customization-architecture.md`、`pnpm catalog:check` 与 `bsim calc`
- 看到: Fresh Agent 可在 2 跳内直达定制架构地图与 3 份 SOP，源码生成扩展目录 `docs/reference/extension-catalog.generated.md` 与 live 源码 1:1 一致，且 `FORMULAS`、`WHAT_IF_FORMULAS` 与 `SHARED_FORMULAS`（及默认指标标签）均消费 `packages/bizsim-pack/src/shared/what-if.ts` 同一对象
- 反例: 若修改 `docs/reference/extension-catalog.generated.md`（例如删除 `calc.runway.v1` 行），`pnpm catalog:check` 与 `tests/contracts/extension-catalog.spec.ts` 立即红灯；若在 `packages/bizsim-pack/src/lib/calc.ts` 重新手抄 `FORMULAS` 字面量，`tests/contracts/extension-catalog.spec.ts` 单源断言红灯

## What Changes

- Converge `packages/bizsim-pack/src/shared/what-if.ts` as the single source of truth for What-If formulas, domain bounds, unit rules, and default English metric labels (`SHARED_METRIC_LABELS`), imported directly by `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, and `packages/bizsim-pack/src/client/contract/what-if-calc.ts`.
- Add `docs/engineering/customization-architecture.md` plus three task SOPs (`docs/engineering/sop-add-industry-profile.md`, `docs/engineering/sop-add-formula-or-gate.md`, `docs/engineering/sop-add-simulation-method.md`) and wire 2-hop links from `CONTEXT-MAP.md` and `docs/README.md` without tracking any `.agents/` files.
- Add deterministic source generator `tools/build/extension-catalog.ts` (`pnpm catalog:gen` / `pnpm catalog:check`), generate `docs/reference/extension-catalog.generated.md`, and guard both single-source formulas and zero catalog drift in `tests/contracts/extension-catalog.spec.ts`.
- 明确不做：不改动 `state.json` `SCHEMA_VERSION`（Wave 2），不引入 `SimulationMethod` 注册表或 `ctx.bizsim`（Wave 2），不落地 `multi-period-cashflow`（Wave 3），不注册 DSH Typed Tools（Wave 4），不向 Git 跟踪 `.agents/` 目录

## Capabilities

### New Capabilities

- none: documentation, source-generated catalog, and behavior-preserving single-source refactor (`x-conforms-to` declared)

### Modified Capabilities

- none: preserves existing `artifacts/scenarios` requirements (`x-conforms-to` declared)

## Impact

- Owner files: `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `tools/build/extension-catalog.ts`, `docs/engineering/customization-architecture.md`, `docs/engineering/sop-add-industry-profile.md`, `docs/engineering/sop-add-formula-or-gate.md`, `docs/engineering/sop-add-simulation-method.md`, `docs/reference/extension-catalog.generated.md`, `CONTEXT-MAP.md`, `docs/README.md`, `tools/README.md`, `package.json`, `checks/test/docs-suites.ts`, `tests/contracts/extension-catalog.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/doc-structure.spec.ts`, `tests/contracts/README.md`, `tests/checks/dev/docs-lane.test.ts`
- Compatibility: 100% backward-compatible; `calc`, `scenario` gate, and Decision Studio behavior remain bit-for-bit identical
- Acceptance: `pnpm build:pack && pnpm typecheck && pnpm catalog:check && pnpm test && pnpm test:client:whole && pnpm verify --strict-warnings`

## Decomposition

- source_issue: `2026-12-13-customization-legibility-and-formula-single-source`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 1 change delivers both Fresh Agent customization legibility (docs + source-generated catalog) and the prerequisite what-if formula single-source convergence without breaking external run protocols
- not_split_because: The source-generated extension catalog directly reflects the converged single-source formula registry; splitting would produce a transient dual-source inventory
- landing_order: Wave 1 of 4 (standalone first landing; prerequisite for 2026-12-13-simulation-method-registry-and-host-service)

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/what-if.ts`
- seam: distribution
- bounded question: How do we eliminate What-If formula/label duplication across host and client while giving Fresh Coding Agents a 2-hop customization map, 3 task SOPs, and a drift-checked source-generated catalog?
- adjacent contracts: `openspec/specs/artifacts/scenarios/spec.md`, `docs/engineering/surfaces.md`, `docs/engineering/plugin-authoring.md`
- evidence seam: `tests/contracts/extension-catalog.spec.ts`, `tests/lib/method/calc.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`
- not in scope: `state.json` schema bump (Wave 2), `SimulationMethod` registry (Wave 2), `multi-period-cashflow` (Wave 3), DSH Typed Tools (Wave 4)
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/what-if.ts`
- discovery entry: `CONTEXT-MAP.md`
- earliest capture layer: `tests/contracts/extension-catalog.spec.ts`
