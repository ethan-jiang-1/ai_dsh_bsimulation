# Design

## Context

OpenSpec owns capability boundaries and requirement-level deltas. The backlog
bridge owned the graduation procedure but not the cardinality question. Without
a rule, agents default to either one change per task/file or one giant change.

## Goals / Non-Goals

- Goal: make the fewest-changes rule explicit and visible at every entry point.
- Goal: make the reason auditable in the issue and the proposal.
- Non-goal: change any runtime behavior or add a capability.
- Non-goal: enforce a hard numeric cap; N > 3 is a review smell, not a parser
  rule.

## Decisions

1. **Default 1; 0 for pure implementation/docs; N exceptional.** This preserves
   OpenSpec's reviewable delta and avoids a change factory.
2. **OpenSpec decides the boundary.** Split only at independent capability/
   contract, independent landing, or review/approval boundaries. File/layer/task
   splits are explicitly rejected.
3. **Two visible records.** The issue carries `## Change map`; the proposal
   carries `## Decomposition`. The proposal repeats the reason so it survives
   after the issue is archived.
4. **Doc-only changes omit the delta and archive with `--skip-specs`.** OpenSpec
   1.14.3 exposes `--skip-specs` on `openspec archive`, not a proposal field.
5. **Process gate, not prose-only.** `pnpm verify` checks the method, issue
   template, proposal template, and config markers.

## Alternatives

- **One change per file/layer/task:** rejected; implementation layout is not a
  contract boundary and multiplies approvals.
- **Always one change per capability:** rejected; a single coherent behavior may
  touch adjacent capabilities and should stay one reviewed change.
- **No OpenSpec change for governance:** rejected; the bridge itself is a
  contract and needs a reviewed landing.
- **Hard cap of three:** rejected; the count is a judgment; three is a re-scope
  smell, not a schema rule.

## Risks / Trade-offs

- Agents may still over-split; the issue's Change map and proposal Decomposition
  make the reason reviewable.
- A process gate checks presence, not judgment; human review still decides the
  boundary.
- The rule adds two small sections to every issue/proposal; that is the cost of
  an auditable decision.

## Migration Plan

No data migration. Existing specs and runs are unchanged. Future issues use the
new template; future proposals declare Decomposition. Archive this change with
`openspec archive backlog-change-cardinality --yes --skip-specs`.
