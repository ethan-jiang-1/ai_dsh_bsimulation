# Proposal: cockpit-projection-symlink-degradation

## Why

Two cockpit containment bugs (`BUG-351`, `BUG-382`, Family F5) share one structural defect: the three read-only cockpit projection modules (`projection.mjs`, `process.mjs`, `studio.mjs`) and their readiness helper (`brief-readiness.mjs`) call `caseFiles(runDir).exists()` / `.kind()` / `.list()` outside `try/catch` blocks. Because `caseFiles` enforces path containment via `assertContainedPath` before touching the filesystem, any escaping symlink on an optional artifact (`decisions/DECISIONS.md`, `frame/GOAL.md`, `basis/BASIS.md`, `scenarios/SCENARIOS.md`, `assessment/ASSESSMENT.md`, `panel/verdicts`, `pev/a`, `assessment/DECISIONS.md`, `human/FEEDBACK.md`) throws `GrammarError (G18)` up to `/bizsim/projection`, turning the entire projection route into HTTP 400 instead of degrading that segment into `errors[]` while leaking zero bytes of the outside target.

## 可观察断言

- 入口: `/bizsim/projection`, `/bizsim/projection?detail=process`, `/bizsim/projection?detail=studio` (`buildProjection`, `buildProcessDetail`, `buildStudioDetail`)
- 看到: Escaping symlinks on `decisions/DECISIONS.md` (with or without `assessment/DECISION.json`) and on non-ledger artifacts (`frame/GOAL.md`, `basis/BASIS.md`, `scenarios/SCENARIOS.md`, `assessment/ASSESSMENT.md`, `panel/verdicts`, `pev/a`, `assessment/DECISIONS.md`, `human/FEEDBACK.md`) degrade their own segment with deduplicated `G18` entries in `errors[]`, keep HTTP 200 / unaffected segments intact, and leak zero bytes of outside target content.
- 反例: Reverting `countTableRows` (`BUG-351`) or `phaseArtifacts` (`BUG-382`) causes the projection calls to throw `GrammarError (G18)` instead of degrading.

## What Changes

- Guard `judgmentState`, `processState`, and `briefDigest` in `packages/bizsim-pack/src/lib/brief-readiness.mjs` against `isArtifactReadError`.
- Move `files.exists` inside `try/catch` in `countTableRows` and `panelStats`, guard `hasIteration`, `evidenceState`, `retryExhausted` (`safeRetryExhausted`), and `pendingBlockRequest` in `packages/bizsim-pack/src/cockpit/projection.mjs`.
- Guard `files.exists` in `readVerdicts` and `phaseArtifacts` (`artifactPresent`) and `retryExhausted` in `packages/bizsim-pack/src/cockpit/process.mjs`.
- Move `files.exists` inside `try/catch` in `readSectionTableSafe` and `readVerdicts` in `packages/bizsim-pack/src/cockpit/studio.mjs`.
- Add dedicated escaping-symlink degradation regressions for `BUG-351` and the 8-artifact F5 matrix for `BUG-382` in `tests/lib/cockpit/cockpit-process.spec.mjs` and refresh `checks/test/suite-census.json`.
- 明确不做：No weakening of `caseFiles`/`assertContainedPath` for gates or writers, no edits to `vendor/dsh`, and no HTTP route changes (`BUG-379..381/383`, handled in C3b).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`
- Tests: `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Existing valid/legacy projection, process, studio, and brief tests remain unchanged; non-artifact programming errors still rethrow.
- Acceptance: Both regressions RED before fix and GREEN after; both cards pass `pnpm backlog:prove-red`; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-351-projection-400-on-escaped-ledger-symlink`
- change_count: 1
- this_change: none
- carried_issues: `BUG-382-process-and-studio-projections-400-on-escaped-artifact-symlinks`
- why_this_many: Both cards violate the same F5 cockpit partial-degradation contract when `caseFiles` raises `GrammarError (G18)` on an escaping artifact symlink.
- not_split_because: `projection.mjs`, `process.mjs`, `studio.mjs`, and `brief-readiness.mjs` are all invoked by `/bizsim/projection`; fixing them together closes the entire escaping-symlink crash surface in one verified matrix.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` (`projection.mjs`, `process.mjs`, `studio.mjs`) + `packages/bizsim-pack/src/lib/brief-readiness.mjs`
- seam: protocol
- bounded question: Ensure every optional artifact probe in the cockpit projection stack degrades `isArtifactReadError` (including G18 escaping symlinks) into `errors[]` without crashing or leaking target content.
- adjacent contracts: `cockpit/projection::Single host projection store stays read-only and race-safe`, `cockpit/projection::Studio projection serves bounded read-only visuals with readable labels`
- evidence seam: `tests/lib/cockpit/cockpit-process.spec.mjs`
- not in scope: HTTP route error classification (`BUG-379`, `BUG-380`, `BUG-381`, `BUG-383`, handled in C3b)
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/projection.mjs`
- discovery entry: `/bizsim/projection` (`default`, `detail=process`, `detail=studio`)
- earliest capture layer: `tests/lib/cockpit/cockpit-process.spec.mjs`
