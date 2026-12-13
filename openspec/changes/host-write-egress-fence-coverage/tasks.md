# Tasks

## 1. Red tests and single-owner implementation

- [x] 1.1 Add the three failing regressions in `tests/lib/host/dsh-agent-loop-host.spec.ts` through the real DSH `AgentLoop` + `@deepseek-ai/dsh-tool-fs` (`applyPatch: true`), and two focused unit specs in `tests/hitl/egress.spec.ts` for the target reader and the protected list.
- [x] 1.2 Implement `argPathsOf` (`src/host/trace-log.ts`, consumed by the smell detector and `src/lib/trajectory-diagnose.ts`), `fenceScopeOf` (`src/host/workspace.ts`), the scope-aware write/shell/web fences with the extended protected list and the ledger cross-check (`src/hitl/egress.ts`), the pre-execute wiring (`src/index.ts`), and the six stable codes (`src/shared/contracts.ts`).
- [x] 1.3 Record the decisions and non-goals in `design.md`; the conformance is to existing requirements (`x-conforms-to`), so no spec delta and no `openspec/rejected/` promotion.

## 2. Sighting

- [x] 2.1 Real entry: a Lead session bound to a case calls `write`, `apply_patch`, and `web_fetch` in the real DSH `AgentLoop`; the denied calls leave no file, emit one `bizsim:egress` row each, and the boundary calls (ordinary case file, human-approved URL, case-free workspace) still succeed.
- [x] 2.2 Falsifier: the per-card reverse patches below restore each mechanism and `pnpm backlog:prove-red` must show RED then GREEN for each card.

## Delivery Record

- 外部行为: `apply_patch` can no longer create `human/ANSWERS.json` or rewrite `bin/bsim*`; agents cannot write `research/plan.json` or `decisions/DECISIONS.md` by any tool; a bound session cannot reach a sibling case's human-owned file; an unbound session in a workspace that holds cases is denied web (and restricted shell); web access needs a confirmed human `research_approve` matching the plan.
- 影响面: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/cli/cross-consumer-dirty-home.e2e.ts`, `tests/cli/adversarial-matrix.e2e.ts`, `tests/lib/method/research.e2e.ts`, `docs/distribution/run-playbook.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`; window also names the neighbouring changes' files: `docs/architecture/data-and-storage.md`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/read.ts`, `tests/cli/commands.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/helpers/bundle/final.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/gates.spec.ts`, `tests/lib/gates/grammar-corpus.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/host/session-trace-contract.spec.ts`, `tests/lib/run/adoption-guard.e2e.ts`, `tests/lib/run/comparison-set.e2e.ts`, `tests/lib/run/h2-no-candidate.e2e.ts`, `tests/lib/run/navigation.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: role isolation / protocol (human-owned write boundary, approval provenance, egress fail-open) / rule drift (smell detector and trajectory diagnoser must read the same target set)
- 选层理由: the defect exists only when DSH's real `apply_patch` schema reaches `tools/pre-execute`, so the permanent regression runs the real `AgentLoop` + real `dsh-tool-fs`; a unit test on `answersWriteDecision` alone is blind to the schema and to the hook ordering.
- 台阶: 4
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm test:spec` on the pre-review tree (142 files, 1424 tests); `pnpm exec vitest run ... tests/lib/host tests/hitl tests/lib/evidence` (24 files, 256 tests) after the review corrections; `pnpm exec vitest run ... tests/lib/method/research.e2e.ts tests/lib/run tests/cli/adversarial-matrix.e2e.ts tests/cli/concurrency.e2e.ts tests/cli/cross-consumer-dirty-home.e2e.ts` (research/cli/run suites); `pnpm backlog:prove-red` RED → GREEN for all three cards; `pnpm verify:fast`.
- 证据坐标: `tests/lib/host/dsh-agent-loop-host.spec.ts` (`apply_patch is denied`, `self-approve research`, `cross-case ANSWERS`), `tests/hitl/egress.spec.ts` (`apply_patch batch targets`, `human-owned approval files`, 29-code inventory)
- 先红检查: `apply_patch must not create human/ANSWERS.json` failed (`true !== false`); `agents must not write the research plan` failed (`true !== false`); `a session must not write a sibling case ANSWERS.json` failed (`true !== false`); each passes after the fix; `pnpm backlog:prove-red` RED → GREEN independently for BUG-732 (106ms), BUG-733 (102ms), and BUG-734 (131ms)
- 未执行的检查: `pnpm test` full lite/all lanes and `pnpm test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- 影响面 attribution: this change stayed open while the neighbouring `view-session-durable-isolation` and `advance-target-phase-plan-level` work landed, and the delivery-window resolver (`.openspec.yaml` add → HEAD) spans them. The fields it touched are the host fence, research, brief-adjacent and doc files named first; `check.ts`, `gates/plan.ts`, `lifecycle.ts`, `tests/cli/commands.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts` belong to the other two changes and are listed only because the window includes them.
- review: the first independent review found a real grammar gap (`argPathsOf` ignored an indented patch header that DSH's parser trims and accepts) and four false denials in the shell shapes; both are fixed and the regressions now assert the indented form and the read-only shell boundary.
