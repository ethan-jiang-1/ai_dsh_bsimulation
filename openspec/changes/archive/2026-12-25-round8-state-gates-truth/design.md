# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1177` | ledger has no trailing `\n` / is 0-byte | appended row merges; G12 | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `append writes a new line when the ledger lacks a trailing newline and seeds an empty ledger header` |
| `BUG-1178` | delete `state.run_schema_version` (RUN_RECORD says 12) | assessment/PEV use legacy branch and pass | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `checkAssessment and checkPev use the RUN_RECORD schema fallback after state.run_schema_version is deleted` |
| `BUG-1179` | reorder assessment/DECISIONS.md columns | checkFinal rejects a settled D-ID | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `checkFinal resolves D-IDs by the header column after a register reorder` |
| `BUG-1180` | change every `confirmed` cell to `draft` | frame/authorize/review/final still pass | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `draft decision rows no longer satisfy frame, authorize, review or final gates` |
| `BUG-1181` | swap DECISIONS.md `type`↔`node` columns | rows misread; checkFrame fails | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `parseDecisionRows resolves the decision ledger columns from its header after a reorder` |
| `BUG-1182` | verdict uses spec name `must_answer_questions` | checkPanel rejects it | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `the panel gate accepts the spec must_answer_questions field name` |
| `BUG-1183` | `bsim brief <run> --write --json` failure | empty stdout, exit 2 | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `bsim brief --write --json emits structured JSON and exits 2 on failure` |
| `BUG-1184` | `comparison_round: "3"` | readState accepts; `+1` writes "31" | `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `validateState rejects a string comparison_round` |

## Context

- State owner: `lib/state.ts`, `lib/write.ts`; decision reader/writers: `lib/decisions.ts`, `lib/ledger.ts`; gates `lib/gates/*`; CLI `scripts/bsim/commands/brief.ts`.
- Checked rejected: none: no active route for these gate/ledger fixes.

## Goals / Non-Goals

- Make append line-safe; read the effective schema everywhere; resolve header columns; enforce confirmed status; accept spec panel field; JSON failure output; validate optional comparison_round.
- Non-goal: renaming the spec field or changing `vendor/dsh`.

## Decisions

- Append prefix: use header when the existing text is absent OR empty; add `\n` when the non-empty prefix lacks one.
- Replace `stateSchemaVersion(state)` with `effectiveStateSchemaVersion(runDir, state)` in assessment.ts, pev.ts, final.ts.
- didStatuses/duplicate loop in final.ts resolve `d-id` and `status` indexes from header (fallback 0 and 6).
- latestDecision/comparisonSet/hasDecisionTypeAt filter `row.status === 'confirmed'`.
- parseDecisionRows finds the table whose header has `decision_id`, resolves its columns by header (aliases node/phase, candidate_id/candidate), falls back to positional rows when no such header.
- checkVerdict normalizes `must_answer_questions` into `must_answer` when the latter is absent.
- brief --write --json failure prints `{readiness,digest,errors}` JSON and returns 2.
- validateState rejects non-positive-integer `comparison_round` when present.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| checkVerdict | legacy must_answer → accepted | missing lens → error | writer name accepted | spec name accepted | same | pure |
| parseDecisionRows | no decision table → [] | <7 cells → skip | canonical positional fallback | header reordered → resolved | same | pure |
| gate schema | state version → use | deleted → RUN_RECORD fallback | legacy branch only when both absent | v12 effective | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| writeTransaction append | contained path check unchanged | read error throws unchanged |
| validateState | n/a | malformed JSON throws |

## Alternatives

- Promote to openspec/rejected/: no (local gate truth fixes)

## Risks / Trade-offs

- Filtering to `confirmed` could hide non-gate consumers of draft rows; the surviving consumers (projection readiness) also treat draft as not recorded, and all existing tests pass.
- Header fallback to positional preserves legacy documents without a decision_id header.

## Migration Plan

none
