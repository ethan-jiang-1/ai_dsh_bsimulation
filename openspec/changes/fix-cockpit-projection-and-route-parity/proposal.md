# Proposal: fix-cockpit-projection-and-route-parity

## Why

Five cockpit projection, route, and process-detail bugs (`BUG-533`..`BUG-537`) broke parity between actual run state / decision-writer eligibility and what cockpit endpoints and diagnostics surface:
- `BUG-533`: `pendingHitl` omitted `build_alternatives` from active `candidate_selection` checkpoints even though `decisionRejection` still accepts `select`.
- `BUG-534`: `POST /bizsim/cases` dropped `currentRun` for live sessions owning a case (`source === 'owner'`) when no explicit `workingDirectory` binding existed.
- `BUG-535`: `buildProcessDetail` kept `closed` at `stage: 'blocked'` with `gate` exception when an earlier `publish | FAIL` preceded legal `advance:closed PASS` into `closed_unpublished`.
- `BUG-536`: `buildProcessDetail` attached `pev/c` failure exceptions to the already-completed `reviewed` phase instead of active `candidates`.
- `BUG-537`: `buildProcessDetail` (`readVerdicts`) used bare `JSON.parse` instead of `parseJsonObject`, counting arrays/scalars as valid panel seats unlike `buildProjection` and `studio.mjs`.

## 可观察断言

- 入口: Cockpit API (`/bizsim/projection`, `/bizsim/projection?detail=process`, `POST /bizsim/cases`) and `probes/e2e/consistency.mjs`
- 看到: Cockpit projections show `candidate_selection` HITL after `build_alternatives`, set `currentRun` for live owners, render legally closed `closed_unpublished` runs done without `publish` gate failure, bind `pev/c` fails to `candidates`, and reject non-object verdict JSON.
- 反例: Reverting any of the five cockpit parity fixes causes its corresponding permanent regression in `tests/lib/cockpit/` to fail RED.

## What Changes

- Align `pendingHitl` (`packages/bizsim-pack/src/cockpit/projection.mjs`) and consistency oracle (`probes/e2e/consistency.mjs`) on `candidate_selection` options `revise` and `build_alternatives`.
- Align live-session `currentRun` resolution (`packages/bizsim-pack/src/cockpit/routes.mjs`) with dormant-session `binding || owner` semantics while continuing to exclude `single`.
- Update `process.mjs` (`packages/bizsim-pack/src/cockpit/process.mjs`) to clear prior `publish` failure on `advance:closed PASS`, propagate `pev.lane` to attribute `pev/c` validation failures to `candidates` (never completed `reviewed`), and reject non-object verdict JSON via `parseJsonObject`.
- 明确不做：Does not alter state writer guards (`lib/decisions.mjs`), client UI dictionaries, or `single`-run exclusion in `POST /bizsim/cases`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files:
  - `packages/bizsim-pack/src/cockpit/projection.mjs`
  - `packages/bizsim-pack/src/cockpit/routes.mjs`
  - `packages/bizsim-pack/src/cockpit/process.mjs`
  - `probes/e2e/consistency.mjs`
  - `tests/lib/cockpit/consistency-oracle.spec.mjs`
  - `tests/lib/cockpit/cockpit-cases.e2e.mjs`
  - `tests/lib/cockpit/cockpit-process.spec.mjs`
  - `checks/test/suite-census.json`
- Compatibility: Read-only projection / route / consistency-probe parity fixes; additive `pev.lane` field inside `readPev` only affects internal exception attribution in `process.mjs`.
- Acceptance: `tests/lib/cockpit/*.spec.mjs`, `tests/lib/cockpit/*.e2e.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x5.

## Decomposition

- source_issue: `BUG-533-projection-hides-candidate-selection-after-build-alternatives`
- change_count: 1
- this_change: none
- carried_issues: `BUG-534-cases-route-drops-current-run-for-live-owner`, `BUG-535-process-marks-closed-unpublished-blocked-after-publish-fail`, `BUG-536-process-attaches-pevc-fail-to-completed-reviewed-phase`, `BUG-537-process-counts-non-object-verdict-json-as-seat`
- why_this_many: All five cards belong to the read-only cockpit projection and route parity cluster (`cockpit/projection`), where `projection.mjs`, `process.mjs`, `routes.mjs`, and `probes/e2e/consistency.mjs` drifted from runtime writer rules and cross-projection parity.
- not_split_because: The fixes share one bounded plane (host-side read-only cockpit projection/routing in `packages/bizsim-pack/src/cockpit/` + oracle) and have zero coupling to other clusters.
- landing_order: Single cluster landing (`BUG-533..537`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` (`projection.mjs`, `routes.mjs`, `process.mjs`) + `probes/e2e/consistency.mjs`
- seam: protocol
- bounded question: Does every cockpit read projection, route handler, and oracle agree with the actual run state, writer rules, and sibling projections?
- adjacent contracts: `openspec/specs/cockpit/projection/spec.md`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`
- evidence seam: `tests/lib/cockpit/{consistency-oracle.spec.mjs,cockpit-cases.e2e.mjs,cockpit-process.spec.mjs}` + `pnpm backlog:prove-red`
- not in scope: Modifying DSH host layout/session APIs or `lib/decisions.mjs`.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/`
- discovery entry: `_backlog/bugs/BUG-533..537`
- earliest capture layer: `tests/lib/cockpit/*.spec.mjs` and `tests/lib/cockpit/*.e2e.mjs`
