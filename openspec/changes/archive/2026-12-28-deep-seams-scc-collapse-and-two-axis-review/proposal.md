# Proposal: deep-seams-scc-collapse-and-two-axis-review

## Why

Live AST import-graph auditing (`HEAD` `252bcdd9`) found a 38-file static value cycle (SCC) in `packages/bizsim-pack/src/lib/` caused solely by `state.ts` statically importing `deriveCompass` from `navigation.ts`, a 2-file cycle `gates/read-state.ts <-> gates/record.ts`, 4 reverse layering edges from `src/lib/` into `../host/` and `../cockpit/`, cross-layer callers bypassing `src/lib/brief.ts`, and a flat `closeout.ts#renderReviewPacket` checklist lacking explicit Dual-Axis Fresh-Context Review (`Spec & Behavioral Truth` vs `Engineering Standards & Code Smells`).

## 可观察断言

- 入口: `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/lib/tamper-audit.ts`, `tools/openspec/closeout.ts#renderReviewPacket`, and `tests/contracts/module-surface.spec.ts`
- 看到: `src/lib/` has `0` static value import cycles (Tarjan SCC) and `0` imports into `../host/`, `../cockpit/`, or `../client/`; `state.ts` keeps its exact pinned export surface; `GATE_LIST <= 32`; `pnpm closeout -- --review-packet <change>` outputs Dual-Axis Fresh-Context Review (`<= 400 words` per axis) with Guard Decision Table falsification and non-vacuous test checks.
- 反例: Reintroducing a value cycle or reverse edge in `src/lib/` turns `tests/contracts/module-surface.spec.ts` red; removing dual-axis headings from `renderReviewPacket` turns `tests/checks/openspec/closeout.test.ts` red; breaking `isTransitionAllowed`, `validateState`, or `mutateState` revision increment kills `M76`, `M77`, and `M78`.

## What Changes

- Extract `packages/bizsim-pack/src/lib/state-core.ts` (zero `navigation.ts` dependency), keep `mutateStateWithAudit`/`mutateState`/`writeCurrent` in `state.ts` with `export * from './state-core.ts'`, rewire 42 `src/lib/` importers to `state-core.ts`, break `gates/read-state.ts <-> gates/record.ts`, rewire 8 read-only `ledger.ts` importers directly to `decisions.ts`, and extract `packages/bizsim-pack/src/lib/trace-read.ts` (re-exported from `trace.ts`) for `gates/{pev,trace}.ts` and `trajectory-diagnose.ts`.
- Extract `packages/bizsim-pack/src/lib/tool-trace-rules.ts` (deps only `shell.ts` and `value.ts`), re-export from `host/trace-log.ts`, rewire `tamper-audit.ts` and `trajectory-diagnose.ts`, remove static `../cockpit/{process,studio}.ts` imports from `trajectory-diagnose.ts`, and inject projectors in `probes/analyze/trajectory.ts` and `tests/lib/evidence/trajectory-diagnose.spec.ts`.
- Re-export `ReadinessMissingItem`, `ReadinessSummary`, and `adoptionGuardsRejection` from `src/lib/brief.ts`; rewire `cockpit/projection.ts` and `hitl/egress.ts`; update `src/README.md`, `checks/gates/openspec.ts`, and `checks/mutants/run.ts` (`M76`/`M77`).
- Add AST zero-cycle and zero-reverse-edge tests to `tests/contracts/module-surface.spec.ts` (no 33rd gate).
- Upgrade `tools/openspec/closeout.ts#renderReviewPacket` to Dual-Axis Fresh-Context Review + update `tests/checks/openspec/closeout.test.ts`.
- Internalize durable lessons in `openspec/methods/issues-to-openspec.md`, `docs/engineering/code-discipline.md`, `docs/engineering/evaluation.md`, and root `AGENTS.md` (`<= 100` lines).
- 明确不做：不改变 `state.json` schema 或外部产品行为；不修改 `vendor/dsh/` 或 `probes/eval/oracle.ts`；不新增第 33 个 gate。

## Capabilities

### New Capabilities

- none: skip_specs + x-conforms-to

### Modified Capabilities

- none: skip_specs + x-conforms-to

## Impact

- Owner files: `packages/bizsim-pack/src/lib/{state-core,state,tool-trace-rules,tamper-audit,trajectory-diagnose,brief}.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `probes/analyze/trajectory.ts`, `checks/gates/openspec.ts`, `checks/mutants/run.ts`, `tools/openspec/closeout.ts`, `tests/contracts/module-surface.spec.ts`, `tests/checks/openspec/closeout.test.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `docs/engineering/{code-discipline,evaluation}.md`, `openspec/methods/issues-to-openspec.md`, `AGENTS.md`
- Compatibility: `state.ts` and `host/trace-log.ts` keep 100% backward-compatible export surfaces; `probes/eval/oracle.ts` untouched (`diag.smells` unchanged)
- Acceptance: `pnpm build:pack`, targeted vitest suites, `M76`/`M77`/`M78` mutant kills, `pnpm verify --strict-warnings` (32/32)

## Decomposition

- source_issue: `2026-12-28-deep-seams-scc-collapse-and-two-axis-review`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: SCC collapse, reverse-edge elimination, `brief.ts` facade alignment, and dual-axis review upgrade all enforce the same engineering foundation (`skip_specs: true`) and self-verify together under the new review packet.
- not_split_because: splitting would add duplicate closeout overhead without separating any external contract boundary.
- landing_order: Wave 1 -> Wave 2 -> Wave 3 -> Wave 4

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/` & `tools/openspec/closeout.ts`
- seam: state
- bounded question: can `src/lib/` reach zero value cycles and zero reverse layering edges while keeping all public export surfaces intact and zero new gates?
- adjacent contracts: `tests/contracts/module-surface.spec.ts`, `checks/gates/openspec.ts`, `checks/mutants/run.ts`, `tests/checks/openspec/closeout.test.ts`
- evidence seam: AST Tarjan SCC & import direction assertions in `tests/contracts/module-surface.spec.ts` + mutant kills `M76`/`M77`/`M78` + `closeout.test.ts`
- not in scope: `vendor/dsh/`, `probes/eval/oracle.ts`, `state.json` schema changes, new 33rd gate
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/{state-core,tool-trace-rules}.ts` & `tools/openspec/closeout.ts`
- discovery entry: `tests/contracts/module-surface.spec.ts`
- earliest capture layer: L0 / L3 contract tests
