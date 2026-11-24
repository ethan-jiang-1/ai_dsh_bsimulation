# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-248` | the host binds a viewer session to `case-b`, which owns an older `case-a`; or the host answers `currentRun: null` | `case-a` is highlighted (owner row or the `\|\| sessionId` term wins) and `case-b` is not | `tests/lib/cockpit/cases-current-run.spec.mjs :: Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current` |

## Context

`Cases` computed `boundRun = view.currentRun || currentCwd`, then unconditionally overwrote it with the first row whose `sessionId` matched the session, and rendered `current` as `ownerRow || path === boundRun`. The projection normalized `currentRun` with `typeof === 'string' ? value : null`, so "the host said null" and "the host said nothing" were indistinguishable.

## Goals / Non-Goals

- Goals: host binding wins; explicit null marks nothing; legacy (no `currentRun`) keeps the owner-row fallback; exactly one card is current.
- Non-Goals: server-side resolution, grouping, card behavior.

## Decisions

- The store keeps `currentRun` as `undefined` when the payload has no key and `null` when it carries one; the surface treats `undefined` as "fall back" and `null` as "nothing bound".
- `current` drops the `sessionId` term entirely: one run is current, and it is the resolved `boundRun`.

## Alternatives

- Treat `null` like absent (always fall back): rejected — that is BUG-248's `currentRun: null` half, where an unrelated owner row steals the highlight.
- Mark both the owner row and the bound run: rejected — `current` is singular in the cockpit contract and in `groupCases`.

## Risks / Trade-offs

- A projection that sends `currentRun: null` while a session *is* inside a run directory would now mark nothing; the host is expected to send the resolved path in that case (the server already resolves the effective working directory).

## Migration Plan

- None: the server keeps sending `currentRun`; the legacy absent shape keeps working.
