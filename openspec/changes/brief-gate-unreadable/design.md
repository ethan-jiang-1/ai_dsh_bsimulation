# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-206 | `assessment/DECISION.json` parses to `null` | the brief gate says both "must contain a JSON object" and "is missing" | `tests/lib/gates/brief.e2e.mjs` :: `the brief gate does not call an unreadable brief missing` |

## Context

`briefStatus` returns `{brief: null, errors: [...]}` for an unreadable brief
(W3's shape) and `{brief: null, errors: []}` for an absent one. `checkBrief`
pushes `status.errors` and then unconditionally appends the missing line when
`!status.brief`, conflating the two.

## Goals / Non-Goals

Goals: one diagnosis per state (absent / unreadable / field-invalid) in the gate
output; a test that pins the unreadable case.

Non-goals: changing readiness, the legacy branch, or the field-level path.

## Decisions

1. **The read error is the diagnosis.** When `status.errors` is non-empty, the
   gate returns those errors and does not add "is missing".
2. **Absent keeps its line.** With no read errors and `brief === null`, the
   missing line is added exactly as before.
3. **The requirement gains the rule.** A short clause + scenario in the
   current-schema brief requirement, because the gate's output is its contract.

## Alternatives

- **Always say "missing or unreadable"** (lost): it hides which state the case is
  in; the reviewer/human needs the exact failure.
- **Drop the missing line entirely** (lost): an absent brief still needs its
  specific instruction.

## Risks / Trade-offs

- None beyond the corrected text; scripts that matched the old double line would
  see one line, which is the intent.
