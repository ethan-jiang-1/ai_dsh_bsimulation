# Design

## Context

D37 makes v8+ init create empty phase directories; the Basis files are written at the `basis` phase. `init.mjs` does not write `sources.json`. The first ledger write seeds `SRC-1` for the BP. `run-protocol` owns the restricted web guard. The old spec still says init seeds the ledger, that readiness waits for I5, and that `simulation-basis` owns the web denial.

## Goals / Non-Goals

- Goal: the Basis presence and first-source seeding match the phase-aware init.
- Goal: one owner for restricted web denial (`run-protocol`) and one for readiness (assessment).
- Non-goal: change init, ledger, gate, or guard code.

## Decisions

- `Every run owns one Basis ledger` is scoped from the `basis` phase; the scenario says a run entering `basis` has the templates.
- `Every Basis source has an id and a ledger` says the first ledger write seeds `SRC-1` and `init` does not write `sources.json`.
- `Source readiness and sensitivity are declared` keeps the values and the `secret` refusal; the restricted web denial points to `run-protocol`.
- `Basis rows resolve source ids` drops the I5 deferral; free text is allowed and readiness belongs to assessment.

## Alternatives

- Make init write the ledger to match the old text: rejected — it would reverse D37 and create empty Basis artifacts at intake.
- Keep the I5 wording: rejected — I5 is historical; the assessment contract now owns the rule.
- Keep the web guard in both specs: rejected — two owners for one denial.

## Risks / Trade-offs

- The restricted scenario keeps its name but now points at the run-protocol guard; a reader may expect the denial text here, so the requirement names the owner explicitly.
- The first-write seeding is less explicit about which command writes; the ledger writer is the only writer and the requirement names it.

## Migration Plan

1. Write the delta with four MODIFIED requirement blocks.
2. Keep the four trace rows; confirm their proofs still exist.
3. Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; archive with the issue linked.
