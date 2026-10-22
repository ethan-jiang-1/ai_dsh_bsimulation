# Design

## Context

The specs describe four checks the gates do not perform. Three are pure
conformance gaps: the run template and the real fixture runs already contain the
fields.

| Spec | Gate today | Real artifact |
|---|---|---|
| `decision-brief`: FINAL includes open gaps | 11-section list, no open gaps | `runs/sample-1/FINAL.md` has `## Open gaps` |
| `expert-panel`: top strengths + must-answer questions | neither key is required | every verdict has `top_strengths` and `must_answer` |
| `scenario-model`: “the scenario gate fails” | no scenario gate, not in `reviewed` | filled Driver Tree + Scenario Matrix |
| `50-run-state`: closed requires a `present` record | nothing checks it | `deliverables/presented` is in the raw log |

The fourth is not a missing field but a sequencing question: `present` happens
after `publish`, which happens after `closed`. Enforcing it at
`advance --to closed` would deadlock the documented order. It is deferred to a
change that makes `publish` the acceptance point.

## Goals / Non-Goals

- Goal: the artifact gates enforce the fields the specs already require.
- Goal: a run cannot reach `reviewed` with a blank scenario model.
- Non-goal: proving the arithmetic is right; the gate checks formula and `B-*`
  declaration, not correctness (PEV owns that).
- Non-goal: `present` enforcement, base-only scenarios, or a rewrite of the
  specs downward.

## Decisions

1. **Enforce, do not narrow.** The three gaps are implementation debt. Rewriting
   the specs to match weak gates would delete the product’s own promise.
2. **One shared Markdown table reader.** `sectionTable` + `column` live in
   `check.mjs` and are tolerant: case-insensitive headings, bold scenario names,
   blank template rows skipped, separator rows ignored. The same helper can
   serve future artifact gates.
3. **`scenario` is a first-class gate.** It joins `GATES`, `runGate`, and the
   `reviewed` set for every run type. `quick_review` needs it too: its roster
   omits panel/PEV, not the scenario model.
4. **Scenario minimum = base + one alternative.** `NODES.md` already states it.
   A base-only run is a future decision; the gate does not guess.
5. **`present` waits.** It belongs at `publish`, after `present`; mixing it into
   `advance` would create an impossible order. Separate change.

## Alternatives

- **Rewrite the specs to match the weak gates**: rejected. It would remove the
  open-gaps and verdict-independence promises to make the test green.
- **One gate per field (final-open-gaps, panel-keys)**: rejected. `final` and
  `panel` already own those artifacts; adding gates fragments the seam.
- **Enforce `present` at `advance --to closed`**: rejected for sequencing; the
  Lead must present after publish.
- **Require a numeric `formula_ref` per output row**: rejected as too deep for a
  Markdown gate; the Driver Tree’s formula + `B-*` refs is the enforceable
  minimum, and PEV checks the math.

## Risks / Trade-offs

- A run with a legitimate base-only scenario is blocked until the contract
  allows it. The error names `scenario`, and the issue records the decision.
- Markdown parsing is brittle if a run invents a new table shape. The helper
  looks for columns by name, not position, and real runs use the template shape.
- Existing `simulated` runs now need a valid scenario model before H1; both
  fixture runs already satisfy it.

## Migration Plan

No data migration. The gate applies to new advances; existing closed runs are
untouched. `sample-1` and `sample-2` scenarios are already filled.
