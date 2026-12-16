# Proposal: session-case-binding-and-ownership

## Why

Six live bugs trace back to one fractured session-to-case binding and ownership contract:
1. `BUG-793`: Continuing a pending case in Web creates a session via `uiWorkspace.startSession` without calling `/bizsim/session/enter`, so the new Lead turn begins on workspace root instead of the case.
2. `BUG-794`: Persisted DSH 0.2.x sessions/forks only contain `working-directory/change` events (no `workspace-root/change`), so DSH 0.3.0 resets their live `workingDirectory` to workspace root on load.
3. `BUG-799`: Once `state.json.session_id` records an owner whose session is archived/ended in the local home, `/bizsim/session/enter` refuses rebind (400) with no supported explicit takeover path.
4. `BUG-802`: `attachSession` (and `bsim session`) never checks `logs/view-sessions/<id>.json`, allowing a read-only viewer session to write itself as case owner.
5. `BUG-803`: After `/bizsim/session/enter {mode:"reset"}`, `resolveRunForSession` falls back from the non-run workspace `workingDirectory.get` to `sessionOwnerOf`, keeping `activeLeadCaseDirOf` / typed tools bound to the old case.
6. `BUG-804`: Non-Lead sessions (`analyst`, `subagent`) are not rejected by `enterSession`, `installSessionLink`, or `attachSession`, letting workers hijack case ownership and fail `trace` gate permanently.

## 可观察断言

- 入口: Cockpit「在新建对话中继续回答」、`/bizsim/session/enter`、`bsim session <run> --id <sid> [--takeover]`、宿主 `workingDirectory` / `activeLeadCaseDirOf` 与 `installSessionLink`。
- 看到: 继续待决案件在首轮前完成绑定（含显式 `takeover`）；遗留 `working-directory/change` 会话在宿主启动/恢复时自动重入案件；`reset` 后 `activeLeadCaseDirOf` 返回 `null`；只读 view 与非 Lead 会话被所有 owner 入口拒绝；已结束/归档 owner 可经显式 `takeover` 接管并留审计，而运行中活跃 owner 仍拒绝二绑。
- 反例: 删掉 `resumePendingCaseInChat` 的 `postSessionEnter` 调用，或删掉 `attachSession` 的 view/preset 校验，`cockpit-client-interactions.spec.ts`、`host-workspace.spec.ts`、`host-session-link.spec.ts`、`surface.e2e.ts` 对应红灯测试立即失败。

## What Changes

- Unify session-to-case ownership eligibility into one predicate shared by `enterSession`, `installSessionLink`, and `attachSession` (Lead preset only, non-subagent, non-view-session).
- Support explicit `takeover: true` on `/bizsim/session/enter` and `--takeover` on `bsim session` when the prior owner is no longer a live running session (ended/archived/unverifiable), recording an audited journal entry while still refusing takeover against a live running owner.
- Fix `activeLeadCaseDirOf` / `resolveRunForSession` so an explicit workspace-root directory (e.g. after `mode: 'reset'`) clears active case affinity rather than falling back to `session_id` ownership, while legacy sessions carrying `working-directory/change` without `workspace-root/change` rehydrate `workingDirectory` to their legacy case directory (unless view/foreign-owned).
- Fix `resumePendingCaseInChat` to create the Lead session and call `/bizsim/session/enter { mode: 'bind', takeover: true }` before opening the session and inserting the draft prompt.
- 明确不做：不修改 `vendor/dsh/`；不改动 `pack_compat` / `bsim.mjs` shim（另属 `pack-upgrade-recovery-and-shim`）；不改动 intake `create_goal` 权限链路（另属 `intake-goal-authority-alignment`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files:
  - `packages/bizsim-pack/src/lib/session-log.ts`
  - `packages/bizsim-pack/src/lib/trace.ts`
  - `packages/bizsim-pack/src/host/workspace.ts`
  - `packages/bizsim-pack/src/host/session-link.ts`
  - `packages/bizsim-pack/src/cockpit/routes.ts`
  - `packages/bizsim-pack/src/index.ts`
  - `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`
  - `packages/bizsim-pack/src/client/contract/viewer-lock.ts`
- Compatibility: Legacy 0.2.x sessions with `working-directory/change` rehydrate seamlessly; explicit `takeover` preserves audit trail in `logs/journal.md`.
- Acceptance: Six named regression tests in `tests/contracts/cockpit-client-interactions.spec.ts`, `tests/lib/host/host-workspace.spec.ts`, `tests/lib/host/host-session-link.spec.ts`, and `tests/cli/surface.e2e.ts`, plus full host/client/cli checks.

## Decomposition

- source_issue: `BUG-793-continue-case-does-not-bind`
- change_count: 1
- this_change: `session-case-binding-and-ownership`
- carried_issues: `BUG-794-legacy-cwd-binding-lost`, `BUG-799-owned-case-cannot-rebind`, `BUG-802-view-session-can-own-case`, `BUG-803-reset-keeps-owner-fallback`, `BUG-804-worker-session-can-own-case`
- why_this_many: All 6 bugs govern the single session-to-case binding, legacy cwd rehydration, reset affinity, and owner eligibility/takeover lifecycle across host, CLI, and client session entry.
- not_split_because: Splitting client session entry, host `enterSession`/`resolveRunForSession`, and `attachSession` ownership invariants would risk conflicting fallbacks (especially between reset vs legacy cwd vs takeover).
- landing_order: 1) owner eligibility & view guard in `trace.ts`/`session-link.ts`/`workspace.ts` + `--takeover`; 2) reset affinity vs legacy cwd rehydration; 3) client `resumePendingCaseInChat` `session/enter` bind; 4) regression proofs.

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/workspace.ts`
- seam: protocol
- bounded question: How should DSH session binding (`enterSession`), legacy `working-directory/change` rehydration, `reset` clearing, client resume, and `attachSession` ownership eligibility coordinate under one fail-closed contract?
- adjacent contracts: `platform/host-boundary`, `cockpit/projection`, `run/evidence`
- evidence seam: deterministic Vitest specs (`host-workspace.spec.ts`, `host-session-link.spec.ts`, `cockpit-client-interactions.spec.ts`, `surface.e2e.ts`)
- not in scope: `vendor/dsh/`, `pack-compat`, intake `create_goal`
- triggered policies: `openspec/rejected/platform.md`, `openspec/rejected/cockpit.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/workspace.ts` & `packages/bizsim-pack/src/lib/trace.ts`
- discovery entry: `tests/lib/host/host-workspace.spec.ts`
- earliest capture layer: `unit` / `e2e`
