# Tasks

## 1. RED Test & Implementation

- [x] 1.1 Add `research plan and approve succeed in basis phase before basis_authorize` to `tests/lib/method/research.e2e.mjs` and verify RED before editing `src/`.
- [x] 1.2 Add `'basis'` to `DECISION_PHASES.research_approve` in `packages/bizsim-pack/src/lib/ledger.mjs`.
- [x] 1.3 Align `docs/architecture/run-state.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, and `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, then run `pnpm surface:record`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim research approve` succeeds at `basis` before `basis_authorize` and fails at `simulated`.
- [x] 2.2 Falsifier: remove `'basis'` from `DECISION_PHASES.research_approve`; `tests/lib/method/research.e2e.mjs` (`research plan and approve succeed in basis phase before basis_authorize`) fails RED (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: `bsim research approve` 在 `basis` 阶段（`basis_authorize` 之前）允许审批绑定 `B-*` 编号的 `research/plan.json` 并执行 `research record`，同时在推进至 `simulated` 及以后阶段后仍严格拒绝。
- 影响面: `packages/bizsim-pack/src/lib/ledger.mjs`, `docs/architecture/run-state.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `snapshots/surface/assembled.json`, `tests/lib/method/research.e2e.mjs`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/method/research.e2e.mjs tests/hitl/egress.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs tests/lib/run/human-control.e2e.mjs tests/lib/run/state.e2e.mjs && pnpm typecheck` -> pass
- 证据坐标: `tests/lib/method/research.e2e.mjs :: research plan and approve succeed in basis phase before basis_authorize`
- 先红检查: `node --test --test-name-pattern="research plan and approve succeed in basis phase before basis_authorize" tests/lib/method/research.e2e.mjs` -> FAIL (`bsim: research_approve is recorded at intake or framed (current: basis)`)
- 未执行的检查: `pnpm verify` 与全量 `pnpm test` 将于全部 bug 收口后统一执行

## Deviation Register

- none: aligns `DECISION_PHASES.research_approve` with `research record`'s existing pre-simulation phase list | no deviation
