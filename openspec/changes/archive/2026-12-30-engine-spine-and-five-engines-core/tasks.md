# Tasks

## 1. Milestone A — Open-Closed Spine, Unit Primitives, Cross-Engine Rerun/Diff, and Auth-Locked `bsim method set`

- [x] 1.1 Write red-first tests for shared `primitives.ts` (duration scalars vs period rates, SMB count denominators, ISO currencies, `roundHalfAway`, `ceilExact`, `resolvePayback`), auth-locked `bsim method set`, cross-engine `bsim rerun`/`bsim diff`, and `deriveGateHints` with `methodId`
- [x] 1.2 Implement `primitives.ts`, `method-kit.ts`, `NodeSimulationMethod` v2, close all Node/CLI/studio/workspace two-method leaks, add `method-set.ts` and `bsim method set`, update `rerun.ts` (`state.json` snapshot) and `IterationMetricChange.source`, and register `T-038` in `openspec/triggers.md`
- [x] 1.3 Verify Milestone A tests turn green and `module-surface.spec.ts` (zero `src/lib` value cycles, pinned `state.ts` exports) passes

## 2. Milestone B — Three New SMB Deterministic Simulation Engines (`funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`)

- [x] 2.1 Write red-first unit, conservation, reverse-breakeven, and scenario-gate tests for `funnel-cohort`, `inventory-working-capital`, and `pricing-channel-mix`
- [x] 2.2 Implement shared zero-Node engines and Node calc/gate/studio/projection/crosscheck/panel/diff adapters for all three methods, register them in shared/Node registries and `ARTIFACT_SCHEMA_REGISTRY` (30 entries), and verify all engine suites pass
- [x] 2.3 Add curated conservation/guard mutants for all three new engines and `bsim method set` in `checks/mutants/run.ts` and verify `pnpm test:mutants` kills them

## 3. Milestone C — `ENGINE.md` Manifests, Generator Gate, `bsim methods` CLI, and Docs/Catalog Sync

- [x] 3.1 Write red-first tests for `method-manifests.ts --check` (freshness, frontmatter validation, drift/symlink rejection) and `bsim methods [--json] [--describe <id>]`
- [x] 3.2 Author all five `ENGINE.md` files, implement `method-manifests.ts`, wire `--check` into `checks/gates/pack.ts` and input hashing into `tools/build/pack.ts`, emit tracked `manifests.generated.ts` and `guides.generated.ts`, add `bsim methods` CLI, regenerate `extension-catalog.generated.md`, build pack, and sync `docs/reference/spec-trace.md` and READMEs

## 4. Sighting & Closeout Verification

- [x] 4.1 Real entry: run `bsim methods --json`, `bsim methods --describe funnel-cohort`, `bsim method set`, `bsim calc`, and `bsim check --gate scenario` end-to-end on real temp cases across all five methods; record observable output
- [x] 4.2 Falsifier: tamper with an `ENGINE.md` frontmatter field and verify `pack` gate fails; tamper with a conservation invariant and verify `bsim check --gate scenario` fails; restore cleanly
- [x] 4.3 Run `pnpm verify:closeout`, `pnpm test:client:whole`, `pnpm test:mutants` (targeted/full), refresh `Delivery Record` via `pnpm closeout -- --sync-record`, run fresh-context dual-axis review, and close atomically

## Delivery Record

