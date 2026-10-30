# Proposal: legacy-runs-core

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. Legacy H0 without explicit confirmation no longer holds; D84
> requires explicit confirmation for legacy and new cases. The legacy gate skip
> and no-migration rule survive. See [STATUS.md](../STATUS.md).


## Why

`run-protocol` carries 42 requirements and mixes the current phase protocol with
the v7/v8 compatibility contract. The archive has 19 deltas on that capability,
so every change has to read the legacy statements too. The `run-protocol-split`
card moves the five headline legacy requirements into a new `legacy-runs`
capability; this change lands the first three: the legacy gate contract, the v7
reference gate, and the v8 structure gate.

## What Changes

- Create `openspec/specs/legacy-runs/spec.md` with the three headline
  requirements, text and scenarios unchanged:
  `Legacy runs keep their contract`, `The reference move keeps the v7 gate`,
  and `The v8 structure gate follows the current phase`.
- Remove those three requirements from `run-protocol` with REMOVED entries and
  a Reason/Migration that point at `legacy-runs`; behavior is unchanged.
- Add a `legacy-runs` row to the method's Step 2 capability table after the main
  spec exists.
- Move the three `docs/spec-trace.md` rows from `run-protocol` to
  `legacy-runs`; the tests they name stay unchanged.
- 明确不做：不搬 `A v8 case starts without later-phase artifacts` 和
  `The v8 frame carries the H0 question`（下一张 `legacy-runs-frame`）；不搬
  `A run carries a write-once identity record` 等五条 embedded 条款（留给
  `run-protocol-slim`）；不改变任何 gate 行为，不迁移历史 run，不动
  `vendor/dsh`。

## Capabilities

### New Capabilities

- `legacy-runs`: the v7/v8 compatibility contract that current `run-protocol`
  should not carry.

### Modified Capabilities

- `run-protocol`: remove three headline legacy requirements; the current
  protocol text is otherwise unchanged.

## Impact

- Owner files: `openspec/specs/legacy-runs/spec.md`,
  `openspec/specs/run-protocol/spec.md`, `docs/spec-trace.md`,
  `_backlog/methods/issues-to-openspec.md`.
- Compatibility: the three requirements move verbatim; no run, gate, or command
  behavior changes. The archive and the existing tests keep their evidence.
- Acceptance: `openspec validate legacy-runs-core --strict`,
  `pnpm openspec:check`, `pnpm test`, and `pnpm verify` are green; the
  `spec-trace` guard finds one row per requirement; the archive index is current.

## Decomposition

- source_issue: `run-protocol-split`
- change_count: 2
- why_this_many: the card's first segment is two reviewable slices; this change is the core three headline requirements, `legacy-runs-frame` is the v8 init/frame pair
- not_split_because: both create the same capability and share one Purpose; splitting per requirement would make a change factory
- landing_order: `legacy-runs-core` (3) → `legacy-runs-frame` (2)

## Change Focus

- primary owner: `openspec/specs/run-protocol/spec.md`
- seam: protocol
- bounded question: can the three headline legacy requirements move verbatim into a new capability without changing a gate, a test, or a run?
- adjacent contracts: `_backlog/methods/issues-to-openspec.md`, `docs/spec-trace.md`, the `run-protocol-split` card
- evidence seam: `openspec validate --strict`, the `spec-trace` guard, `pnpm test`, `pnpm verify`
- not in scope: the v8 init/frame pair, the five embedded legacy clauses, any behavior change
- triggered policies: none: repo documentation/spec move; no admission policy path applies

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/legacy-runs/spec.md`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Step 2 capability table
- earliest capture layer: `openspec validate --strict` and the `spec-trace` guard
