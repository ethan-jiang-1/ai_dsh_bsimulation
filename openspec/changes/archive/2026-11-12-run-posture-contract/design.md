# Design

## Context

The frame is the H0 authority: `frame/GOAL.md` carries the objective, success
measures, constraints, decision preferences, owner, non-goals and risk posture.
It has no machine-readable statement of **how the run is conducted**, and the
frame gate checks only headings and the `SM/FC/DP` tables. The card
`2026-11-12-run-settings` and the research thread
`2026-11-12-simulation-preferences` established the inventory and the input
contract; this change is the first of three (contract, start order, surface).

## Goals / Non-Goals

- **Goal:** a v11 run declares `family / evidence / output` in the frame; the
  gate can go red on shape; the compass names the posture; old runs keep
  working.
- **Goal:** no new state field, no new file, no live overlay.
- **Non-goal:** moving case creation to H0, resolving `auto` into `run_type`,
  binding a session (that is `run-start-at-h0`, protected).
- **Non-goal:** the right-sidebar settings page or any UI copy
  (`run-settings-surface`).
- **Non-goal:** a method-family content catalog or cross-case profile.

## Decisions

1. **The posture lives in `frame/GOAL.md`.** The frame is already the H0
   authority and travels with the case (`export`/`import`). A state field would
   duplicate it and need a schema migration; a new file would be a second home.
2. **A schema bump makes the contract real.** `run_schema_version` becomes 11;
   the `frame` gate requires the table only for v11+. This is the smallest
   honest way to require new runs without breaking in-flight v10 runs.
3. **The table is `field | value | source | note`.** `source` is
   `declared | derived | default`; `derived` requires a note. This is the
   machine expression of the input contract's "smart default + options + free
   text": the value is always a declared enum; the note carries the reason.
4. **Enums are English ids.** Display copy (zh/en) lives in the client
   dictionary or the skill; the frame stores stable ids.
5. **The compass line is derived.** `bsim` reads the frame when it writes
   `CURRENT.md`; no cockpit projection field is added in this change.

## Alternatives

- **A state field `posture`.** Rejected: it duplicates the frame, needs a
  record/identity change, and makes `export/import` and schema compatibility
  harder for no gain.
- **A separate `frame/POSTURE.md` + JSON pair.** Rejected: the frame is the H0
  authority; a second file splits the confirmation and creates two homes for
  one declaration.
- **An optional gate ("validate if present").** Rejected: it cannot go red on
  a missing table, so the contract is toothless. The schema bump is the cost of
  making it real.
- **Put the posture in `state.json` and derive the compass from state.**
  Rejected for the same duplication reason; state is the only mutable product
  state and should not grow a second copy of a frame fact.

## Risks / Trade-offs

- **The gate is red between `bsim init` and H0.** That is intended: a new run
  must declare its posture at H0, like the existing frame placeholders. The
  intake skill and H0 card must fill it; a keyless test pins the template.
- **Schema bump touches a few fixtures.** Three tests pin `10` or write a v10
  state; they are updated deliberately, not grandfathered silently.
- **No pace/family mapping yet.** The `family` enum is stored, but the driver
  tree and lenses do not consume it until a later change. That is honest: this
  change buys the declaration and its gate, not the method behavior.
- **The H0 card grows by one line.** The card already carries the frame
  summary; the posture is one more line. The surface change will move the
  setting out of the card.

## Migration Plan

- New runs are v11 and carry the table from the template.
- v10 and older runs skip the posture rule; no backfill and no rewrite.
- `CURRENT.md` for a legacy run shows `- posture: none`.
- If a v11 run is hand-edited to remove the table, the `frame` gate fails; no
  silent fallback.
