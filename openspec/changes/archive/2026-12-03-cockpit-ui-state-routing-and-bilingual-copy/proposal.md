# Proposal: cockpit-ui-state-routing-and-bilingual-copy

## Why

Five client UI state-routing, bilingual dictionary completeness, and error-copy defects (`BUG-352`, `BUG-372`, `BUG-411`, `BUG-413`, `BUG-414`, Family F9b) violate `cockpit/ui` bilingual and read-only projection presentation guarantees: missing `hitl.*` keys leak raw protocol IDs (`candidate_selection`, `block_disposition`), Decision Studio / `BasisRefChip` / Process PEV render untranslated English tokens and raw materiality enums, `ProcessTab`/`SettingsTab`/`Cases` print raw `HTTP 500` diagnostic strings to users, and `CaseDetailPane` bypasses `projectionState(view)` and `p.legacy`.

## 可观察断言

- 入口: `dictionaries-{zh,en}.mjs`, `decisionDocument`, `BasisRefChip`, `processDocument`, `ProcessTab`, `SettingsTab`, `Cases`, `CaseDetailPane`
- 看到:
  - Every `DECISION_TYPES` and `DECISION_OPTIONS` entry from `packages/bizsim-pack/src/lib/decisions.mjs` resolves to non-empty localized `zh` and `en` dictionary copy without raw underscore protocol IDs.
  - Decision Studio critical gaps, `BasisRefChip` materiality (`decision_critical`, `scenario_material`, `supporting`), and Process PEV severities (`minor`, `major`, `critical`) render localized dictionary copy in `zh` and `en`.
  - Under HTTP 500 responses, `ProcessTab`, `SettingsTab`, and `Cases` render localized dictionary error copy (`process.error`, `settings.error`, `cases.error`) and never print raw `HTTP 500` status strings.
  - `CaseDetailPane` routes through `projectionState(view)` and `p.legacy`, rendering `brief.legacy` + `FinalLink` on legacy runs, `brief.error` on HTTP 500 / corrupt JSON, `RunSetState` on `run-set-as-workspace`, and `brief.noCase` on `200 { code: 'no-run' }`.
- 反例: Internal hook diagnostic `error` fields (`useProcess`, `useCases`, `useSettings`) remain intact for diagnostics/tests, and non-legacy ready/not-ready `CaseDetailPane` previews remain unchanged.

## What Changes

- `packages/bizsim-pack/src/client/dictionaries-zh.mjs` & `dictionaries-en.mjs`: add missing `hitl.*` type/option keys (`BUG-352`), `process.minor`/`process.major` & `studio.materiality.*` keys (`BUG-411`), and `settings.error` (`BUG-413`) while staying within the 400-line per-module budget.
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `charts.mjs`, `process.mjs`: localize `(critical)`, `item.materiality`, PEV summary severities, and `item.severity` (`BUG-411`), and remove raw `detail.error` concatenation in `ProcessTab` (`BUG-413`).
- `packages/bizsim-pack/src/client/surfaces/settings.mjs`: render `tr(t, 'settings.error')` instead of raw `view.error` (`BUG-413`).
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`: route `CaseDetailPane` through `projectionState(view)` and `p.legacy` (`BUG-372`, `BUG-414`), and stop concatenating raw `view.error`/`workspaceError` to `cases.error` (`BUG-413`).
- `packages/bizsim-pack/client/client.js`: rebuilt via `pnpm build:client`.
- 明确不做：No spec delta, no edits to `vendor/dsh/`, and no C8 upgrade/migration changes (`BUG-361..367`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`
- Tests: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Preserves 400-line module budget (`dictionaries-zh.mjs` / `dictionaries-en.mjs` = 399 lines, `surfaces/cases.mjs` = 380 lines), `{ apply, inject }` exports, and hook-level diagnostic `error` fields.
- Acceptance: 5/5 new regressions RED before fix and GREEN after; 170/170 client contract tests + 126/126 bilingual tests PASS; 5/5 `pnpm backlog:prove-red` PASS; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-352-hitl-dictionary-missing-decision-types`
- change_count: 1
- this_change: none
- carried_issues: `BUG-372-cases-detail-pane-ignores-legacy-brief`, `BUG-411-studio-and-process-untranslated-critical-severity-and-materiality`, `BUG-413-cockpit-panels-leak-raw-http-status-on-500`, `BUG-414-case-detail-pane-misclassifies-http-errors-and-no-run`
- why_this_many: All 5 cards belong to Family F9b (UI projection-state routing, bilingual enum completeness, and localized error copy) sharing `dictionaries-{zh,en}.mjs` and compiled `client.js`.
- not_split_because: Bundling the 5 F9b UI copy and state-routing fixes avoids 5 separate `client.js` rebuilds and review cycles while keeping every defect covered by its own single-owner regression test and reverse patch.
- landing_order: 2/2

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`
- seam: ui
- bounded question: Ensure every cockpit enum, error banner, and preview pane routes through the single bilingual dictionary and `projectionState(view)` classifier without leaking raw protocol IDs, English literals, or HTTP statuses.
- adjacent contracts: `cockpit/ui::Cases hub lists, groups, previews, and opens cases read-only`, `cockpit/ui::Decision Studio renders evidence visuals, provenance hover, and read-only What-If`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`
- not in scope: Cluster C8 upgrade/migration/smoke defects (`BUG-361..367`) and `BUG-345`.
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/helpers.mjs`
- discovery entry: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/client-modules.spec.mjs`
