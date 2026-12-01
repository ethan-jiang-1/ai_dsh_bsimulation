# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-333 | a human records `block_disposition = block` | card shows 已验证, brief offers 待你决定 and answer controls, projection says `candidate_disposition`; CLI refuses the same decision | `tests/lib/cockpit/cockpit-blocked.spec.mjs :: a terminally blocked run projects a blocked hitl and refuses answer controls` |

## Context

The cockpit projects a run from two readers: `cockpit/cases.mjs` (cards) and
`cockpit/projection.mjs` (the brief). Both take their pending checkpoint from
`pendingHitl`, which derived it from `state.phase` plus which decision rows were still
missing. `hitl.blocked` existed as copy and as a branch, but only for a candidate route
that ran out of retries.

`state.status` is written by the CLI alone and was not consulted, so the one state where
no human answer is possible — a recorded terminal block — fell through to the phase's
normal pending checkpoint. Touched plane: deterministic software plane (projection
reader) plus the client surfaces that consume it.

## Goals / Non-Goals

- Goal: a run the writer will refuse to advance is never offered a decision.
- Goal: the refusal reason the CLI would print is visible where the human is looking.
- Non-goal: deciding how a run becomes blocked, or allowing a resume from the UI — that
  stays a CLI decision (`block_disposition resume`).
- Non-goal: changing the brief's copy or adding a new hitl type.

## Decisions

- **Check `status` before deriving the phase's checkpoint.** The terminal state outranks
  the phase: `pendingHitl` returns `{ type: 'blocked', phase, options: '', reason }`.
  Phase-derived branches stay below it, so `intake`/`basis`/`reviewed` behavior is
  untouched.
- **Reuse the existing type and copy.** The client already renders `hitl.blocked` and
  `cases.mjs` already maps `pending === 'blocked'` to the 已阻塞 tag; the fix supplies
  the missing source of that value instead of adding a parallel one.
- **Put the reason in `refusal()`.** `pendingHitl` decides what may be answered;
  `refusal()` explains why not. Both now read the same status, so the card and the brief
  cannot disagree.
- **Regression at the projection seam**, not in the browser: the journey radar (J2/J4)
  covers the rendered result, and the in-process reader is the lowest deterministic
  layer that sees this contract.

## Alternatives

- **Derive blocked from `active_decision`'s type** — a `block_disposition` row can exist
  for a resume; only `status` says the run is terminal today.
- **Patch the client to hide the controls when the CLI would refuse** — the client would
  have to re-implement the writer's rule, which is the duplicated fact this fix removes.
- **Add a new hitl type** — a second word for a state the brief already knows how to
  render, and a dictionary change for no behavior.

## Risks / Trade-offs

- A run blocked while a legitimate decision is genuinely due now shows blocked first; that
  is the intended precedence (the CLI refuses until a human records `resume`).
- The reason string duplicates the CLI's wording; both name the same action, and the
  regression pins the projection side.

## Migration Plan

none: no state, artifact, or spec identity moves; open cases re-project on next read.

## Open Questions

none
