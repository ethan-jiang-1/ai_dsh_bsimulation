# Design

## Context

`FINAL is the sole terminal deliverable` already says FINAL is allowed at `reviewed`, `validated`, and `closed`; the source-map requirement repeats the rule. `pack.mjs` renders `旧版（schema < 9）`, `未就绪` plus `- 缺：<field>`, and `未提供`; the spec paraphrases them. `init.mjs` creates `panel/verdicts` but not `panel/brief.md`, so the "init scaffold" scenario describes a file that does not exist.

## Goals / Non-Goals

- Goal: one owner for FINAL timing and one set of marker strings that match the pack.
- Goal: the panel scenario describes an unfilled `panel/brief.md`, not an absent scaffold.
- Non-goal: change brief/pack/panel code or gates.

## Decisions

- Remove the trailing FINAL-timing sentence from the source-map requirement; keep the source-map, judgment, and `DEC-*` rules.
- Quote the actual markers: `旧版（schema < 9）`, `未就绪` with `- 缺：<field>`, and `未提供`.
- The panel scenario's WHEN becomes an empty `- Run:` or `- Decision question:` line in `panel/brief.md`; the scenario name stays.

## Alternatives

- Keep the timing sentence and delete it from `FINAL is the sole terminal deliverable`: rejected — the terminal-deliverable requirement is the natural owner.
- Keep the paraphrased markers: rejected — the spec then disagrees with the pack output a reader sees.
- Add an init scaffold to make the old scenario true: rejected — it would change the phase-aware init and duplicate the Lead's write.

## Risks / Trade-offs

- Quoting the legacy marker ties the spec to the current wording; a copy change would need a text update, but the marker is user-visible and already tested.
- Dropping the timing sentence could hide FINAL-at-reviewed from a reader who only reads this requirement; the sentence is one link away and the requirement title is about the source map.

## Migration Plan

1. Write the delta with three MODIFIED blocks.
2. Keep the trace rows; confirm their proofs still exist.
3. Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; archive with the issue linked.
