# Proposal: v4-catalog-authoritative-child-discovery

## Why

`BUG-345`: On DSH session format v4 (`session.v4.jsonl` / `session.v4.jsonl.zstd`), `vendor/dsh` (`SubagentManager.startLocal::establishCatalogChild` and `session-format-v3-to-v4`) guarantees that every local child subagent is recorded as a `subagent/catalog` event on its parent's v4 log — and DSH's own `session-controller` reads children exclusively from `subagentCatalog`. A DSH v4 parent session with zero `subagent/catalog` events therefore has **zero children** (the common case for single-agent / pre-delegation sessions — 40/40 real dev-home logs).

Previously, `session-log.mjs::readParentCatalog` / `childSessionCandidates` (and a duplicate bucket-scan branch in `trajectory-diagnose.mjs::loadBucketTree`) treated any log with zero `subagent/catalog` events as a pre-catalog legacy log and fell back to scanning every sibling session in the parent's workspace bucket, causing O(N) log opens and decompression (`N=1000` -> 607 logs / 12.13 MiB; `N=5000` -> 2,940 logs / 62.61 MiB / 2.2s) on every `bsim trace --json`, `bsim check --gate trace|pev`, `diagnoseRun`, and cockpit process poll.

## 可观察断言

- 入口: `packages/bizsim-pack/src/lib/session-log.mjs::childSessionCandidates`, `listChildSubagents`, `packages/bizsim-pack/src/lib/trace.mjs::traceFacts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs::diagnoseRun`
- 看到:
  - A DSH v4 parent log (`session.v4.jsonl` or `session.v4.jsonl.zstd`) with zero `subagent/catalog` events returns `[]` from `childSessionCandidates`, `listChildSubagents`, and `traceFacts().childSessions`, and opens **0** sibling logs in its workspace bucket across `traceFacts`, `listChildSubagents`, and `diagnoseRun` regardless of bucket size `N`.
  - A DSH v4 parent log with `subagent/catalog` events continues to discover strictly its catalogued non-external children by ID (including children in another workspace bucket).
  - A pre-catalog legacy DSH v3 parent log (`session.v3.jsonl` or `session.v3.jsonl.zstd`) with zero `subagent/catalog` events still falls back to its single workspace bucket and discovers its v3 children without scanning unrelated buckets.
- 反例: A corrupt or missing log in a v4 parent directory never falls back to scanning the workspace bucket; a parent absent from the home still discovers nothing.

## What Changes

- `packages/bizsim-pack/src/lib/session-log.mjs`: distinguish format generation (`sessionLogGeneration(log)`) in `readParentCatalog(dir)`; treat DSH v4 logs (`session.v4.jsonl[.zstd]`) and missing-log parent directories as catalog-authoritative (`authoritative: present || isV4`), reserving the parent workspace-bucket fallback strictly for pre-catalog legacy v3 logs (`session.v3.jsonl[.zstd]`) without `subagent/catalog`.
- `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`: remove the duplicate `fs.readdirSync(bucketDir)` fallback in `loadBucketTree` and delegate non-catalog candidate discovery to the single owner `childSessionCandidates`.
- `openspec/specs/run/evidence/spec.md` (via `specs/run/evidence/spec.md`): refine `Child-session discovery is bounded by the parent session` to make DSH v4 strictly catalog-authoritative and scope the parent-bucket fallback explicitly to legacy v3 logs without catalog events.
- Align 4 pre-catalog synthetic test fixtures (`tests/cli/surface.e2e.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`) with real DSH v4 `subagent/catalog` events (and legacy v3 for the `no-catalog` head-filter test), and add a permanent O(1) zero-sibling-open + v3-compat regression test in `tests/lib/evidence/session-log-cost.spec.mjs`.
- 明确不做: No edits to `vendor/dsh/`, no change to `session-log.mjs` public export surface, and no change to `findWorkspaceSessions` orphan discovery.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/evidence`

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`
- Spec delta: `openspec/changes/v4-catalog-authoritative-child-discovery/specs/run/evidence/spec.md`
- Tests: `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`, `tests/cli/surface.e2e.mjs`, `checks/test/suite-census.json`
- Compatibility: Matches DSH `dsh-v0.2.1-rc.5` v4 catalog semantics 1:1 while preserving read-only child discovery for legacy pre-catalog v3 logs.
- Acceptance: New regression RED before fix and GREEN after; `pnpm backlog:prove-red BUG-345-trace-child-discovery-scans-workspace-bucket` RED→GREEN PASS; `pnpm test:spec` PASS; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-345-trace-child-discovery-scans-workspace-bucket`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single contract change aligning child-session discovery with DSH v4's catalog-authoritative invariant and updating `run/evidence` spec.
- not_split_because: The spec delta, `session-log.mjs` single-owner rule, `trajectory-diagnose.mjs` delegation, and v4 fixture alignments are one atomic contract transition.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`
- seam: state
- bounded question: Make DSH v4 parent logs strictly catalog-authoritative for child-session discovery so childless v4 runs stay O(1) independent of workspace bucket size while legacy v3 logs retain single-bucket discovery.
- adjacent contracts: `run/evidence::Trace projection identifies Lead preset and child sessions with portable paths`, `run/evidence::Trajectory diagnosis analyzes a run's session tree read-only`
- evidence seam: `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`, `tests/cli/surface.e2e.mjs`
- not in scope: `vendor/dsh/`, `findWorkspaceSessions` orphan listing, or release tarball re-cut.
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: spec delta reviewed with owner authorization for BUG-345; no protected charter/gate/doctrine edits

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `tests/lib/evidence/session-log-cost.spec.mjs`
- earliest capture layer: `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
