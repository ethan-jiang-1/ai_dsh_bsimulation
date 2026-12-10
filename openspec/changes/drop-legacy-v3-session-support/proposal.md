# Proposal: drop-legacy-v3-session-support

## Why

Pinned `vendor/dsh` is on session format `v4` (`SESSION_FORMAT_VERSION = 4`), where every local child subagent is written as a `subagent/catalog` event on the parent log and DSH itself migrates historical `v3` logs forward. Retaining legacy DSH `v3` session-log compatibility (`SUPPORTED_GENERATIONS = ['v4', 'v3']`) and the pre-catalog workspace-bucket scan fallback (`realChildDirs`, `sessionLogGeneration`, `authoritative` branching in `session-log.ts`, plus the duplicate fallback loop in `trajectory-diagnose.ts::loadBucketTree`) adds dead legacy code paths and splits the child-discovery contract.

Per explicit user instruction to drop obsolete v3 compatibility and keep rolling forward cleanly, this change moves session-log evidence to `v4`-only and unconditionally `subagent/catalog`-only child discovery.

## 可观察断言

- 入口: `packages/bizsim-pack/src/lib/session-log.ts::describeSessionLookup` / `childSessionCandidates` / `listChildSubagents`, `bsim check --gate trace`, `bsim publish`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts::diagnoseRun`
- 看到:
  - `SUPPORTED_GENERATIONS` is `['v4']`; a session directory containing only `session.v3.jsonl` (or `session.v5.jsonl`) is reported in `describeSessionLookup().unsupported` and fails closed in `bsim check --gate trace` and `bsim publish` naming `this pack supports v4`.
  - Child discovery across `childSessionCandidates`, `listChildSubagents`, `traceFacts`, and `diagnoseRun` reads strictly `subagent/catalog` from the parent v4 log with zero workspace-bucket directory scanning (`0` sibling log opens on childless, corrupt, or v3-only parents).
- 反例: Re-adding `'v3'` to `SUPPORTED_GENERATIONS` or restoring `realChildDirs` bucket fallback makes `tests/lib/evidence/session-adapter.e2e.ts` (`an unknown or retired generation is reported as unsupported`) and `tests/lib/evidence/session-log-cost.spec.ts` (`v4 parent with no subagent/catalog does not scan workspace bucket and legacy v3 is unsupported`) fail.

## What Changes

- `packages/bizsim-pack/src/lib/session-log.ts`: set `SUPPORTED_GENERATIONS = ['v4'] as const`, remove `realChildDirs` and `sessionLogGeneration`, and simplify `readParentCatalog` / `childSessionCandidates` to unconditional `subagent/catalog`-only discovery.
- `packages/bizsim-pack/src/lib/publish.ts`: import `SUPPORTED_GENERATIONS` from `./session-log.ts` instead of hardcoding `v4/v3` in the unsupported-generation error message.
- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`: remove `hasCatalog`, unused `childSessionCandidates` / `readSessionHeader` imports, and the legacy v3 fallback loop in `loadBucketTree`.
- `packages/bizsim-pack/src/lib/trace.ts`: update JSDoc comment on `childSessionsForRun` to match catalog-only discovery.
- `openspec/specs/run/evidence/spec.md` (via delta) & `openspec/rejected/run.md` (`R-022` `Instead` wording): document `v4`-only generation support and unconditional `subagent/catalog` child discovery.
- Evidence tests (`session-log-cost.spec.ts`, `session-log.spec.ts`, `trajectory-diagnose.spec.ts`, `session-adapter.e2e.ts`, `defensive-coverage.spec.ts`): drop legacy v3 fallback expectations and assert `v3` fails closed as unsupported with zero sibling opens.
- 明确不做：No edits to `vendor/dsh/`, no changes to `session-log.ts` public export names, and no changes to case run-schema compatibility (`stateSchemaVersion` v7..v11).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/evidence`: narrow declared DSH session-log generations to `v4` only and make child-session discovery unconditionally `subagent/catalog`-only with zero workspace-bucket fallback.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/lib/trace.ts`
- Compatibility: Intentional rolling-forward retirement of legacy DSH `v3` session logs (`session.v3.jsonl[.zstd]`); pinned `vendor/dsh` operates on `v4` and migrates older sessions itself.
- Acceptance: `pnpm verify:fast`, `pnpm typecheck`, `pnpm lint`, `pnpm test:spec`, evidence `.e2e.ts` suites, and independent read-only review all PASS.

## Decomposition

- source_issue: `2026-12-10-drop-legacy-v3-session-support`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single `run/evidence` contract refinement removing legacy DSH v3 session-log support and bucket-scan fallback across the session-log adapter and its callers.
- not_split_because: Generation declaration, catalog-only discovery, `publish.ts` message alignment, spec delta, and evidence tests form one atomic contract cutover.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`
- seam: protocol
- bounded question: Drop DSH `v3` session-log generation support and eliminate workspace-bucket scanning so all session-log child discovery is unconditionally `v4` `subagent/catalog`-only.
- adjacent contracts: `run/evidence::Closed runs publish only after present via log or portable receipt`, `run/evidence::Trajectory diagnosis analyzes a run's session tree read-only`
- evidence seam: `tests/lib/evidence/session-log-cost.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/evidence/session-adapter.e2e.ts`, `tests/contracts/defensive-coverage.spec.ts`
- not in scope: `vendor/dsh/`, `state.json` schema versions, or `findWorkspaceSessions` orphan lookup.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.ts`
- discovery entry: `tests/lib/evidence/session-log-cost.spec.ts`
- earliest capture layer: `tests/lib/evidence/session-log-cost.spec.ts`, `tests/lib/evidence/session-adapter.e2e.ts`
