# Design

## Context

`run-protocol` has 37 requirements. The gate group is the largest coherent block:
three of them move here, five in the next two changes. The behavior is already
implemented and tested; this is a contract move.

## Goals / Non-Goals

- Goal: a `run-gates` capability that owns gate applicability, failure
  accounting, and publish evidence.
- Non-goal: changing a gate, a CLI, an artifact, or a test.

## Decisions

- **Move the text verbatim.** The requirement text and scenarios are copied
  unchanged; only the capability changes. This keeps the behavior review-free.
- **Reason and Migration on every REMOVED block.** A reader of `run-protocol`
  must find where the rule went.
- **Capability born in this change.** The Step 2 table row lands with the new
  spec directory; the process gate rejects a row without a spec or delta.
- **One batch per envelope.** Three moved requirements = three REMOVED + three
  ADDED = six blocks, the D54 maximum.

## Alternatives

- **Move all eight in one change.** Rejected: sixteen blocks, twice the envelope;
  the archive p90 is four requirements.
- **Leave the gate rules in `run-protocol`.** Rejected: the gate contract has no
  owner and the process tab has to cite it generically.
- **Move HITL and state rules too.** Rejected: they are not gate applicability;
  `Headless HITL`, `review route`, and `block` stay in `run-protocol`.

## Risks / Trade-offs

- **Risk:** a half-split leaves two owners. **Mitigation:** the card's map fixes
  three batches; this is batch 1 of 3.
- **Risk:** a trace row drifts. **Mitigation:** the trace test runs in
  `pnpm test`; the archive commit moves the rows with the spec.

## Migration Plan

`openspec archive` applies the delta: `run-gates` is created with the Purpose and
three requirements, and `run-protocol` loses them. No code or data migration.
