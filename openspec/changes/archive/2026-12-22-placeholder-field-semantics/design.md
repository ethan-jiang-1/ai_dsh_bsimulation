# Design

## Context

Four existing artifact gates interpret required prose/table cells too shallowly.
`plan.ts` uses a local truthiness check for labelled `unknown` values, while
`run-question.ts`, `gates/final.ts`, and `lib/methods/what-if.ts` each test a
different subset of emptiness/placeholder values despite the shared fail-closed
`document.ts` vocabulary. Owners are Node gate helpers; no UI or vendor code is
involved.
- Checked rejected: `openspec/rejected/run.md` R-024 (use shared document
  helpers), R-060 (do not unboundedly emulate shell); no rejected route revived.

## Goals / Non-Goals

- Goal: each gate rejects a placeholder or label-only value for its required
  semantic field and preserves concrete values and existing controls.
- Non-goal: model interpretation, new contract clauses, altering missing-field
  wording, changing unrelated gate rules, or rewriting documents.

## Decisions

- Reuse `isPlaceholderText` (and `isPlaceholderBlock` where a prose section can
  span lines) instead of introducing another vocabulary.
- For PLAN's `unknown` special syntax, parse the text after the owner and route
  labels and require both values to be non-placeholder; mere occurrence of a
  label no longer suffices. Values remain scoped to the labelled cell.
- For FINAL use block mode with `allowTable: true`, so a table-only section is
  not misclassified while a list of placeholder lines is rejected.
- For Scenario check the formula with the shared predicate while retaining the
  existing missing-formula diagnostic so callers/tests stay stable.
- No schema, protocol, or state migration.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-951 | PLAN unknown cell with empty owner/route label values | gate returns ok:true | `tests/lib/gates/round4-field-semantics.spec.ts :: PLAN unknown needs non-placeholder owner and route values` |
| BUG-952 | confirmed H0 question is TBD/待定/TODO/placeholder | frame gate returns ok:true | `tests/lib/gates/round4-field-semantics.spec.ts :: confirmed frame rejects placeholder decision questions` |
| BUG-956 | Key judgments is a two-line 待定 block | final gate returns ok:true while brief gate rejects | `tests/lib/gates/round4-field-semantics.spec.ts :: FINAL rejects a multi-line placeholder prose section` |
| BUG-962 | Driver Tree formula is TBD | scenario gate returns ok:true | `tests/lib/gates/round4-field-semantics.spec.ts :: scenario Driver Tree rejects placeholder formulas` |

## Guard Decision Table

This change tightens four read-only gate predicates; it adds no new mutating
guard, file access path, or session state. The governance columns are therefore
not applicable to the predicate changes; existing containment/read handling is
unchanged and covered by the prior suites.

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| Required field placeholder check | concrete value passes | empty/placeholder/multi-line placeholder rejected deterministically | same vocabulary, no format version change | same predicate | read-only and session-independent | same result; no state writes |
| PLAN unknown owner/route value | concrete unknown with both values passes | missing or placeholder value rejected | existing `unknown` syntax only | same syntax | read-only and session-independent | same result; no writes |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| N/A: predicate consumes already-read gate text | Existing containment unchanged | Existing contained unreadable errors unchanged |

## Alternatives

- Add four local regex lists: duplicates the placeholder vocabulary and drifts;
  rejected in favor of the shared `document.ts` predicates.
- Weaken tests or edit contracts so placeholders become allowed: rejected; the
  existing contracts already require concrete values.
- Promote to openspec/rejected/: no (no new durable route; existing R-024 remains the guidance)

## Risks / Trade-offs

- A legitimate value that is wholly `TBD`/placeholder should fail; prose that
  merely contains a placeholder word in a longer concrete sentence is not
  rejected by `isPlaceholderText` (the FINAL block helper only rejects when all
  narrative lines are placeholders). Existing gate suites are the boundary.
- PLAN's unknown-value parsing must accept labels near punctuation and avoid
  falsely rejecting concrete English/Chinese owner and route text.

## Migration Plan

none

## Open Questions

none
