# Design

## Context

The PEV gate was structural: it checked that `PLAN.md`, `EXECUTE.md`,
`VALIDATE.md`, and `DISPOSITION.md` exist and that `VALIDATE.md` names a
`validation_verdict`. It did not read the value. A failed validation could pass
the gate, and `bsim advance` could move the run forward.

## Goals / Non-Goals

- Goal: fail closed on any newest verdict other than `pass`.
- Goal: keep the check narrow and testable.
- Non-goal: adjudicate a disputed validator finding.
- Non-goal: add a human override command or auto-run a fourth validator.

## Decisions

1. **Require `validation_verdict: pass` exactly.** Missing, `fail`, or any other
   value fails the gate.
2. **Only the newest iteration.** Iter-2 may fail and iter-3 may pass; the gate
   reads the newest `iter-*`, matching the existing lane selection.
3. **Fail closed.** A disputed fail requires a human decision or a new
   independent validation; the gate never treats a Lead disposition as a pass.
4. **No state rewrite.** `runs/sample-2` stays at `simulated`; its gate now fails
   honestly. Reversing or re-running is a human decision.

## Alternatives

- **Warn only:** rejected; the bug is that a fail can advance.
- **Require pass or an explicit human override file:** rejected for now; no
  override contract exists, and a file could be forged by the Lead.
- **Fourth-validator auto-orchestration:** rejected; that is a separate product
  decision and outside this gate fix.

## Risks / Trade-offs

- A legitimate disputed fail blocks the run until a human acts; that is the
  intended fail-closed behavior.
- Historic runs with a fail verdict now show `check pev` red; that is honest.
- The gate proves the verdict value, not the validator's arithmetic.

## Migration Plan

No data migration. `runs/sample-2` remains at `simulated` and its H1 review
records the required human decision. Future runs must produce a passing newest
iteration before advancing.
