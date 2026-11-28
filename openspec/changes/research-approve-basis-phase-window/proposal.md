# Proposal: research-approve-basis-phase-window

## Why

In a real run declaring `public_research` (`BUG-314`), the Lead rightly waited until the `basis` phase to assign concrete `B-*` IDs (`validatePlan` requires `gap_basis_refs` referencing `B-*` IDs) before compiling `research/plan.json` and calling `./bin/bsim research approve`. However, `DECISION_PHASES.research_approve` in `packages/bizsim-pack/src/lib/ledger.mjs` only allowed `['intake', 'framed']`, rejecting `basis` with `research_approve is recorded at intake or framed (current: basis)` even though `bsim research record` already allows `['intake', 'framed', 'basis']` and phase advance is irreversible, causing a workflow deadlock.

## 可观察断言

- 入口: `./bin/bsim research plan <run>` 后在 `basis` 阶段执行 `./bin/bsim research approve <run> --plan <id>`
- 看到: `basis` 阶段且 `basis_authorize` 之前可成功审批公开研究批次并继续 `record` 与更新 Basis，而推进到 `simulated` 及之后阶段仍严格拒绝 `research_approve`。
- 反例: 若 `DECISION_PHASES.research_approve` 移除 `'basis'`，`tests/lib/method/research.e2e.mjs` (`research plan and approve succeed in basis phase before basis_authorize`) 必红。

## What Changes

- Expand `DECISION_PHASES.research_approve` in `packages/bizsim-pack/src/lib/ledger.mjs` to `['intake', 'framed', 'basis']` while keeping post-basis phases (`simulated` onward) closed.
- Align `docs/architecture/run-state.md`, `presets/lead/skills/basis/SKILL.md`, `presets/lead/skills/intake/SKILL.md`, and `scaffold/templates/run/reference/OPERATIONS.md` so Basis-phase public research approval is documented consistently (+ `snapshots/surface/assembled.json`).
- Add end-to-end regression coverage in `tests/lib/method/research.e2e.mjs` verifying `intake` -> `framed` -> `basis` -> `plan` -> `approve` -> `record` -> `basis_authorize` and rejecting post-`basis` approval.
- 明确不做：不放宽 `simulated` 及以后阶段的 `research_approve` 或 `web_fetch` 限制，也不取消 `validatePlan` 对 `gap_basis_refs` 的 `B-*` 校验。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: Expand pre-simulation `research_approve` window in `Current research is one approved, frozen batch` from `intake|framed` to `intake|framed|basis`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ledger.mjs`, `docs/architecture/run-state.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `snapshots/surface/assembled.json`, `tests/lib/method/research.e2e.mjs`
- Compatibility: preserves `intake` and `framed` research approvals and keeps post-authorization phases (`simulated`..`closed`) locked.
- Acceptance: `research.e2e.mjs`, `egress.spec.mjs`, `cockpit.e2e.mjs`, `presets.spec.mjs`, `surface.spec.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS.

## Decomposition

- source_issue: `BUG-314-research-approve-phase-deadlock-in-basis`
- change_count: 1
- this_change: research-approve-basis-phase-window
- carried_issues: none
- why_this_many: Single phase-window constant (`DECISION_PHASES.research_approve`) and its synchronized run-state/skill documentation.
- not_split_because: Code window and doc/skill guidance describe the exact same pre-authorization rule verified by one lifecycle test.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ledger.mjs`
- seam: protocol
- bounded question: Which pre-authorization phases permit recording `research_approve` when `research/plan.json` binds to `B-*` refs?
- adjacent contracts: `research record` (`scripts/bsim/commands/research.mjs`), `webEgressDecision` (`src/hitl/egress.mjs`), `basis` & `intake` skills
- evidence seam: `tests/lib/method/research.e2e.mjs`
- not in scope: altering `web_search` ban, `url` exact-match guard, or post-authorization mutability
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/ledger.mjs` (`DECISION_PHASES`)
- discovery entry: `bsim research approve <run> --plan <id>`
- earliest capture layer: `tests/lib/method/research.e2e.mjs`
