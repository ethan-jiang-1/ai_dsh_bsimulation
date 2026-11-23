# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-227` | Valid `decision-brief/1` with `call.recommendation === 'conditional_go'` and unsatisfied critical condition | `bsim decide --type candidate_disposition --option adopt` exits 0 and writes `DEC-002` | `tests/lib/run/adoption-guard.e2e.mjs :: an unsatisfied critical guard in brief.call.recommendation blocks adoption` |
| `BUG-228` | `assessment/DECISION.json` contains `{bad json`, `null`, or `[]` | `bsim decide --type candidate_disposition --option adopt` swallows parse error / null and exits 0 | `tests/lib/run/adoption-guard.e2e.mjs :: corrupt or null DECISION.json fails closed on adoption` |

## Context

`decision-brief/1` stores the recommendation under `brief.call.recommendation`, enforced by `validateCall` and rendered by `brief-render.mjs`, `pack.mjs`, and `client/surfaces/brief.mjs`. `adoptionGuardsOpen(brief)` read top-level `brief.recommendation`, which was only populated in an artificial test fixture (`adoption-guard.e2e.mjs`). Meanwhile `ledger.mjs` wrapped `JSON.parse(files.read(briefFile))` in `try/catch { brief = null; }`, collapsing corrupt JSON and `null` JSON into `[]` open guards.

## Goals / Non-Goals

- Goals: read `brief?.call?.recommendation` in `adoptionGuardsOpen`, add JSDoc `DecisionBrief` shape in `brief-core.mjs`, and read `assessment/DECISION.json` in `ledger.mjs` via `readJsonObject` failing closed on `corrupt`/`escaped`/`unreadable`.
- Non-Goals: do not alter `absent` (`ENOENT`) legacy behavior or non-`adopt` disposition paths; do not expand `document-only.mjs` in this bug-fix change.

## Decisions

- Use `readJsonObject(runDir, 'assessment/DECISION.json')` in `ledger.mjs` and throw with `describeReadFailure(briefRes)` whenever `!briefRes.ok && briefRes.status !== 'absent'`.
- Keep `adoptionGuardsOpen(brief)` checking `brief?.call?.recommendation !== 'conditional_go'` with JSDoc `@typedef` so `strictNullChecks` checks the nested property path.

## Alternatives

- Require `assessment/DECISION.json` to always exist on `adopt`: rejected because legacy/pre-brief runs in existing specs/tests adopt without `DECISION.json`, and changing `absent` semantics would alter the contract.

## Risks / Trade-offs

- Low risk: any existing test relying on synthetic top-level `brief.recommendation` must use `brief.call.recommendation`. Verified via `rg` that only `tests/lib/run/adoption-guard.e2e.mjs` had that synthetic shape.

## Migration Plan

- None required; strictly restores the documented `decision-brief/1` and `ReadResult` contracts.
