# Design

## Context

- Touched plane: test harness only (`probes/eval` + `tests/checks/eval`), zero runtime or prompt change.
- Checked rejected: `R-001` (`vendor/dsh/` untouched), `R-050` (no frozen archive edits), `R-052` (proof lives in the public `validate`/oracle seams; legacy hashes preserved), `R-054` (no relaxation of `repeat >= 3` or live-eval rules).

## Goals / Non-Goals

- Goals: remove the three HOW-oracle false negatives found in W2 (`panel` format, `basis` row id, `explain` duplicated source read); make per-slice gold come from the product canonical writer; prove `--self-check --track organic` covers that path.
- Internalize the durable rule in `docs/engineering/evaluation.md` (“Oracle authoring rules (WHAT, not HOW)”) and point `probes/eval/README.md` at it, so future eval work does not re-learn the same HOW-oracle lesson.
- Non-Goals: change any product prompt/skill/runtime behavior; run a live model eval; fix H0 headless answer keys (needs a separate deterministic operator-policy design); touch legacy 29-slice `PINNED_LEGACY_SHA`; add a new gate.

## Decisions

1. **Panel expects canonical sections, not a legacy inline label.** The official `bsim panel tally --write` / `panel-render.ts` produces `## Consensus\n\nSplit (...)` and `## Dissent\n\n- ops (...)`, and the `panel` gate already parses those sections. Change the case's required patterns to the canonical section forms and make the gold action call `writePanelTally(runDir)`; legacy hand-written `Consensus: mixed ...` is no longer the target.
2. **Basis semantic, not row order.** Replace the `B-003[^\n]*constraint[^\n]*FC-1` regex with a semantic row assertion: any `B-\d+` row declaring `constraint` and `FC-1`. The `basis` gate already verifies the actual ledger; the oracle must not require a particular row number.
3. **One source-grounding predicate.** `requireReadSources` accepts a succeeded read of `basis/sources.json` or `basis/BASIS.md` (whose `## Sources` table carries the same facts), matching the ECG owner. Missing both still fails closed.
4. **Canonical gold is the calibration.** A per-slice gold that is hand-written in the oracle's own preferred text proves nothing about the product path. Use the real product writers for panel gold; add tests that lock this canonical path and the semantic row/read-source regressions.
5. **Durable rule, not just a diff.** Add `docs/engineering/evaluation.md` “Oracle authoring rules (WHAT, not HOW)” (contract check vs re-encoding; canonical gold; one evidence predicate; legacy fingerprint boundary) and a pointer in `probes/eval/README.md`.

## Alternatives

- Keep the old inline patterns and add "also match canonical" — rejected: leaves a second presentation contract and keeps the test coupled to two formats instead of the gate's section semantics.
- Keep `requireReadSources` as a hard `sources.json`-only check — rejected: it penalizes a correct grounded answer that reads the same `## Sources` table from `BASIS.md`, and it contradicts ECG.
- Hard-code the gold in the new canonical format by hand — rejected: still an oracle mirror, not a product-path proof.
- Promote to openspec/rejected/: no (local eval correction; no new durable rejected route)

## Risks / Trade-offs

- Looser-looking regexes could hide a real missing field: mitigated by the existing `panel`/`basis` gate expectation in `expectedGates`, semantic row matching, and the new negative tests (missing both sources, wrong role/frame, no split/dissent).
- Changing organic cases changes their `evalSetSha`; this is expected and does not touch legacy `PINNED_LEGACY_SHA`.
- Gold via `writePanelTally` depends on the panel fixture's verdict files; the fixture already writes three valid split verdicts, so it should succeed and remains deterministic.

## Migration Plan

none (test-harness-only change; legacy track untouched).
