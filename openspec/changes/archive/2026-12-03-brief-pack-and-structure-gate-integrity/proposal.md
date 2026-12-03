# Proposal: brief-pack-and-structure-gate-integrity

## Why

Three decision-brief, decision-pack, and structure-gate defects (`BUG-415`, `BUG-416`, `BUG-423`, Family F4) caused silent data loss or dropped validation checks on valid authored briefs and multi-candidate comparison sets:

- `BUG-415`: `pack.mjs::panelAppendix` declares `const text = caseText(...)` shadowing the module-level `text(value, fallback)` helper, causing every valid panel verdict to throw `TypeError` and degrade to `<file>：未提供`; `pack.mjs::footer` reads `brief?.brief_digest` instead of `brief?.provenance?.brief_digest`; and `renderDecisionPack` passes integer `ask.recommended` (e.g. `0`) to string-only `text(...)`, dropping it to `未提供`/`Not provided`.
- `BUG-416`: `brief-render.mjs::renderChange` uses `item.threshold || 'not computed'`, silently overwriting numeric `0` with `not computed`; `brief-core.mjs::validateChange` rejects numeric `threshold` (`0`, `850`) on `stress_test`/`decision_review`; and `brief-core.mjs::validateAsk` accepts out-of-bounds integer `ask.recommended` (`-1`, `99`).
- `BUG-423`: `gates/structure.mjs::v8Required` only checks `state.active_candidate`, skipping all `candidates/<id>/PLAN.md` and `candidates/<id>/pev/c` checks on 2–3 candidate comparison sets (`active_candidate = null`); and `pack.mjs::validationAppendix` only checks `pev/a` and legacy `pev/c`, never rendering any candidate's `candidates/<id>/pev/c` validation result.

## 可观察断言

- 入口: `bsim pack <runDir>`, `bsim brief <runDir> --write`, `bsim check <runDir> --gate brief`, `bsim check <runDir> --gate structure`
- 看到:
  - `renderDecisionPack` renders valid panel verdicts (`- <lens>：<verdict>（<conf>/5） — <dissent_note>`), prints `provenance.brief_digest` in the footer, resolves valid integer `ask.recommended` (including `0`) to its option label, and includes every `candidates/<id>/pev/c` lane verdict alongside `pev/a`.
  - `validateBrief` accepts finite numeric `change[].threshold` (including `0` and `850`) across all run types, rejects out-of-bounds integer `ask.recommended` (`< 0` or `>= options.length`), and `renderBriefText` renders `threshold = 0` as `0` (never `not computed`).
  - `checkStructure` enforces `candidates/<id>/PLAN.md` (at `candidates`+) and `candidates/<id>/pev/c` (at `validated`+) for every confirmed member of `comparisonSet(runDir)` when `comparison_round >= 1` even when `state.active_candidate === null`.
- 反例: Deleting a confirmed comparison-set member's `PLAN.md` or `pev/c` fails `structure`; passing out-of-bounds integer `ask.recommended` (`-1`, `99`) fails `brief`; invalid panel verdict JSON still degrades its row cleanly.

## What Changes

- `packages/bizsim-pack/src/lib/pack.mjs`: rename shadowed `text` locals to `raw` in `panelAppendix`/`scenarioAppendix` (and validate non-array verdict objects + fold `dissent_note` via `scalar`); read `brief?.provenance?.brief_digest` first in `footer`; resolve integer `ask.recommended` to `ask.options[rec].label` via `recommendedLabel`; scan `pev/a`, legacy `pev/c`, and every `candidates/<id>/pev/c` lane in `validationAppendix`.
- `packages/bizsim-pack/src/lib/brief-core.mjs`: accept finite numeric `change[].threshold` via `hasFiniteOrText` in `validateChange`; bound integer `ask.recommended` to `0 <= recommended < options.length` in `validateAsk`.
- `packages/bizsim-pack/src/lib/brief-render.mjs`: preserve finite numeric `item.threshold` (including `0`) in `renderChange` before falling back to `'not computed'`.
- `packages/bizsim-pack/src/lib/gates/structure.mjs`: resolve active comparison-set candidates via `comparisonSet(runDir)` (matching `gates/plan.mjs` and `gates/pev.mjs`) in `v8Required(state, runDir)`.
- `tests/lib/delivery/pack.e2e.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `checks/test/suite-census.json`: add 3 dedicated regressions covering `BUG-415`, `BUG-416`, and `BUG-423`.
- 明确不做：No edits to `vendor/dsh`, no changes to pinned module surfaces, and no changes to legacy pre-v11 compass rules (`BUG-364`, handled in Cluster C8).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`
- Tests: `tests/lib/delivery/pack.e2e.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Legacy `pev/c`, single-candidate `active_candidate`, string `ask.recommended`, empty `ask.recommended`, and corrupt panel verdict row degradation remain intact.
- Acceptance: 3/3 regressions RED before fix and GREEN after; 3/3 cards pass `pnpm backlog:prove-red`; 121/121 pack/brief/artifact/comparison tests GREEN; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-415-pack-panel-appendix-shadowed-text-and-digest-and-rec-index`
- change_count: 1
- this_change: none
- carried_issues: `BUG-416-brief-numeric-threshold-rejected-and-zero-silently-not-computed`, `BUG-423-structure-gate-skips-multi-candidate-plan-and-pev-and-pack-misses-pevc`
- why_this_many: All 3 cards close decision-brief / decision-pack / structure-gate data-fidelity and multi-candidate visibility defects in Cluster C5 (sharing `pack.mjs` and `brief-*`).
- not_split_because: `BUG-415` and `BUG-423` both fix `pack.mjs` appendix rendering while `BUG-415` and `BUG-416` share the `ask.recommended` integer index contract across `brief-core.mjs` and `pack.mjs`.
- landing_order: 3/3

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/pack.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`
- seam: gate
- bounded question: Preserve valid panel verdicts, `provenance.brief_digest`, numeric thresholds (including `0`), bounded integer `ask.recommended`, and multi-candidate `PLAN.md` / `candidates/<id>/pev/c` coverage across `brief`, `pack`, and `structure`.
- adjacent contracts: `artifacts/decision-brief::Brief rendering is deterministic, grammar-safe, and normalized`, `run/evidence::PEV follows the active confirmed candidate set`
- evidence seam: `tests/lib/delivery/pack.e2e.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
- not in scope: Pre-v11 schema-10 compass `language` compatibility (`BUG-364`, Cluster C8), undecided currency/sign policy (`2026-12-03-calc-unit-consistency-and-sign-domain-contract`).
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/pack.mjs`
- discovery entry: `bsim pack <runDir>`, `bsim brief <runDir> --write`, `bsim check <runDir> --gate brief|structure`
- earliest capture layer: `tests/lib/delivery/pack.e2e.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
