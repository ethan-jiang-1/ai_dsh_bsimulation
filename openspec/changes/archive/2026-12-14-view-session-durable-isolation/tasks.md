# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression `tests/lib/host/host-typed-tools.spec.ts :: mode=view viewer session remains read-only and never hijacks session_id after host restart`: boot a viewer, dispose, then boot a fresh module graph (a restarted host) sharing the same `DSH_HOME` and resume the same session id.
- [x] 1.2 Persist the viewer mark in `markHostViewSession` / `clearHostViewSession` / `isHostViewSession` (`src/host/workspace.ts`) under `hostStateDirOf(ctx)` (`src/host/trace-log.ts`), keeping the process-local set as the fast path and the no-home fallback.
- [x] 1.3 Record the decisions and non-goals in `design.md`; the conformance is to `cockpit/ui::Case session binding, viewer retirement, and new-case entry stay isolated` and `platform/host-boundary::The host half registers Lead-only case-scoped BizSim typed tools`, so no spec delta.

## 2. Sighting

- [x] 2.1 Real entry: the `enterSession` handler `POST /bizsim/session/enter` drives (`mode: 'view'`) on an unclaimed case, then a resumed session in a fresh module graph; the typed tools stay hidden, `bizsim_calc({ write: true })` is denied, `scenarios/model.json` is byte-identical, and `state.session_id` stays `null`.
- [x] 2.2 Falsifier: the card's reverse patch makes `isHostViewSession` read the process-local set only (the restart regression goes red on the tools assertion), and deleting `isHostViewSession` from `installSessionLink` (a separate one-line mutation) makes the same regression go red on the `session_id` assertion; re-inserting `clearHostViewSession` before reset validation makes the refused-reset regression go red.

## Delivery Record

- 外部行为: a read-only viewer stays read-only after the host restarts — no typed tools, no case writes, and no `state.session_id` claim — while an explicit `mode: 'bind'` still grants writable Lead access and a home-less context keeps the in-memory fallback.
- 影响面: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/host/session-trace-contract.spec.ts`, `docs/architecture/data-and-storage.md`; window also names the neighbouring changes' files: `docs/distribution/run-playbook.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `tests/cli/adversarial-matrix.e2e.ts`, `tests/cli/commands.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/helpers/bundle/final.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/gates.spec.ts`, `tests/lib/gates/grammar-corpus.spec.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/run/adoption-guard.e2e.ts`, `tests/lib/run/comparison-set.e2e.ts`, `tests/lib/run/h2-no-candidate.e2e.ts`, `tests/lib/run/navigation.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: role isolation / persistence (a session fact surviving a restart) / state-immutability (no claim on an unclaimed case)
- 选层理由: the defect needs a *second host* over the same durable state, so the permanent regression runs a real `AgentLoop` twice with a fresh module graph; a unit test on the set cannot show the restart.
- 台阶: 4
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run ... tests/lib/host/host-typed-tools.spec.ts` (10 tests); `pnpm exec vitest run ... tests/lib/host tests/contracts` (54 files, 353 tests); `pnpm test:spec` (142 files, 1424 tests) on the tree before the fence review corrections; `pnpm backlog:prove-red BUG-735` RED → GREEN; `pnpm verify:fast`.
- 证据坐标: `tests/lib/host/host-typed-tools.spec.ts` (`mode=view viewer session remains read-only and never hijacks session_id after host restart`)
- 先红检查: boot-1 assertions pass and the resume (`boot-2`) assertion fails — `read-only viewer must not see bizsim_calc` (`false !== true`); after the fix the same command passes; `pnpm backlog:prove-red BUG-735-host-view-session-lost-on-restart-allows-write-and-hijack` RED → GREEN recorded in the card.
- 未执行的检查: `pnpm test` full lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`); `pnpm test:spec` was run before the fence review corrections and not re-run on this final tree

## Deviation Register

- mutation evidence: the card's reverse patch (memory-only `isHostViewSession`) turns the restart regression red on the tools assertion; deleting `isHostViewSession` from `installSessionLink` turns it red on the `session_id` assertion; re-inserting `clearHostViewSession` before reset validation turns the refused-reset regression red. All three mutations were run and observed.
- review corrections: the independent review found that a refused `mode: 'reset'` cleared the mark before validating (now cleared only after a committed move, with a regression), that the durable fact needed a data-card row (added), and that the failure branches were untested (mark-write and mark-read fault-injection added).
- 影响面 attribution: this change was created while the fence change was still open, so the delivery window also contains that change's files; only `host/workspace.ts`, `host/trace-log.ts`, and `host-typed-tools.spec.ts` belong here.
