# Tasks: session-case-binding-and-ownership

## 1. RED regression proofs

- [x] 1.1 Add failing regression tests matching each card's `## 修好判据`:
  - `BUG-793`: `tests/contracts/cockpit-client-interactions.spec.ts` :: `continue-pending-case calls session/enter with the case run before the first turn`
  - `BUG-794`: `tests/lib/host/host-workspace.spec.ts` :: `a forked legacy case session is re-entered at its case directory or refuses to present a case`
  - `BUG-799`: `tests/lib/host/host-workspace.spec.ts` :: `an archived owner session can be superseded by an explicit takeover while a live owner still refuses a second bind`
  - `BUG-802`: `tests/cli/surface.e2e.ts` :: `bsim session refuses a session marked as a read-only view`
  - `BUG-803`: `tests/lib/host/host-workspace.spec.ts` :: `after reset the active Lead case is null even when the run still records this session as its owner`
  - `BUG-804`: `tests/lib/host/host-session-link.spec.ts` :: `a non-Lead named session cannot become a case owner through enter or the auto-link`

## 2. Shared ownership, rehydration, reset, takeover & resume fixes

- [x] 2.1 Implement view-session and Lead-preset ownership guards in `src/lib/trace.ts`, `src/host/workspace.ts`, `src/host/session-link.ts`, `scripts/bsim/commands/ledger.ts`
- [x] 2.2 Implement explicit `takeover` for archived/ended owners across `validateEnterTarget`, `enterSession`, `/bizsim/session/enter`, `attachSession`, and `bsim session --takeover` while preserving refusal on live owners
- [x] 2.3 Fix `reset` affinity (`activeLeadCaseDirOf` / `resolveRunForSession`) and legacy `working-directory/change` rehydration (`session-log.ts`, `workspace.ts`, `session-link.ts`)
- [x] 2.4 Update `resumePendingCaseInChat` in `src/client/contract/viewer-lock.ts` to bind via `session/enter` before the first turn
- [x] 2.5 Verify all 6 tests pass, plus `pnpm build && pnpm typecheck && pnpm lint && pnpm dup && pnpm openspec:check`

## 3. Sighting & Closeout

- [ ] 3.1 Run `pnpm backlog:prove-red` on all 6 bug cards (`BUG-793`, `794`, `799`, `802`, `803`, `804`)
- [ ] 3.2 Run independent `research` subagent review (`seam: protocol`) and record reviewer ID in archive
- [ ] 3.3 Archive change `session-case-binding-and-ownership` and close all 6 cards

## Delivery Record

- 外部行为: 继续待决案件在首轮前通过 `session/enter` 绑定（含显式 `takeover`）；遗留 `working-directory/change` 会话与分叉自动重入案件目录；`reset` 后 `activeLeadCaseDirOf` 离开旧案返回 `null`；只读 view 与非 Lead 会话被所有 owner 入口拒绝；已结束/归档 owner 可经显式 `takeover` 接管并留审计，而运行中活跃 owner 仍拒绝接管。
- 影响面: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/session-link.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/registration.tsx`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / state / host-boundary / client-binding
- 选层理由: DSH in-process host & client runtime specs plus CLI `surface.e2e.ts` exercise exact `enterSession`, `attachSession`, `bsim session`, and `resumePendingCaseInChat` boundaries cleanly without browser flakiness.
- 台阶: 2
- 实际跑了什么: npx vitest run tests/lib/host/host-workspace.spec.ts tests/lib/host/host-session-link.spec.ts tests/lib/host/host-typed-tools.spec.ts tests/contracts/cockpit-client-interactions.spec.ts tests/contracts/cockpit-cases-client.spec.ts tests/contracts/cockpit-client-surfaces.spec.ts tests/cli/surface.e2e.ts (146/146), pnpm test:client:whole (45/45), pnpm build, pnpm typecheck, pnpm lint (0 errors), pnpm dup (0 clones), pnpm openspec:check
- 证据坐标: tests/contracts/cockpit-client-interactions.spec.ts (BUG-793), tests/lib/host/host-workspace.spec.ts (BUG-794, BUG-799, BUG-803), tests/cli/surface.e2e.ts (BUG-802), tests/lib/host/host-session-link.spec.ts (BUG-804)
- 先红检查: 六条回归均先跑确认 FAIL（BUG-793 enterBody=null; BUG-794 TypeError; BUG-799 already linked; BUG-802 status 0; BUG-803 non-null; BUG-804 analyst accepted），随后实装转绿
- 未执行的检查: full repo `pnpm test` & `pnpm verify:fast` deferred to final end-of-goal full verification after all remaining bug clusters archive

## Deviation Register

- none: fixed directly under the single sequential cluster change
