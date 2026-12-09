# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-704 | `ask.hitl.type = blocked` | reason hidden, options offered | `cockpit-state-honesty.spec.ts` :: a blocked case shows the block reason and offers no decision options |
| BUG-705 | `legacy = true` | normal brief with a decision | :: a legacy case is labelled and offers no new decision |
| BUG-706 | a not-ready run waiting on a human | "still progressing" | :: a not-ready run waiting on a human says so instead of claiming progress |
| BUG-707 | frame_run revise | "before adopting" | :: the frame_run revise option describes its own checkpoint |
| BUG-708 | a closed case with a corrupt ledger | healthy card | `cases-ledger-attribution.spec.ts` :: a closed case with an unreadable decisions ledger is attributed, not shown healthy |

## Context

- Checked rejected: `R-042` (no literal copy), `R-045` (Cases stays scoped).
- Owners: the Brief renderer, the not-ready card, the dictionaries, and the Cases
  row builder.
- Constraint: the projection already carries `ask.hitl.reason`, `legacy`, and
  `session`; the defect is rendering, not data.

## Goals / Non-Goals

- Goals: blocked/legacy/waiting states are explicit and offer no dead actions.
- Non-Goals: changing the projection payload or the host routes.

## Decisions

- **The blocked reason wins over the generic cue.** `ask.hitl.reason` is the
  operator's only explanation; render it and drop the options.
- **Legacy is a read-only record.** Show the notice and no decision form.
- **The waiting sentence is its own key** so a translator can distinguish
  "agent working" from "waiting for you".
- **The Cases row reads the ledger itself** instead of relying on `pendingHitl`,
  which returns early for closed runs.

## Alternatives

- Special-casing in the projection: rejected (data is already honest).
- Keeping the options disabled instead of hidden: rejected (a disabled decision
  form still reads as an offer).
- Promote to openspec/rejected/: no (local render decisions)

## Risks / Trade-offs

- **Two new dictionary keys** must ship both locales; the client harness enforces
  parity.
- **The ledger read adds one file read per case** on the Cases route; bounded by
  the per-workspace run count and already cached by the filesystem.
