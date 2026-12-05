# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-576` | Direct PEV-A pass with skipped candidate route | `validated` rendered `未走验证流程` (`skipped`) alongside `验证 通过` | `tests/contracts/cockpit-documents.spec.mjs` :: `direct-lane PEV pass never renders validated-skipped without a candidate-lane qualifier` |
| `BUG-581` | Non-empty `process.conditions` on projection | Major open conditions never rendered in Brief or Process | `tests/contracts/cockpit-documents.spec.mjs` :: `a major open PEV condition renders in Brief and Process` |
| `BUG-582` | Unreadable/symlinked artifact in `detail=process` `errors[]` | Process tab omitted error banner despite `d.errors` | `tests/contracts/cockpit-documents.spec.mjs` :: `process detail errors render a degraded banner naming the artifact` |
| `BUG-585` | `status: human_review_needed` without pending protocol HITL | Case sorted into Active (`进行中`) instead of Needs you | `tests/contracts/cockpit-documents.spec.mjs` :: `human_review_needed without a protocol HITL is grouped as needing the human` |

## Context

- Deterministic server projection plane (`cockpit/process.mjs`, `cockpit/cases.mjs`) and React client UI plane (`client/{cases,primitives,surfaces/{brief,process,cases},dictionaries-{zh,en}}.mjs`).
- Checked rejected: none (`cockpit` rejected routes checked; no rejected seam touched)

## Goals / Non-Goals

- Goals: Eliminate contradictory validation wording on direct-lane PEV passes; render `conditions` once via a shared primitive across Brief and Process; expose `d.errors` as a degraded banner in Process; map `human_review_needed` into `needsYou` without breaking existing `readCase` row keys.
- Non-Goals: Changing `pev` gate thresholds, adding extra JSON fields to `readCases` output (enforced by `cockpit-cases.e2e.mjs`), or altering `vendor/dsh/`.

## Decisions

1. Pass `pev` into `stageOf` and `summaryOf` in `packages/bizsim-pack/src/cockpit/process.mjs`: when `phase.id === 'validated' && phase.state === 'skipped' && pev?.iteration`, emit `stage: 'na'` and `summary: { key: 'validatedDirectOnly' }`.
2. Extract shared `ValidationConditions` component in `packages/bizsim-pack/src/client/primitives.mjs` and mount it under `bsim-reliability` in `packages/bizsim-pack/src/client/surfaces/brief.mjs` and in the PEV section (or standalone `Section` when `pev.iteration` is absent) in `packages/bizsim-pack/src/client/surfaces/process.mjs`.
3. Render `d.errors` at the top of `processDocument` using a `.bsim-state.bsim-state--error` banner (`process.degraded` + joined error lines).
4. Fall back `pending` in `packages/bizsim-pack/src/cockpit/cases.mjs` to `'human_review'` when `!pending && state?.status === 'human_review_needed' && state?.phase !== 'closed' && state?.status !== 'superseded'`, and add shared `rowNeedsHuman(row)` helper in `packages/bizsim-pack/src/client/cases.mjs` reused by `groupCases`, `filterItems`, and `CaseCard`.

## Alternatives

- Wait to synthesize a fake HITL decision row in `projection.mjs` for `human_review_needed` — rejected because `DECISIONS.md` protocol rules forbid fabricating pending decision rows; exposing `'human_review'` in `cases.mjs` + `rowNeedsHuman` keeps protocol state pure while surfacing human attention accurately.
- Promote to openspec/rejected/: no (local bugfix within existing cockpit projection/UI contracts)

## Risks / Trade-offs

- Rendering `ValidationConditions` in both Brief and Process adds vertical height when conditions exist, mitigated by hiding completely when `conditions` is empty.

## Migration Plan

none

## Open Questions

none
