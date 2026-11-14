# Proposal: gate-section-fence

## Why

Three gates implement "the section exists" as a case-insensitive full-text
substring: the structure gate checks `- phase: <state>` anywhere in `CURRENT.md`,
and the assessment/basis gates check `## Core conclusion`, `## Human decisions
needed`, and `## Readiness Summary` anywhere. A heading or phase line inside a
fenced code block therefore satisfies the gate while the real document is stale
or missing ([`BUG-068`](../../../_backlog/bugs/BUG-068-gate-heading-substring.md)).

## 可观察断言

- 入口: `bsim check --gate structure|assessment|basis` on a run whose document has the required heading only inside a fenced block.
- 看到: the gate fails naming the missing real section/phase; a real heading still passes.
- 反例: restore `has()` for any of the three checks; the fenced-heading test goes red.

## What Changes

- `md.mjs` gains fence-aware `hasSection` / `hasLine` and section readers that skip fenced headings.
- The structure gate requires the phase line on a real line; assessment/basis require real headings.
- A regression covers all three gates with the text inside a fence and the real section absent.
- 明确不做：changing what sections each document requires, parsing nested fences, or changing `has()` for non-structural prose checks.

## Capabilities

### New Capabilities

- none: `run-gates` owns gate predicates.

### Modified Capabilities

- `run-gates`: a gate's section/header requirement reads document structure, not fenced text.

## Impact

- Owner files: `src/lib/md.mjs`, `src/lib/gates/structure.mjs`, `src/lib/gates/assessment.mjs`, `src/lib/gates/basis.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`.
- Compatibility: real sections pass as before; fenced copies stop counting.
- Acceptance: the new test is red before the fix; `pnpm test`, `pnpm verify:fast`, and `prove-red` for BUG-068.

## Decomposition

- source_issue: `BUG-068-gate-heading-substring`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one shared markdown-structure predicate for three gates.
- not_split_because: fixing one gate would leave the same parser hole in the other two.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `run-gates` gate predicates
- seam: gate
- bounded question: When does a document "have" a section or phase line?
- adjacent contracts: CURRENT.md derivation, assessment Basis, Basis Readiness.
- evidence seam: one negative test per gate with a fenced copy.
- not in scope: nested fences, changing required sections, the final header scope (separate change).
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `hasSection`/`hasLine` in `src/lib/md.mjs`
- discovery entry: `bsim check --gate structure|assessment|basis`
- earliest capture layer: the gate predicate
