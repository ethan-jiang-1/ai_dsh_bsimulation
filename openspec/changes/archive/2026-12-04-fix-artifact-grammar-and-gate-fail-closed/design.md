# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-494 | `parseDocument('\`\`\`foo\`\`\`\nhello\n')` | Treats column-0 inline backtick code span as unclosed G4 fence | `tests/lib/method/document.spec.mjs :: parseDocument ignores single-line inline triple-backtick code span while still gating unclosed multiline fences` |
| BUG-495 | CRLF `CURRENT.md` with tampered or removed `## Question` | LF-only regex misses CRLF `CURRENT.md`, skipping Question parity check | `tests/lib/gates/artifact-gates.spec.mjs :: checkStructure detects Question mismatch and scalar tampering in CRLF CURRENT.md` |
| BUG-500 | Malformed `decisions/DECISIONS.md` table + `checkPlan(runDir)` | Swallows `GrammarError` and reports `'needs an active candidate'` | `tests/lib/gates/candidate-plan.e2e.mjs :: checkPlan surfaces DECISIONS.md grammar corruption instead of asking for an active candidate` |
| BUG-505 | `scenarios/model.json` `{ derived: [null, 42] }` + `checkScenario(runDir)` | Uncaught `TypeError: Cannot read properties of null (reading 'metric_id')` | `tests/lib/gates/scenario.spec.mjs :: checkScenario returns structured error on null or primitive model.derived entries` |

## Context

`lib/document.mjs` and `lib/gates/*.mjs` implement deterministic offline validation across all run artifacts.

## Goals / Non-Goals

- **Goals**: Align backtick fence opening with CommonMark info-string rules; reuse `normalizeLines` in `structure.mjs`; propagate `comparisonSet` errors in `plan.mjs`; guard `model.derived` entries via `isRecord` in `scenario.mjs`.
- **Non-Goals**: Do not alter tilde fence (`~~~`) rules.

## Decisions

1. **CommonMark backtick info-string restriction (`[^\u0060]*`)**: Backtick fences cannot contain `` ` `` in the info string while tilde fences keep arbitrary trailing text.
2. **Reuse `normalizeLines` + `isRecord`**: Eliminates raw `\n`-only regexes in `structure.mjs` and prevents `entry.metric_id` TypeErrors in `scenario.mjs`.

## Alternatives

- Try/catch around `entries` Map in `scenario.mjs`: rejected in favor of explicit per-item `isRecord` check so exact `derived[i]` error coordinates are surfaced.

## Risks / Trade-offs

- None; valid cases remain green across all 134 tests.

## Migration Plan

none
