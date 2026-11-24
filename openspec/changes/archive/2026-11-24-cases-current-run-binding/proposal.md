# Proposal: cases-current-run-binding

## Why

- `BUG-248`: the Cases surface resolved the current run as "host `currentRun`, then always overwrite it with the first row owned by `props.sessionId`", and it computed `current` as "owner row OR path equals the bound run". A viewer session bound by the host to `case-b` therefore saw its stale `case-a` highlighted instead, and an unbound project still highlighted the owner row.
- Shared contract: the current run is the run the session is *effectively bound to* — the host's `currentRun` when it answers, otherwise the session's own row or cwd; exactly one card is marked current.

## 可观察断言

- 入口: Cockpit Cases surface (`Cases`), with a host payload `{ currentRun, cases }`
- 看到: 宿主返回 `currentRun: /ws/runs/case-b` 且会话曾拥有 `case-a` 时，只有 `case-b` 标记 current；宿主返回 `currentRun: null` 时没有任何卡片标记 current；宿主完全不返回 `currentRun`（旧 projection）时仍回落到会话自己的行。
- 反例: 若回退 owner-row 覆盖或 `current` 的 `|| props.sessionId` 条件，`tests/lib/cockpit/cases-current-run.spec.mjs` 立即变红。

## What Changes

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`: the owner-row fallback runs only when the projection carries no `currentRun`; `current` is `Boolean(boundRun) && path === boundRun`.
- `packages/bizsim-pack/src/client/store.mjs`: keep "host answered `null`" distinct from "host does not answer `currentRun`" (`undefined`).
- `packages/bizsim-pack/src/client/client.js`: rebuilt bundle.
- `tests/lib/cockpit/cases-current-run.spec.mjs`: one permanent regression covering bound, unbound, and legacy shapes.
- 明确不做：不改服务端 `/bizsim/cases` 的解析、不改 `CaseCard` 的其余行为、不改 `groupCases` 分组语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: the Cases home marks exactly the run the session is effectively bound to.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/cases-current-run.spec.mjs`
- Compatibility: a legacy projection without `currentRun` keeps the owner-row fallback; a host that answers `currentRun: null` now marks nothing.
- Acceptance: `node --test tests/lib/cockpit/cases-current-run.spec.mjs tests/contracts/cockpit-client.spec.mjs`, `node tools/build/client.mjs`, `backlog:prove-red BUG-248…`, `verify:fast`.

## Decomposition

- source_issue: `BUG-248-cases-viewer-current-run-overwritten`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one contract: the Cases current-run binding.
- not_split_because: the reader's absent/null distinction and the surface's precedence are one rule.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: Does the Cases surface mark exactly the host-bound run, mark nothing when the host says null, and keep the legacy owner-row fallback when the host says nothing?
- adjacent contracts: `/bizsim/cases` projection, `groupCases`, `CaseCard`.
- evidence seam: `tests/lib/cockpit/cases-current-run.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`
- not in scope: server-side case resolution, card behavior beyond `current`.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- discovery entry: `tests/lib/cockpit/cases-current-run.spec.mjs`
- earliest capture layer: `tests/lib/cockpit/cases-current-run.spec.mjs` (`spec`)
