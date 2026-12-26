# Proposal: gate-hints-plan-and-skill-contract-parity

## Why

The 2026-12-26 whole-repo audit found one runtime repair-hint path bug (`BUG-1210`) and five shipped skill/preset/scaffold parity drifts (`BUG-1211`) in the same `doc-runtime-parity-gap` contract family:

- **BUG-1210**: `GATE_DEFAULTS.plan` in `packages/bizsim-pack/src/lib/gate-hints.ts` points to nonexistent `candidates/C*/CANDIDATE.md` instead of `candidates/C*/PLAN.md`.
- **BUG-1211**: `reference/method-library.md` omits `domain-analysis` and `multi-period-cashflow`; `simulate/SKILL.md` vs `synthesize/SKILL.md` disagree on drafting `assessment/ASSESSMENT.md` and `assessment/DECISIONS.md` before PEV-A validation; `critic/preset.patch.yml` and `critic/skills/red-team/SKILL.md` treat `assessment/` and `panel/` as unconditional inputs; `journal.md` and `reference/OWNERS.md` claim `newest on top` and `any role` instead of `ledger.ts` bottom-append and `role-guard.ts` Lead/`bsim` ownership; `start/SKILL.md` omits `--authorize-candidates` and `intake/SKILL.md` omits kickoff-briefing / plain-language H0 header parity.

## 可观察断言

- 入口: `deriveGateHints('plan', [...])` and the shipped files under `packages/bizsim-pack/{presets,scaffold}/`
- 看到: `deriveGateHints('plan', [...])` names `candidates/C*/PLAN.md` (zero `CANDIDATE.md` references); `method-library.md` lists `domain-analysis` and `multi-period-cashflow`; `simulate`/`synthesize` agree on drafting `assessment/ASSESSMENT.md` & `DECISIONS.md` before PEV-A validation; Critic docs mark `assessment/` and `panel/` as optional/when drafted; `journal.md` & `OWNERS.md` state bottom-append and Lead/`bsim` ownership; `start`/`intake` align on `--authorize-candidates`, kickoff briefing, and plain-language H0 header (`确认问题` / `"Frame"`).
- 反例: Reverting `gate-hints.ts` or the carrier updates makes each bug card's named regression in `tests/contracts/preset-instruction-truth.spec.ts` fail red.

## What Changes

- Update `packages/bizsim-pack/src/lib/gate-hints.ts:243` (`candidates/C*/CANDIDATE.md` -> `candidates/C*/PLAN.md`).
- Add `domain-analysis` and `multi-period-cashflow` rows to `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`.
- Align `simulate/SKILL.md` and `synthesize/SKILL.md` on drafting `assessment/ASSESSMENT.md` & `assessment/DECISIONS.md` before PEV-A validation while `synthesize` finalizes `DECISION.json`, brief, and H1.
- Clarify `assessment/` & `panel/` are read when already drafted / if present in `presets/critic/preset.patch.yml` and `presets/critic/skills/red-team/SKILL.md`.
- Update `scaffold/templates/run/journal.md` and `scaffold/templates/run/reference/OWNERS.md` to bottom-append and Lead/`bsim`-only writes.
- Align `start/SKILL.md` (`--authorize-candidates`, staying `<= 6,270 B`) and `intake/SKILL.md` (kickoff briefing + `确认问题` / `"Frame"` H0 header).
- Record refreshed surface snapshots (`pnpm surface:record`).
- Add two permanent regression tests in `tests/contracts/preset-instruction-truth.spec.ts`.
- 明确不做：不修改 `vendor/dsh/`，不放松任何既有字节预算或契约断言，不改动 `panelist` 配额（已延后至 Wave 1 独立设计与迁移计划）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/scaffold/templates/run/journal.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md`, `tests/contracts/preset-instruction-truth.spec.ts`, and any updated `snapshots/surface/` files
- Compatibility: Zero runtime schema changes; all existing `preset-instruction-truth.spec.ts`, `kickoff-briefing.spec.ts`, and `presets.spec.ts` assertions remain green.
- Acceptance: `pnpm build:pack && pnpm surface:record && pnpm probe:surface-audit && pnpm test:spec && pnpm test:e2e && pnpm test:checks && pnpm probe:eval -- --self-check`, per-card `pnpm backlog:prove-red`, and mandatory fresh read-only subagent review.

## Decomposition

- source_issue: `BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1211-skill-and-scaffold-order-method-journal-drift`
- why_this_many: Both bugs share one contract family (`doc-runtime-parity-gap`) under `agent/orchestration::Shipped carriers stay aligned with phase and gate contracts`.
- not_split_because: One coherent carrier-parity change with independent per-card permanent regressions and reverse patches.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gate-hints.ts`
- seam: gate
- bounded question: Do runtime gate repair hints and shipped presets/skills/scaffold templates match the exact artifact paths, method catalog, phase ordering, optional inputs, and write guards enforced at runtime?
- adjacent contracts: `agent/orchestration::Shipped carriers stay aligned with phase and gate contracts`, `R-015`, `R-018`
- evidence seam: `tests/contracts/preset-instruction-truth.spec.ts` + `pnpm probe:surface-audit` + `pnpm probe:eval -- --self-check`
- not in scope: `panelist` quota removal, `EXECUTE.md` retirement, H1 freeze, organic eval track, `vendor/dsh/`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gate-hints.ts`
- discovery entry: `deriveGateHints` and shipped preset/skill/scaffold carriers
- earliest capture layer: `tests/contracts/preset-instruction-truth.spec.ts`
