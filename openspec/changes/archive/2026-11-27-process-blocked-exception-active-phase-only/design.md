# Design: process-blocked-exception-active-phase-only

## Context

In `packages/bizsim-pack/src/cockpit/process.mjs`, `phaseStates()` already transitions only the active current phase (`value === 'current'`) to `state: 'blocked'` when `state.status === 'blocked' || exhausted`. However, `exceptionOf()` checked `if (state.status === 'blocked')` without matching `phase.state === 'blocked'`.

## Goals / Non-Goals

- **Goal**: Emit `{ key: 'blocked' }` only for phases whose `phase.state === 'blocked'`.
- **Non-Goal**: Do not alter `validation` exception priority on `reviewed` when `pev.verdict === 'fail'`, nor `phase.stage === 'blocked'` gate exceptions.

## Decisions

Update `exceptionOf` line 393 to `if (state.status === 'blocked' && phase.state === 'blocked') return { key: 'blocked' };`.

## Alternatives

Filtering exceptions in the client `ProcessTab` renderer was rejected because `buildProcessDetail` owns the canonical data model and downstream consumers reading `/bizsim/projection?detail=process` directly should receive clean per-phase exceptions.

## Risks / Trade-offs

- Zero migration risk; if an exhausted candidate lane triggers `phase.state === 'blocked'` without `state.status === 'blocked'`, `stage === 'blocked'` still reports `{ key: 'gate' }` as before.
