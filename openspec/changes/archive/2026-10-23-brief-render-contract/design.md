# Design

## Context

- `renderAgainst` reads `dissent[].claim`, `what_would_resolve|resolved_by`,
  `red_team[].failure_mode`, `kill_criterion`; `renderChange` reads
  `current` and `source|reason`.
- `validateBrief` requires `against.dissent` / `red_team` to be non-empty
  arrays but does not inspect their rows; `change` requires `variable`, `unit`,
  `period`, `effect`, `effect_kind` and a threshold/verification step, not
  `current` or `source`.
- The published T-016 brief used `{lens,dissent,position,refs}`,
  `{id,source,criterion,refs}`, and `change[].unit: "probe"` with no `current`;
  it passed every gate and rendered `undefined`.
- `openspec/specs/decision-brief/spec.md` names the top-level blocks but not
  the row fields.

## Goals / Non-Goals

Goals:

- One named row contract for the rendered brief, carried by the spec and the
  producer reference.
- Legacy compatibility: an existing v9 brief with `dissent`/`criterion` and no
  `current` still validates and now renders readable text.
- A hard stop at `--write`: a render containing `undefined` or
  `[object Object]` is refused before any file is written.

Non-Goals:

- No validator tightening that would retroactively fail the published v9
  brief; no schema bump.
- No re-render or edit of `runs/case-acme-lead` (published, terminal).
- No prose grading; the gate stays a form gate.

## Decisions

1. **Canonical fields.** `against.dissent[]`: `lens`, `claim`,
   `what_would_resolve` (fallback `resolved_by`).
   `against.red_team[]`: `failure_mode`, `kill_criterion`.
   `change[]`: `current`, `source` (fallback `reason`).
2. **Renderer aliases, not validator errors.** `claim` falls back to
   `dissent`; `failure_mode` / `kill_criterion` fall back to `criterion`;
   `current` falls back to `baseline` then "(not stated)"; `source` falls back
   to the row's `refs` then `reason` then "(not stated)". This fixes the
   published run's shape without retroactive invalidation.
3. **Write guard.** `writeBrief` renders the block first and refuses if it
   contains `undefined` or `[object Object]`; no file is written. The guard is
   the last line of defence for a future unknown shape.
4. **Spec + producer, one home.** The requirement lives in
   `decision-brief`; `reference/OPERATIONS.md` and the `synthesize` skill name
   the canonical fields so the author writes them.
5. **No schema bump.** The change is a rendering/contract clarification, not a
   new run artifact; v9 remains current and old briefs remain valid.

## Alternatives

- **Strict validator (require canonical fields).** Rejected: it would make the
  published `case-acme-lead` brief fail a re-check, and a terminal run should
  not become invalid because a later contract tightened.
- **Renderer aliases only, no guard.** Rejected: an unknown shape would still
  render `undefined`; the guard is cheap and names the fields.
- **Spec wording only.** Rejected: no test would fail the old behavior.
