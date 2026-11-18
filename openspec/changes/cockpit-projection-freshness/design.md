# Design

## Context

`store.mjs` keys entries by run path or `session:<id>` and, on every `load`, applies the
response to the shared entry. `snapshot` carries `{loading, data, error, failure}`; on a
failure the store keeps `data` (a failed poll should not blank a panel), which is right for
a transient error and wrong for `no-run`. `projectionState` checks `data` before `failure`.
`registration.mjs`'s injection returns `{cwd, t, locale}`; `cwdKey` prefers
`props.sessionId`, which the injection never supplies. `DecisionView` branches on `!cwd`
before it branches on the projection.

## Goals / Non-Goals

- Goal: one session, one key, one current answer.
- Goal: a no-case refusal is a state, not a stale render.
- Non-goal: change the poll, the route, or the copy.
- Non-goal: drop the stale-while-error behavior for transient failures.

## Decisions

1. **A request sequence per key.** Each `load` increments `entry.seq`; its promise callbacks
   apply only when the seq is still current. The timer path uses the same `load`, so a
   polled response cannot beat a focus reload.
2. **`no-run` clears data.** On that code the catch sets `data = null` (and keeps `error`/
   `failure` for diagnosis); `projectionState` additionally classifies `no-run`/
   `run-set-as-workspace` before `data`, so a consumer that reads an older snapshot cannot
   render the previous case.
3. **The injection carries the session.** `inject(sessionId)` returns `sessionId` next to
   `cwd`; `cwdKey` then yields `session:<id>` for the view even when the summary is absent.
4. **The view renders its projection.** The no-workspace branch runs only when there is
   neither a cwd nor a session id; with a session, the projection decides (loading,
   no-case, run-set, data).

## Alternatives

- **Clear `data` on every failure.** Rejected: a transient poll failure would blank a
  panel that still has a usable answer; only `no-run` means "this session has no case".
- **Key the view by `props.sessionId` only in DecisionView.** Rejected: the store's key is
  the contract; the injection is where the session id comes from.
- **AbortController per key.** Equivalent in effect; a sequence avoids abort bookkeeping in
  the fake-fetch tests.

## Risks / Trade-offs

- A `no-run` followed by a bound run relies on the next load repopulating data; the poll
  and focus paths do exactly that.
- The sequence is per key: two different keys keep independent sequences (correct).
- The bundle is generated: the source change requires `pnpm build:client` and the rebuilt
  file ships.

## Migration Plan

No migration. Land the four regressions red, change the store/injection/view, rebuild the
bundle, run the client contracts, re-cut the artifact, and archive with the cards.
