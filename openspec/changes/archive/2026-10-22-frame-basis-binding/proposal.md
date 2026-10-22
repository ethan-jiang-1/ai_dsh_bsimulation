# Proposal: 2026-10-22-frame-basis-binding

## Why

The H0 frame now exists (`frame/GOAL.md`) and is gated at `framed`, but a Basis
row with `role: constraint` or `role: decision_preference` still carries only a
free-text `source_ref`; nothing ties it to the human’s `FC-*`/`DP-*`. The frame is
the authority, but the Basis can contradict or ignore it.

## What Changes

- Add a `frame_ref` column to the Basis Markdown table and `basis.json` item.
  For a v3+ run, a `constraint`/`decision_preference` row must name an `FC-*` or
  `DP-*` that exists in `frame/GOAL.md`; any non-empty `frame_ref` must resolve.
  Other roles leave it empty.
- Extend the existing `basis` gate with the version-conditional check; no new
  gate or state field.
- Update the `BASIS.md` template, the test helper, the `basis` skill, and the
  docs; the frame gate/ids are change 1/2.
- 明确不做：no new digest, no second ledger, no prose-quality check, no change to
  the H1/H2 gates.

## Capabilities

### New Capabilities

- none: `simulation-basis` owns the Basis and its rows.

### Modified Capabilities

- `simulation-basis`: the Basis constraint/preference row resolves to the H0
  frame.

## Impact

- Owner files: `src/lib/gates/basis.mjs`, the Basis templates, the `basis` skill,
  `docs/design/30`/`50`, the test helper, and tests.
- Compatibility: v3+ only; a v0–v2 Basis skips the check; no new version (both
  I3 changes define the same v3 contract and land together).
- Acceptance: missing/unknown `frame_ref` fails; a valid `FC-*`/`DP-*` passes;
  `pnpm verify`, `pnpm test`, `pnpm openspec:check` stay green.

## Decomposition

- source_issue: `2026-10-22-h0-h1-decision-frame`
- change_count: 2
- why_this_many: change 1 owns the frame/authorization/review gates; this change
  owns the Basis binding, which lives in `simulation-basis`.
- not_split_because: the binding cannot be verified without the frame ids from
  change 1, and the frame has no consumer without the binding.
- landing_order: 1/2 human-control-gates; 2/2 frame-basis-binding

## Change Focus

- primary owner: `simulation-basis`
- seam: gate
- bounded question: can a Basis constraint or decision preference evade the H0
  frame?
- adjacent contracts: `run-protocol` (the frame gate and ids), the frame template.
- evidence seam: `tests/lib/frame-binding.test.mjs`.
- not in scope: a new gate/state/digest, prose quality, the H1/H2 gates.
- triggered policies: none: no policy file applies; this is the
  `simulation-basis` frame binding.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/gates/basis.mjs`, the Basis
  templates, the `basis` skill, `docs/`.
- single home: `openspec/specs/simulation-basis/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-h0-h1-decision-frame.md`
- earliest capture layer: a keyless test in `tests/lib/frame-binding.test.mjs`
