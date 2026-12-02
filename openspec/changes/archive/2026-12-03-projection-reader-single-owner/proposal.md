# Proposal: projection-reader-single-owner

## Why

Seven cockpit reader/projection defects (`BUG-369`, `BUG-370`, `BUG-371`, `BUG-373`, `BUG-374`, `BUG-375`, `BUG-377`) share one structural root cause (Family F1): cockpit readers and the consistency probe diverged from single-owner writer/gate truth:
- `BUG-369`: `dispositionPhaseRejection` omits `review_route=stop`, so both writer (`quick_review`) and `projection.mjs` offer H2 `candidate_disposition` alongside `process.refusals = ['review_route: stop']`.
- `BUG-370`: `projection.mjs::pendingHitl` misses `phase === 'candidates'` for `retryExhausted`, returning `ask.hitl = null`, while `process.mjs` reports `summary: candidatesDone` and `exception: gate`.
- `BUG-371`: `projection.mjs::latestValidation` and `process.mjs::pevIterations` compare `iter-N` across lanes and let later set members overwrite earlier failures, reporting PEV `pass` while `checkPev` fails.
- `BUG-373`: `process.mjs::phaseStates` leaves `status=superseded` as `current/active`; `cockpit/cases.mjs` omits `status` and `packages/bizsim-pack/src/client/cases.mjs::groupCases` groups `superseded` under `active`.
- `BUG-374`: `projection.mjs::pendingHitl::due` treats `frame_run=revise`, `basis_authorize=revise`, or a stale `basis_digest` as already satisfied (`ask.hitl = null`).
- `BUG-377`: `projection.mjs::panelStats` counts raw `.json` filenames (`names.length`) and `processEvidence` checks filename suffixes, reporting `reliability.panel.state = 'ok'` and `panel: 'ran'` on truncated/corrupt verdict JSON.
- `BUG-375`: `probes/e2e/consistency.mjs` misses all of the above inconsistencies (`stop`, `exhausted-at-candidates`, PEV/panel false ok, `superseded` active process, hidden `revise`/stale-digest HITL).

## 可观察断言

- 入口: `/bizsim/projection`, `/bizsim/projection?detail=process`, `/bizsim/cases`, `packages/bizsim-pack/src/client/cases.mjs::groupCases`, `bsim decide`, `probes/e2e/consistency.mjs`
- 看到: `review_route=stop` rejects and hides H2; `retryExhausted` at `candidates` projects `blocked` HITL + blocked summary/exception; PEV projection & process report `fail` when any active lane's latest iteration fails; `superseded` renders `superseded` stage and groups under `closed`; `revise`/stale `basis_digest` keeps HITL visible; corrupt panel JSON degrades to `unreadable`; `consistency.mjs` catches every one of these mismatches.
- 反例: Reverting any of the 7 fixes breaks its dedicated regression test (`cockpit-blocked.spec.mjs`, `cockpit-process.spec.mjs`, `consistency-oracle.spec.mjs`).

## What Changes

- Reject `candidate_disposition` on `review_route === 'stop'` in `packages/bizsim-pack/src/lib/decisions.mjs::dispositionPhaseRejection` (`BUG-369`).
- Extend `pendingHitl` in `packages/bizsim-pack/src/cockpit/projection.mjs` for `exhausted` at `phase === 'candidates'` (`BUG-370`) and non-advancing/stale `due(type)` (`frame_run=revise`, `basis_authorize=revise`, stale `basis_digest`, `candidate_selection=revise`) (`BUG-374`).
- Extract single-owner `selectLatestPevLane` in `projection.mjs` (fail-first, candidate `c` lane priority over `a`, deterministic set order) and reuse it in `process.mjs::readPev` (`BUG-371`).
- Fix `projection.mjs::panelStats`/`processEvidence`/`reliability` to count only validly parsed verdicts and degrade corrupt-only panels to `'unreadable'` (`BUG-377`).
- Handle `status=superseded` and `candidates` `blocked` summary/exception in `process.mjs`, expose `status` in `cockpit/cases.mjs`, group `superseded` under `closed` in `packages/bizsim-pack/src/client/cases.mjs`, add bilingual keys in `dictionaries-{zh,en}.mjs`, and rebuild `packages/bizsim-pack/client/client.js` (`BUG-370`, `BUG-373`).
- Strengthen `probes/e2e/consistency.mjs` (`oracleProblems` + `judge`) to check all 6 inconsistency classes and add F1 known-bad fixtures in `tests/lib/cockpit/consistency-oracle.spec.mjs` (`BUG-375`).
- Refresh `checks/test/suite-census.json`.
- 明确不做：No changes to `vendor/dsh`, route containment (`Cluster C3`), or client cache/lifecycle (`Cluster C7`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `probes/e2e/consistency.mjs`
- Tests: `tests/lib/cockpit/cockpit-blocked.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Existing valid/legacy projection, process, cases, and client tests remain unchanged.
- Acceptance: All 7 regressions RED before fix and GREEN after; all 7 cards pass `pnpm backlog:prove-red`; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-369-review-route-stop-offers-unacceptable-h2`
- change_count: 1
- this_change: none
- carried_issues: `BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl`, `BUG-371-pev-projection-reports-pass-while-pev-gate-fails`, `BUG-373-process-projection-marks-superseded-as-active`, `BUG-374-non-advancing-or-stale-decision-hides-pending-hitl`, `BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev`, `BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json`
- why_this_many: All 7 bugs belong to Family F1 (cockpit reader & projection single-owner alignment with writer and gate truth) and share `projection.mjs`, `process.mjs`, and `consistency.mjs`.
- not_split_because: Landing them together eliminates cross-reader drift and embeds the F1 consistency oracle over all 6 failure classes at once.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` (`projection.mjs`, `process.mjs`, `cases.mjs`), `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `probes/e2e/consistency.mjs`
- seam: protocol
- bounded question: Align cockpit summary/process/cases readers and the consistency probe with single-owner writer and gate semantics across stop/exhausted/PEV/superseded/revise/corrupt-panel states.
- adjacent contracts: `cockpit/projection::Process projection narrates phases, gate state, and child subagents read-only`, `run/protocol::The review route is a human decision`
- evidence seam: `tests/lib/cockpit/cockpit-blocked.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`
- not in scope: Cockpit HTTP route containment (`Cluster C3`), client cache/polling lifecycle (`Cluster C7`)
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/projection.mjs`
- discovery entry: `/bizsim/projection`, `/bizsim/cases`, `probes/e2e/consistency.mjs`
- earliest capture layer: `tests/lib/cockpit/`
