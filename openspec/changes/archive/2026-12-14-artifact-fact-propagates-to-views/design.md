# Design

## Context

Plane: deterministic software plane. One gate entry (`runGate`), one document
grammar (`lib/document.ts`), one artifact reader (`lib/read.ts`), one cockpit
projection, one client contract module.

- Checked rejected: run (R-021 log-first publish, R-023 HITL), repo (R-050 red-first, R-052 lane suffixes). None forbids this repair.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-760 | `FINAL.md` replaced by a directory | brief gate passes | `tests/lib/gates/artifact-gates.spec.ts :: the brief gate fails a FINAL that is a directory` |
| BUG-759 | stale `source_iteration` | pack renders clean | `tests/lib/gates/artifact-gates.spec.ts :: bsim pack degrades a brief whose state-bound provenance the brief gate rejects` |
| BUG-764 | `* Run：` label | migrated copy fails `--gate panel` | `tests/cli/commands.spec.ts :: migrate-case rewrites every panel-brief run label the panel gate accepts` |
| BUG-761 | absolute evidence path | decoy passes | `tests/lib/gates/artifact-gates.spec.ts :: final refuses an absolute evidence path even when a same-named file exists in the case` |
| BUG-770 | fresh intake case | rail says confirmed | `tests/lib/cockpit/cockpit-process.spec.ts :: a fresh intake case reports intakePending until frame_run confirm` |
| BUG-776 | `FINAL.md` is a directory | rail says pending | `tests/lib/cockpit/cockpit-process.spec.ts :: a FINAL directory is a degraded deliverable, not a pending one` |
| BUG-778 | truncated `state.json` | raw parser text | `tests/cli/commands-errors.spec.ts :: status names the artifact and the class instead of raw parser text` |
| BUG-775 | symlinked FINAL | `G18: G18: …` | `tests/lib/gates/artifact-gates.spec.ts :: each gate failure names its rule and artifact exactly once` |
| BUG-769 | unreadable `runs/` | empty state | `tests/contracts/cockpit-cases-client.spec.ts :: an unreadable runs directory renders a degraded row, not the empty state` |
| BUG-757 | reordered register columns | rejected judgment closes | pending fixture |
| BUG-758 | fenced decoy in `CURRENT.md` | forged compass passes | `tests/lib/gates/gate-strength.spec.ts :: a fenced CURRENT.md phase decoy cannot hide a forged visible compass` |
| BUG-766 | 400-char unbroken token | grid overflows | pending |
| BUG-777 | any projection failure | one generic sentence | pending |

## Goals / Non-Goals

- Goal: one owner per fact (column, grammar, availability, failure identity).
- Non-goal: new gates or spec deltas.

## Decisions

- **`registerTable`/`registerColumn` move to `document.ts**`: the register's column contract belongs to the document layer, and assessment + final + the rewriter must agree.
- **A failure names its artifact once and its rule once**: `GrammarError.message` already carries the rule, so a consumer must not prepend it; `readState` names `state.json` and drops the parser text.
- **A non-regular deliverable is "present but degraded"**: `exists: true` plus a named read error, so no consumer can call it pending.
- 明确不做：no signature scheme for receipts, no new gate.

## Alternatives

- Keep `cells[6]` and require canonical column order: rejects a legal reorder the spec allows.
- Promote to openspec/rejected/: no (local; the rejected ledger owns the durable prohibitions)

## Risks / Trade-offs

- Diagnostics wording changes; every consumer that matched on the old text could drift — the gates' own suites are the guard.
- A degraded FINAL now reports `exists: true`, so a view that used `exists` to mean "deliverable is fine" must read `readErrors` too.

## Migration Plan

none: no artifact format or spec identity moves.

## Open Questions

none
