# Design

## Context

`basis/BASIS.md` is the human view and `basis/basis.json` the machine view. The
live runs keep them aligned: 30 and 50 items, full fields. The gate trusted the
Markdown header only, so it could not see a blank role or a machine item with no
source. The scenario gate had the opposite problem: it over-constrained the
base-only case and under-constrained numeric outputs.

## Goals / Non-Goals

Goals: one machine source for Basis rows with a cross-check against the Markdown;
decision-critical gaps fail unless routed to a human; a derived-metric table that
makes "computed, not narrated" checkable; a base-only path with a reason.

Non-goals: a calculator, FINAL/panel content, live-run repair, a new state file.

## Decisions

- **Validate `basis.json` items, not only the Markdown table.** The JSON is the
  machine view and carries every field; the Markdown is the human projection.
  The gate requires the same B-* id in both and refuses either-side orphans.
- **Conflict register stays a human table, not a second schema.** A conflict row
  may have a `conflict` column instead of `value_kind` in Markdown, but its JSON
  item must be complete. This matches the live `acme` artifact without
  inventing a second machine format.
- **Decision-critical missing/conflicting rows route to a human.** `human_now`
  or `hard_stop` is required; `needs ...` is a request for evidence, not a
  routed decision.
- **Derived Metrics is a table, not a prose scan.** The gate cannot reliably
  find every number in prose; it can require a table with formula and Basis
  refs, and the template makes the table the default.
- **Base-only uses `no_alternative_reason`.** A free-text "why" column is
  checkable for presence and keeps the trigger/owner requirements intact.

## Alternatives

- Gate only the Markdown table: rejected; `basis.json` can drift silently.
- Add a separate conflict-table schema: rejected; two machine formats for one
  ledger.
- Scan prose for numbers: rejected; false positives and false confidence.
- Require an alternative unconditionally: rejected; the spec's one-scenario
  case is real, and a reason is a better control.

## Risks / Trade-offs

- `runs/acme-ai-cost` will fail `--gate basis` on the `needs ...` routes. That
  is the honest result; the run is at `reviewed`, so it is not blocked from
  closing, but the audit now names the gap.
- Runs without a Derived Metrics table will fail `--gate scenario`; the
  template and NODES gain the section.
- The 500-character requirement limit means details live in scenarios, not the
  requirement paragraph.

## Migration Plan

No data migration. New runs get the sections from the template. A live run that
needs to pass `--gate basis` must route decision-critical gaps to `human_now` or
`hard_stop`, or record a deviation; do not hand-edit state.
