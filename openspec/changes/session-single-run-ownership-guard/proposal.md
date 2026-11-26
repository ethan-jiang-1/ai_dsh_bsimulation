# Proposal: session-single-run-ownership-guard

## Why

- `BUG-282`: When a project workspace contains a single existing run (owned by another session or unowned) and the user starts a fresh session in that workspace to paste a new BP, `bindRoute` (`/bizsim/projection?session=<id>`) calls `resolveRunForSession` with the single-run fallback enabled (`runs.length === 1 -> runs[0]`). The fresh unbound session therefore projects the unrelated historical run's brief, header chip, progress dock, and right-sidebar auto-open before H0 even creates a new case.

## 可观察断言

- 入口: 在仅含 1 个历史案件的项目中新建空白会话并打开 `/bizsim/projection?session=<new-session>`（及 GUI 顶栏/进度条/右侧栏）
- 看到: 新会话在未绑定或未创建属于自己的案件前保持 `404 no-run`（UI 礼貌静默，不投影旧案）；一旦通过 `session/enter` 绑定或创建 `session_id` 归属当前会话的新案后，立即投影该新案
- 反例: 若去掉 `bindRoute` 中的 `allowSingle: false`（恢复无条件单案回退），`tests/lib/host/host-workspace.spec.mjs :: unbound fresh session in single-run workspace does not project unrelated single run` 与 `tests/lib/cockpit/cockpit.e2e.mjs` 路由断言立即变红

## What Changes

- Add `allowSingle` option (default `true` for `?run=<workspace>` / direct callers) and session-owner (`state.session_id === sessionId`) lookup in `resolveRunForSession` (`packages/bizsim-pack/src/host/workspace.mjs`).
- Pass `allowSingle: false` in `bindRoute` (`packages/bizsim-pack/src/cockpit/routes.mjs`) when resolving `?session=<id>` projections so an unbound session in a single-run workspace answers `404 no-run` instead of projecting an unrelated case.
- 明确不做：不改变 `?run=<workspace>` 单案快捷解析，不改变 `enterSession` 绑定/只读模式语义，不修改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: session-scoped projection lookup in a single-run workspace does not project an unrelated unowned or foreign-owned run before explicit binding or ownership

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`
- Compatibility: `/bizsim/projection?run=<workspace>` and non-cockpit `resolveRunForSession` callers retain `allowSingle = true` default; session-bound routes fail closed to `no-run` until bound or owned.
- Acceptance: `tests/lib/host/host-workspace.spec.mjs` + `tests/lib/cockpit/cockpit.e2e.mjs`

## Decomposition

- source_issue: `BUG-282-new-session-h0-projects-unrelated-single-run`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: session-scoped run resolution must not project an unrelated single run onto an unbound session.
- not_split_because: host resolver option and cockpit route caller form a single resolution contract.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/workspace.mjs`
- seam: ui
- bounded question: Does a session-scoped `/bizsim/projection?session=<id>` request avoid falling back to an unrelated single run when the session is neither bound nor the run's recorded owner?
- adjacent contracts: `cockpit` single-run `?run=<workspace>` lookup, `host-boundary` `sessionDirectoryOf`, `enterSession` `bind`/`view`
- evidence seam: `tests/lib/host/host-workspace.spec.mjs` + `tests/lib/cockpit/cockpit.e2e.mjs`
- not in scope: `casesRoute` `currentRun` logic, `session-link.mjs` auto-link, client `Cases` UI
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/workspace.mjs`
- discovery entry: `docs/spec-trace.md` (`cockpit`)
- earliest capture layer: `tests/lib/host/host-workspace.spec.mjs`
