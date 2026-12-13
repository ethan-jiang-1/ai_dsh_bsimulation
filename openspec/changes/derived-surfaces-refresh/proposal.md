# Proposal: derived-surfaces-refresh

## Why

Three derived surfaces keep a stale copy of the fact they render:

1. **BUG-747**: the process rail asks whether *any* recorded `review_route` was `finalize`, so a human who records `finalize` and then switches to `candidates` still sees the candidate lanes as skipped.
2. **BUG-746**: `bsim migrate-case` rebuilds `state.json`, `RUN.md`, `RUN_RECORD.md`, and `CURRENT.md` under the new identity but copies `panel/brief.md` verbatim, so the migrated case's panel brief still names the source `run_id` and fails `--gate panel`.
3. **BUG-743**: `useStudio` and `useProcess` ignore the first projection fingerprint change after mount when the initial fingerprint was empty (`no-run`), so a session that binds to a case shows the mount-time `no-run` detail until an unrelated phase change.

The shared rule: a derived surface is re-derived from its authoritative source at the point that source changes — it never keeps a cached or historical copy.

## 可观察断言

- 入口: `GET /bizsim/process` for a run whose ledger records `finalize` then `candidates`; `bsim migrate-case` on a reviewed case with a filled panel; the cockpit's Decision Studio / Process detail after a session binds a case.
- 看到: the process rail shows the phase the run is in (candidates current, validated pending) and only a latest `finalize` route skips the lanes; the migrated copy's `panel/brief.md` names its own run id and passes `--gate panel`; both detail hooks fetch the first active case.
- 反例: reverting any of the three makes its named regression red (historical finalize row, stale `- Run:` line, swallowed no-run transition).

## What Changes

- `buildProcessDetail` derives the route from the latest `review_route` row.
- `bsim migrate-case` rewrites the `- Run:` line of `panel/brief.md` in the staged copy (the source stays byte-identical).
- `useStudio`/`useProcess` fetch whenever the fingerprint differs, including from an empty `no-run` fingerprint.
- 明确不做: no change to the phase vocabulary, the panel's grading, or the projection protocol; no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/studio-store.ts`
- Compatibility: a run whose latest route is `finalize` still skips the candidate lanes; a legacy case without `panel/brief.md` migrates as before; the hooks still ignore unchanged fingerprints (no polling storm).
- Acceptance: `tests/contracts/cockpit-documents.spec.ts` (747), `tests/cli/commands.spec.ts` (746), `tests/contracts/cockpit-studio.spec.ts` (743), the cockpit/client/CLI suites, `pnpm backlog:prove-red` on all three cards.

## Decomposition

- source_issue: `BUG-747-process-detail-marks-validated-skipped-on-superseded-finalize-route`
- change_count: 1
- this_change: `derived-surfaces-refresh`
- carried_issues: `BUG-746-migrate-case-leaves-stale-panel-brief-run-id`, `BUG-743-use-studio-and-use-process-stuck-on-no-run-after-case-bind`
- why_this_many: one contract — a derived surface re-derives from its source when the source changes — with three small owners; landing them together keeps one review and one archive instead of three.
- not_split_because: the three defects are the same rule (a cached or historical copy outliving its source) at three surfaces; splitting would repeat the same review three times.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/process.ts`
- seam: ui
- bounded question: does each derived surface read its source at the moment the source changes, or a cached/historical copy?
- adjacent contracts: `run/protocol` review route, `run/lifecycle` migrate identity, `cockpit/ui` detail freshness
- evidence seam: the real process builder, the real migrate handler, and the real client hooks over fixtures
- not in scope: the five-stage vocabulary, panel grading, the projection protocol
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/process.ts`
- discovery entry: `GET /bizsim/process`, `bsim migrate-case`, the Decision Studio / Process tabs
- earliest capture layer: builder + handler + hook fixtures
