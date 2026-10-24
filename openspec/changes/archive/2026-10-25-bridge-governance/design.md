# Design

## Context

The bridge's process gate reads the method's Step 2 table and compares it with `openspec/specs/*`. That works for existing capabilities, but a new capability exists only as a delta until archive: `legacy-runs-core` had to add its method row after the spec appeared, and the gate could not see the capability while the change was active. The same pattern will hit `case-artifacts` and `run-gates`.

The review metric has the same one-sided problem: the gate and index count `ADDED|MODIFIED` only. `legacy-runs-core` (A3/R3) shows 3, `run-protocol-slim-state` (A4/R2) shows 4, and a pure REMOVED change counts 0. The index column is called `Requirements`, so a reader thinks it is the whole contract move.

The split rule is repeated in `AGENTS.md`, `CONTEXT-MAP.md`, the method's opening, Step 2.5, `config.yaml`, the schema, and dev-loop. The summaries omit the review/approval boundary that actually justified the `run-protocol-slim` three-change split. The method also still says "the 40 archived changes", after six more archived changes; `docs/spec-trace.md` is a card acceptance criterion but not a method step; the trigger scan is described as required but only printed.

This change fixes the governance surface, not the product.

## Goals / Non-Goals

- Goal: a new capability can be named in the method while its delta is still active; archive needs no catch-up row.
- Goal: one count function serves the envelope and the index; the index shows A/M/R.
- Goal: the split rule has one canonical owner and the summaries link to it.
- Goal: stale boundary snapshots and duplicated shape lists leave the live docs.
- Non-goal: changing capability requirement text, product behavior, or any archived change.
- Non-goal: moving the method out of `_backlog/methods`; the path is stable, the label changes.
- Non-goal: retroactively tightening the 40 v1 archives; the envelope is active-only.

## Decisions

1. **Capability set = specs ∪ active deltas.** `process.mjs` reads `openspec/specs/<cap>/spec.md` plus every active `openspec/changes/<id>/specs/<cap>/spec.md`. The method table must contain each capability name. A row added during the change is accepted; after archive the delta disappears and the spec takes its place, so the set is stable. An abandoned change leaves a row with no spec or delta, which fails and is removed with the change.
2. **The method is a process contract.** Its Step 2 table is a gate input, not a card. `_backlog/README` states that cards/research are non-authoritative; the method is a process contract. No file move; the many links and the test paths stay stable.
3. **One delta counter.** `checks/openspec/delta.mjs` exports `deltaCounts(changeDir)` returning `{ added, modified, removed, renamed, total }`. `checkChangeShape` uses it for the envelope; `renderArchiveIndex` uses it for the columns. The old duplicated loops are deleted.
4. **Index shows A/M/R.** Header becomes `Added | Modified | Removed`; `README` says so. A move such as `legacy-runs-core` shows `3 | 0 | 3` instead of `3`.
5. **Envelope counts the whole move.** Keep `MAX_DELTA_ADDED_MODIFIED = 4`; add `MAX_DELTA_BLOCKS = 6` over A+M+R. The recent v2 moves are 5–6 blocks and pass; a pure 10-REMOVED change fails. This is a decision, not a retroactive re-grade; add a D-line.
6. **One split rule.** The method's opening and Step 2.5 carry the canonical three boundaries (capability/contract, landing, review/approval). `AGENTS.md`, `CONTEXT-MAP.md`, `config.yaml`, `schema.yaml`, and dev-loop link to the method or repeat only the canonical labels, not a different subset.
7. **Doc hygiene is part of the governance change.** Replace the `40 archived` sentence with the stable `before shape-v2-closeout` phrase; add spec-trace to Step 4; label the trigger scan a convention; update the config header; remove the method's duplicated proposal-section list; make archive audit v1 warnings and v2 errors; record the protected-set approval as a known limit rather than inventing a field with no consumer.

## Alternatives

- **Move the capability table to `openspec/capabilities.yaml`.** Rejected for now: the method is already a gate input, and a new YAML index adds a second surface without a second consumer. The union check solves the birth problem with less churn.
- **Count only ADDED/MODIFIED and rename the column.** Rejected: the recent wave is dominated by moves, and a pure removal still passes the envelope with zero counted. A/M/R is the honest query surface.
- **Raise the envelope to 8 blocks.** Rejected: 6 admits every recent v2 move; 8 would let a change that should be two changes pass. Revisit with evidence if a legitimate 7-block move appears.
- **Keep the split rule in every summary.** Rejected: the summaries already disagree; one canonical statement plus links is the only stable form.
- **Gate the trigger scan.** Rejected: the scan is judgment; the prior `openspec-flow-automation` decision kept it a report. Label it a convention.

## Risks / Trade-offs

- **Active deltas can register a capability that never lands.** The row is removed with the abandoned change; the process gate names the orphan. This is the same cost as a stale `openspec/specs` entry, with earlier visibility.
- **A/M/R columns widen the index.** The index is generated; the extra cells are cheap and the visibility is the point.
- **The total cap may reject a legitimate large move.** The design records the decision; a future exception is a new D-line, not a silent override.
- **The method is now explicitly a gate input.** The non-authoritative claim narrows to cards/research; the README says so, so the label and the gate agree.
- **Archive audit v1 warnings change the gate's loudness.** v1 history is allowed to be incomplete; only v2 closeout is hard. The existing archive is green, so no historical edit is needed.

## Migration Plan

1. Add the shared `deltaCounts` and failing process/index/envelope tests.
2. Update `process.mjs`, `archive-index.mjs`, and `checkChangeShape`; add the canonical split rule to the method.
3. Update the summaries, CHARTER, config, schema, READMEs, and spec-trace step.
4. Run `pnpm openspec:index`, `pnpm test`, `pnpm verify`, `pnpm openspec:check`; archive with `--skip-specs` and close `bridge-repair`.
