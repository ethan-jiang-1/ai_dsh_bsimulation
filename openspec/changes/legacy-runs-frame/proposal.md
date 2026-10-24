# Proposal: legacy-runs-frame

## Why

The first change, `legacy-runs-core`, created the `legacy-runs` capability and
moved the legacy gate contract, the v7 reference gate, and the v8 structure
gate. The remaining two headline compatibility requirements are still in
`run-protocol`: the v8 init artifact set and the v8 H0 question in the frame
gate. They are the frame/init pair, so they land together as the second slice.

## What Changes

- Add two requirements to `legacy-runs`, text and scenarios unchanged:
  `A v8 case starts without later-phase artifacts` and
  `The v8 frame carries the H0 question`.
- Remove those two requirements from `run-protocol` with REMOVED entries and a
  Reason/Migration pointing at `legacy-runs`; behavior is unchanged.
- Move the two `docs/spec-trace.md` rows from `run-protocol` to `legacy-runs`;
  the tests they name stay unchanged.
- Mark the `run-protocol-split` card `毕业门: 已过` after the change exists, and
  close it after this change archives.
- 明确不做：不搬 `Legacy runs keep their contract` 等 core 三条（已归档）；不
  搬五条 embedded 条款（留给 `run-protocol-slim`）；不改变任何 gate 行为，
  不迁移历史 run，不动 `vendor/dsh`。

## Capabilities

### New Capabilities

- none: `legacy-runs` already exists from `legacy-runs-core`.

### Modified Capabilities

- `legacy-runs`: add the v8 init artifact set and the v8 frame H0 question.
- `run-protocol`: remove the same two headline requirements.

## Impact

- Owner files: `openspec/specs/legacy-runs/spec.md`,
  `openspec/specs/run-protocol/spec.md`, `docs/spec-trace.md`,
  `_backlog/issues/run-protocol-split.md`.
- Compatibility: the two requirements move verbatim; no run, gate, or command
  behavior changes.
- Acceptance: `openspec validate legacy-runs-frame --strict`,
  `pnpm openspec:check`, `pnpm test`, and `pnpm verify` are green; the
  `spec-trace` guard still has one row per requirement; the index is current.

## Decomposition

- source_issue: `run-protocol-split`
- change_count: 2
- why_this_many: the card's first segment is two reviewable slices; the core three headline requirements already landed, this change is the v8 init/frame pair
- not_split_because: both extend the same `legacy-runs` capability and share one Purpose; splitting per requirement would make a change factory
- landing_order: `legacy-runs-core` (archived) → `legacy-runs-frame` (this change)

## Change Focus

- primary owner: `openspec/specs/legacy-runs/spec.md`
- seam: protocol
- bounded question: can the last two headline compatibility requirements move verbatim without changing the v8 init or frame gate?
- adjacent contracts: `_backlog/methods/issues-to-openspec.md`, `docs/spec-trace.md`, the `run-protocol-split` card
- evidence seam: `openspec validate --strict`, the `spec-trace` guard, `pnpm test`, `pnpm verify`
- not in scope: the five embedded legacy clauses, any behavior change, the later run-gates/case-artifacts split
- triggered policies: none: repo documentation/spec move; no admission policy path applies

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/legacy-runs/spec.md`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Step 2 capability table
- earliest capture layer: `openspec validate --strict` and the `spec-trace` guard
