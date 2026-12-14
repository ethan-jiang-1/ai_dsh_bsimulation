# Tasks

## 1. Red Tests & Monotonic Guard + ParseGap Implementation

- [x] 1.1 Add failing real `/bin/bash -c` + SHA-256 differential suite (`tests/hitl/bash-differential.e2e.ts`) proving `12 FN` and `4 FP` on current `egress.ts`/`shell.ts`.
- [x] 1.2 Add failing real Cordis `ToolExecutionPipeline` suite (`tests/lib/host/host-role-guards.spec.ts`) proving `{ prepend: true }` `tools/pre-execute` bypass, cross-role attacks unblocked, plus positive journeys (no-candidate `reviewed` H2, PEV-C, `panelist` self-verdict, non-BizSim workspace, fiber `dispose()`).
- [x] 1.3 Add 6 role-guard error codes in `packages/bizsim-pack/src/shared/contracts.ts`, fix `<>` & `sed` write targets in `packages/bizsim-pack/src/lib/shell.ts`, and close the 5 ParseGap classes + 4 FP cases in `packages/bizsim-pack/src/hitl/egress.ts`.
- [x] 1.4 Implement `evaluateHostToolGuard` & `installHostToolGuards` in `packages/bizsim-pack/src/hitl/role-guard.ts`, update `HostToolGuardExecutionLike` in `packages/bizsim-pack/src/host/typed-tools.ts`, and wire `installHostToolGuards(child)` inside `ctx.inject(['tools'], ...)` in `packages/bizsim-pack/src/index.ts` (removing `ctx.on('tools/pre-execute', ...)`).
- [x] 1.5 Migrate the 5 host/HITL test files (`tests/hitl/egress.spec.ts`, `tests/hitl/hitl.spec.ts`, `tests/lib/host/host-apply.spec.ts`, `tests/lib/host/host-trace-log.spec.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`) while keeping `spec-trace` titles exact, and update `docs/architecture/traces-and-feedback.md`, `packages/bizsim-pack/src/README.md`, and `tests/lib/README.md`.

## 2. Sighting

- [x] 2.1 Real entry: real Cordis `Context` + `ToolExecutionPipeline` (`tests/lib/host/host-role-guards.spec.ts`) and real `/bin/bash -c` (`tests/hitl/bash-differential.e2e.ts`) verify `pnpm build:pack` output and full suite behavior.
- [x] 2.2 Falsifier: temporarily disabled `evaluateWorkerBoundary` in `packages/bizsim-pack/src/hitl/role-guard.ts` line 392; `tests/lib/host/host-role-guards.spec.ts` immediately went RED (`AssertionError: analyst writing basis/BASIS.md MUST be denied`); restored and verified GREEN (`2/2`), alongside pre-edit RED run on `tests/hitl/bash-differential.e2e.ts` (`12 FN / 4 FP`).

## Delivery Record

- 外部行为: Host egress and 5-role fences run monotonically on `ctx.tools.guard()` (impervious to peer `{ prepend: true }` hooks), enforce per-role read/write isolation (including PEV-A/PEV-C, `glob`/`grep` search containment, non-worker subagent fail-closed, single-verdict panelist isolation, and pre-H2 `FINAL.md`/`present` blocks), and close the empirical Bash ParseGap bypasses and FP cases across 40 differential samples.
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/README.md`, `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/egress.spec.ts`, `tests/hitl/hitl.spec.ts`, `tests/lib/README.md`, `tests/lib/host/host-apply.spec.ts`, `tests/lib/host/host-trace-log.spec.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `docs/architecture/traces-and-feedback.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / role-isolation / shell-parsegap / pre-h2-deliverable-guard
- 选层理由: Real in-process DSH `ToolExecutionPipeline` and real `/bin/bash -c` SHA-256 differential probing directly exercise upstream hook precedence, `present`/`apply_patch`/`tool-fs` argument shapes, and kernel file mutations without live LLM calls.
- 台阶: 4
- 实际跑了什么: `npx vitest run tests/hitl/bash-differential.e2e.ts tests/hitl/write-fence-matrix.spec.ts tests/lib/host/host-role-guards.spec.ts tests/hitl/egress.spec.ts tests/hitl/hitl.spec.ts tests/lib/host/host-apply.spec.ts tests/lib/host/host-trace-log.spec.ts tests/lib/host/dsh-agent-loop-host.spec.ts` (8 files, 74 passed; post-fix `bash-differential.e2e.ts` + `host-role-guards.spec.ts` 2 files, 3 passed), `pnpm test:spec` (145 files, 1499 passed), `pnpm test:checks` (101 files, 835 passed), `pnpm build:pack && pnpm verify --strict-warnings` (32 gates pass; ①static-type ✅ · ②loader-mount ✅ · ③page-behavior ✅ · ④clean-profile-pack ✅), and `pnpm test:e2e` (59/60 files, 580/582 passed) / `pnpm test:evidence` (6/7 files, 21/23 passed) with pre-existing `lead-bsim-init` 0.6.3->0.6.4 drift deferred to Issue #2
- 证据坐标: `tests/hitl/bash-differential.e2e.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/host/host-apply.spec.ts`
- 先红检查: Pre-edit `tests/hitl/bash-differential.e2e.ts` failed RED (`12 FN / 4 FP`), pre-edit `tests/lib/host/host-role-guards.spec.ts` failed RED on `{ prepend: true }` `tools/pre-execute` bypass + unblocked cross-role attacks, and post-edit falsifier disabling `evaluateWorkerBoundary` in `role-guard.ts` failed `analyst writing basis/BASIS.md MUST be denied` before restore.
- 未执行的检查: none (all suites executed; `tests/evidence/snapshot-scenarios.e2e.ts` fails 2 tests on pre-existing `lead-bsim-init` `0.6.3` vs `0.6.4` pack stamp drift from Release 0.6.4 `e41bfc0a`, scheduled for Phase 2 refresh)

## Deviation Register

- none: aligns with `2026-12-14-host-monotonic-role-guards-and-bash-parsegap` issue plan.
