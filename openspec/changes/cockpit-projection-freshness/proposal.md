# Proposal: cockpit-projection-freshness

## Why

The cockpit reads one projection store, and the store loses the session and the order of
its answers:

- a session that first projected a case and then answers `no-run` keeps the old data in
  the store: `projectionState` returns `ready`, so the panel renders the last case instead
  of the no-case state.
- the conversation view's injection carries `cwd` but not the session id, so `cwdKey`
  falls back to the workspace path and the projection asks `?run=<workspace>`; a workspace
  with two runs answers `404 not-a-run`.
- responses are applied in arrival order: an older projection response can overwrite a
  newer one (and a stale `no-run` can knock a freshly bound panel back to no-case).
- the decision view renders "no workspace" before it looks at a valid session projection,
  so a session whose summary has not landed yet hides the data it already fetched.

Cards: [`BUG-140`](../../../_backlog/bugs/BUG-140-projection-stale-data-after-no-run.md)
(primary), [`BUG-144`](../../../_backlog/bugs/BUG-144-decision-view-inject-drops-session.md),
[`BUG-162`](../../../_backlog/bugs/BUG-162-projection-late-response-wins.md),
[`BUG-163`](../../../_backlog/bugs/BUG-163-decision-view-no-cwd-hides-fetched-data.md).

## 可观察断言

- 入口: the cockpit's `projectionState`/store, `conversation.view.inject`, and the
  Decision view, observed through `pnpm test:contracts` and `pnpm test`.
- 看到: a `no-run` refusal classifies as no-case even with old data; the injection carries
  the session id and the projection URL is `?session=<id>`; a late older response leaves
  the newer data in place; the decision view renders a valid session projection when
  `cwd` is absent.
- 反例: restore any one behavior; its named regression goes red.

## What Changes

- `src/client/store.mjs`: a per-key request sequence ignores a response that a newer
  request superseded; a `no-run` refusal clears `data`.
- `src/client/helpers.mjs`: `projectionState` classifies `no-run`/`run-set-as-workspace`
  before it looks at stale data.
- `src/client/registration.mjs`: the view injection carries `sessionId`.
- `src/client/surfaces/brief.mjs`: the decision view renders when it has a session id even
  without a cwd.
- `src/client/client.js` is rebuilt; four regressions.
- 明确不做：changing the projection route, the poll interval, the no-case copy, or the
  one-store rule.

## Capabilities

### New Capabilities

- none: it fixes the client's session identity and response order.

### Modified Capabilities

- `cockpit`: the projection store keeps the newer answer and drops data on `no-run`; the
  Decision view is bound to its session and renders without a cwd.

## Impact

- Owner files: `packages/bizsim-pack/src/client/{store,helpers,registration,surfaces/brief}.mjs`,
  `src/client/client.js` (generated), `tests/contracts/cockpit-first-screen.spec.mjs`,
  `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (a re-cut).
- Compatibility: a bound run path key, a normal success sequence, and a session with a
  workspace all behave as before; the contract tests that read the bundle are rebuilt.
- Acceptance: the four regressions red before the change and green after; `pnpm
  build:client`, `pnpm test:contracts`, `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-140-projection-stale-data-after-no-run`
- change_count: 1
- this_change: none
- carried_issues: `BUG-144-decision-view-inject-drops-session`,
  `BUG-162-projection-late-response-wins`, `BUG-163-decision-view-no-cwd-hides-fetched-data`
- why_this_many: one store/view identity and ordering rule.
- not_split_because: the store, the injection, and the view are one data path; splitting
  would leave the panel keyed by the wrong thing or the store out of order.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the projection store's key, sequence, and no-case classification
- seam: state
- bounded question: Which answer does the cockpit show, and for which session?
- adjacent contracts: `projectionUrl`, `cwdKey`, the no-case render, the poll.
- evidence seam: the store with a deferred fetch and the Decision view rendered without a
  cwd.
- not in scope: the projection route, the poll interval, or the copy.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `store.mjs` (sequence + key) and `registration.mjs` (injection)
- discovery entry: the cockpit tabs and `pnpm test:contracts`
- earliest capture layer: the store entry
