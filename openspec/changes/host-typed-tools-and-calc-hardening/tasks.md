# Tasks

## 1. Red Tests & Single-Owner Implementation

- [x] 1.1 Add failing regression for BUG-721 (unbound Lead on 1-unowned-case workspace) in `tests/lib/host/host-typed-tools.spec.ts`.
- [x] 1.2 Add failing regression for BUG-722 (read-only `mode: 'view'` / foreign-owned case) in `tests/lib/host/host-typed-tools.spec.ts`.
- [x] 1.3 Add failing regression for BUG-723 (`bizsim_calc({ write: true })` & `bsim calc` pack mismatch, lock, and closed/superseded/blocked guards) in `tests/lib/host/host-typed-tools.spec.ts`.
- [x] 1.4 Add failing regression for BUG-726 (`{ explain_ref, write: false }` & cross-method `explain_ref`) in `tests/lib/host/host-typed-tools.spec.ts`.
- [x] 1.5 Implement `activeLeadCaseDirOf` in `packages/bizsim-pack/src/host/workspace.ts`, `runCaseCalculation` in `packages/bizsim-pack/src/lib/methods/run-calc.ts`, and wire `typed-tools.ts`, `bizsim-service.ts`, and `calc.ts`, migrating legacy `{ cwd: runDir }` fixtures in `tests/lib/host/host-typed-tools.spec.ts` to `{ cwd: ws }` + `workingDirectory.set()`.

## 2. Sighting & Prove-Red

- [x] 2.1 Real entry: DSH `ToolsService` + `AgentLoop` + CLI `bsim calc` verify all 4 regressions pass on `pnpm build:pack` output and related host/method/surface specs.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` proves RED -> GREEN independently for BUG-721, BUG-722, BUG-723, and BUG-726.

## Delivery Record

- 外部行为: Unbound Lead sessions and read-only viewer sessions no longer expose or execute BizSim typed tools against unowned or foreign cases; `bizsim_calc({ write: true })` and `bsim calc` enforce `withLock`, `assertAgentPack`, and terminal/blocked refusal; `bizsim_calc({ explain_ref, write: false })` explains cleanly across registered methods.
- 影响面: `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/lib/methods/run-calc.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `tests/lib/host/host-typed-tools.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / role-isolation / lock-serialization / state-immutability
- 选层理由: Real in-process DSH `ToolsService` + `AgentLoop` + CLI `calc.run` directly exercise upstream JSON Schema, `when`, `ctx.tools.guard()`, `withLock`, and `assertAgentPack` without live LLM calls.
- 台阶: 4
- 实际跑了什么: `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup && pnpm openspec:check && pnpm verify:fast` (30/30 gates PASS); `vitest run` on 7 host/method/surface specs (7 files, 61/61 passed) + `tests/cli/adversarial-matrix.e2e.ts` (5/5 passed); `pnpm backlog:prove-red` RED -> GREEN independently on BUG-721, BUG-722, BUG-723, and BUG-726.
- 证据坐标: `tests/lib/host/host-typed-tools.spec.ts`
- 先红检查: `pnpm backlog:prove-red BUG-721-typed-tools-unbound-single-run-leak` (RED -> GREEN), `pnpm backlog:prove-red BUG-722-typed-tools-readonly-viewer-mutates-foreign-case` (RED -> GREEN), `pnpm backlog:prove-red BUG-723-bizsim-calc-bypasses-pack-lock-and-closed-guards` (RED -> GREEN), `pnpm backlog:prove-red BUG-726-bizsim-calc-explain-ref-breaks-on-explicit-write-false` (RED -> GREEN)
- 未执行的检查: none

## Deviation Register

- none: aligns with Change 1 plan (`BUG-721..723, 726` cluster).