- 外部行为: Open-closed 5-engine simulation spine (`what-if`, `multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`), `ENGINE.md` manifest generator + `bsim methods`, auth-locked pre-authorization `bsim method set` (`v14`), cross-engine `bsim rerun`/`bsim diff`, and trigger `T-038`.
- 影响面: `_backlog/issues/2026-12-29-01-engine-spine-and-five-engines-core.md`, `checks/gates/pack.ts`, `checks/gates/workspace.ts`, `checks/mutants/baseline.json`, `checks/mutants/run.ts`, `docs/reference/extension-catalog.generated.md`, `openspec/triggers.md`, `package.json`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/method.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/README.md`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/lib/basis-render.ts`, `packages/bizsim-pack/src/lib/brief-crosscheck.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/src/lib/iteration-diff.ts`, `packages/bizsim-pack/src/lib/method-set.ts`, `packages/bizsim-pack/src/lib/methods/funnel-cohort.ts`, `packages/bizsim-pack/src/lib/methods/guides.generated.ts`, `packages/bizsim-pack/src/lib/methods/inventory-working-capital.ts`, `packages/bizsim-pack/src/lib/methods/method-kit.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/pricing-channel-mix.ts`, `packages/bizsim-pack/src/lib/methods/registry.ts`, `packages/bizsim-pack/src/lib/methods/types.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/panel-render.ts`, `packages/bizsim-pack/src/lib/scenario-render.ts`, `packages/bizsim-pack/src/methods-specs/funnel-cohort/ENGINE.md`, `packages/bizsim-pack/src/methods-specs/inventory-working-capital/ENGINE.md`, `packages/bizsim-pack/src/methods-specs/multi-period-cashflow/ENGINE.md`, `packages/bizsim-pack/src/methods-specs/pricing-channel-mix/ENGINE.md`, `packages/bizsim-pack/src/methods-specs/what-if/ENGINE.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/shared/artifact-schemas.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/shared/methods/funnel-cohort.ts`, `packages/bizsim-pack/src/shared/methods/inventory-working-capital.ts`, `packages/bizsim-pack/src/shared/methods/manifests.generated.ts`, `packages/bizsim-pack/src/shared/methods/pricing-channel-mix.ts`, `packages/bizsim-pack/src/shared/methods/primitives.ts`, `packages/bizsim-pack/src/shared/methods/registry.ts`, `packages/bizsim-pack/src/shared/methods/types.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/checks/gates/method-manifests.test.ts`, `tests/checks/README.md`, `tests/cli/adversarial-matrix.e2e.ts`, `tests/cli/surface.e2e.ts`, `tests/contracts/artifact-schema-registry.spec.ts`, `tests/lib/method/funnel-cohort.spec.ts`, `tests/lib/method/inventory-working-capital.spec.ts`, `tests/lib/method/pricing-channel-mix.spec.ts`, `tests/lib/method/primitives-and-method-set.spec.ts`, `tests/lib/method/simulation-methods.spec.ts`, `tests/lib/README.md`, `tests/lib/run/failure-rerun.e2e.ts`, `tools/build/method-manifests.ts`, `tools/build/pack.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / protocol / gate / CLI exit / rule drift
- 选层理由: Unit/gate/CLI suites plus `pack` manifest gate and mutation checks directly exercise deterministic math, accounting conservation, auth-locked state mutation, and manifest freshness; a static check alone cannot prove runtime conservation or lock guards.
- 台阶: 2
- 实际跑了什么: `pnpm verify --strict-warnings` (PASS); `pnpm test` (PASS)
- 证据坐标: `openspec/changes/engine-spine-and-five-engines-core/`, `checks/mutants/baseline.json` (93/93), `tests/lib/method/{primitives-and-method-set,funnel-cohort,inventory-working-capital,pricing-channel-mix}.spec.ts`, `tests/checks/gates/method-manifests.test.ts`
- 先红检查: Milestone A (`primitives-and-method-set.spec.ts` RED -> GREEN), Milestone B (`funnel-cohort.spec.ts`, `inventory-working-capital.spec.ts`, `pricing-channel-mix.spec.ts`, `M90`–`M93` RED -> GREEN), Milestone C (`method-manifests.test.ts` RED -> GREEN)
- 未执行的检查: none
- 删除项: Removed hardcoded two-method `if (method === 'multi-period-cashflow')` / dual-file branches across `navigation.ts`, `scenario-render.ts`, `brief-crosscheck.ts`, `panel-render.ts`, `iteration-diff.ts`, `pack.ts`, `gate-hints.ts`, and `cockpit/studio.ts` by consolidating dispatch behind `NodeSimulationMethod` v2.

## Deviation Register

- none: implementation follows approved proposal and design without deviations.
