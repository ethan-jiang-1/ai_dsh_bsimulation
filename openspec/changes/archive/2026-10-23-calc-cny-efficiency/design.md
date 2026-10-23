# Design

## Context

- The v6+ scenario gate computes every `## Derived Metrics` row from the closed
  `FORMULAS` registry and the numeric `B-*` values; the Markdown and JSON outputs
  and the unit must match the computed values.
- The registry has four EUR SaaS formulas. The real acme BP is a CNY business;
  its core metric is human efficiency, revenue / headcount, in `CNY/person`.
- The T-004 case is at `simulated` with an approved Basis; it cannot write an
  honest derived metric today. A fake EUR unit or a hand-written output would
  defeat the gate.

## Goals / Non-Goals

Goals:

- One registered formula for CNY human efficiency, derived only from numeric
  `B-*` inputs.
- Existing formulas and their contracts unchanged.
- The acme scenario can use the formula and pass the gate without inventing a
  number.

Non-Goals:

- No FX conversion or currency assumptions (the BP has no FX input).
- No general expression evaluator; the registry stays closed.
- No change to the scenario gate, the run protocol, or the run bundle.

## Decisions

1. **Add `calc.human_efficiency.v1`.** Parameters `revenue` and `headcount`;
   unit `CNY/person`; decimals `0`; `revenue / headcount`. A CNY denominator is
   one head for one year; the zero-decimal output matches the BP's 万-level
   figures.
2. **Keep the registry closed.** Do not add an expression parser; a new metric
   is a new registered formula with a named unit. This preserves the gate's
   determinism and the unit check.
3. **Do not alter `calc.revenue.v1`.** Changing its unit would break existing
   EUR runs; a CNY revenue formula is unnecessary for the acme derived metric,
   whose revenue input is already a `B-*` number.
4. **Test the failure modes.** Missing, extra, and non-numeric parameters must
   throw exactly like the other formulas; a zero headcount must not silently
   produce zero/Infinity.
5. **The scenario gate stays unchanged.** The new formula is a registry entry;
   the gate's compute/unit/output checks are the same.

6. **The command shares the gate's numeric filtering.** `bsim calc` previously
   required every `B-*` value to be a number and failed on B-001 (a rule), while
   the gate skipped non-numeric values. Extract `numericBasisValues` and use it in
   both; a derived input that is missing/non-numeric still fails by name.

## Alternatives

- **Use `calc.revenue.v1` and label the unit EUR.** Rejected: fakes the currency
  and would make the brief's CNY figures incoherent.
- **Hand-write the derived output.** Rejected: the gate requires a registered
  formula and a matching computed output; hand-writing bypasses the contract.
- **Convert CNY to EUR.** Rejected: the BP provides no FX rate; inventing one
  adds a hidden assumption.
- **Add a general expression engine.** Rejected: arbitrary expressions are not
  deterministic/auditable and widen the gate's surface.
- **Modify an existing formula.** Rejected: it would change every prior run's
  unit/output.

## Risks / Trade-offs

- **The formula is CNY-specific.** A future currency needs its own formula or a
  currency parameter; that is deliberate (no hidden FX).
- **Zero headcount.** `computeMetric` will reject a non-finite result; the test
  covers the input checks; the scenario must use a real `B-*` headcount.
- **Rounding.** Zero decimals matches the BP's 万 figures; the gate compares the
  rounded output exactly, so the scenario must use the rounded value.

## Migration Plan

None. Additive formula; no run or scenario is rewritten. The T-004 scenario
names the formula after the change lands.
