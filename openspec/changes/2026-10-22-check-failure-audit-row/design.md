# Design

## Context

`logs/checks.md` is the product gate audit, append-only, written by `bsim`
only. Today three commands write it: `init` (initial row), `advance`
(per-transition gate results), `publish` (final verification). A standalone
`bsim check` evaluates gates but never records anything — a failed inspection
leaves no bundle trace, so reproducing a symptom from the bundle alone is
impossible for exactly the failures. Source: the fresh-agent sweep, dimension 6.

## Goals / Non-Goals

- Goals: a failing standalone check lands one FAIL row in `logs/checks.md`;
  passing checks stay silent; `state.json`/`CURRENT.md` untouched; docs state
  the real writer set.
- Non-Goals: no second ledger, no change to gate evaluation, no pass rows, no
  new CLI flags.

## Decisions

1. **Failures only.** `advance` already records the gates it evaluates; a pass
   observed by a standalone check adds no information and would let
   exploratory `--gate all` runs spam the append-only ledger. A failure is a
   symptom the bundle must remember.
2. **One row per invocation**, keyed `check:<gate>`, errors joined — mirrors
   the `advance:<phase>` row shape, so readers parse one format.
3. **CLI layer, not the gate library.** The gates stay pure/read-only; the
   command decides that a failed observation is worth recording. This keeps
   `runGates` reusable and the write policy in one place.
4. **"Read-only" narrowed, not dropped.** `check` never writes *state*; docs
   now say precisely that, and list the four writers of `checks.md`.

## Alternatives

- Log every check result: rejected — ledger spam; passes during inspection are
  re-proven by `advance` when it matters.
- A separate `logs/inspections.md`: rejected — a second ledger is a second
  event stream; one audit file per bundle.
- Have the gate library append: rejected — mixes evaluation with persistence
  and makes every gate test need a run dir.

## Risks / Trade-offs

- A failing `--gate all` writes one row with many errors; acceptable (same as
  `advance` failures).
- Repeat inspections accumulate rows; acceptable for an append-only audit and
  consistent with `advance` behavior on retries.

## Migration Plan

None: existing bundles are unchanged until a check fails in them.
