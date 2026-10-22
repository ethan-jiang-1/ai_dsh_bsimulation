# Design

## Context

`checkFinal` uses `has(text, section)` for each required heading. That proves a
heading exists, not that anything is under it. The evidence-map section is the
one place a FINAL is supposed to anchor its claims, so an empty one is the
cheapest possible fake delivery.

## Goals / Non-Goals

- Goal: the gate fails on an empty evidence map and names it.
- Goal: the spec stops implying a line-level citation parser exists.
- Non-goal: judging whether a reference supports its claim.

## Decisions

1. **Check the section body, not the whole file.** A `B-*` anywhere else (say, in
   the basis summary) must not satisfy the evidence map.
2. **Accept any reference-shaped line** (a table row, a backticked path, a
   `B-`/`D-` token). The real `sample-1` map is a table; a minimal brief may be a
   bullet list.
3. **Name the human half in the requirement.** "Every material claim cites" is a
   judgment; the gate can only demand the map. The spec says so.

## Alternatives

- Parse every paragraph for a citation. Rejected: it rejects legitimate summary
  prose and invites citation spam; the real FINAL has uncited narrative lines.
- Require `B-\d+` and `D-\d+` tokens in the map. Rejected: the real map says
  "24 B-* inputs" and cites DEC ids; that is good practice and would fail.

## Risks / Trade-offs

- A one-word evidence map ("TBD") would pass. `TBD` is already rejected, and the
  H1/H2 reviewer sees the map; the gate is a floor, not a judge.
- The historical `sample-1` FINAL passes this rule but still fails `structure`
  for its null digest; this change does not revive it.

## Migration Plan

1. Red test: a FINAL with an empty evidence map fails.
2. Implement the section-body check.
3. Update the spec delta; archive; re-run `pnpm verify` and `pnpm test`.
