# Proposal: reachability-and-dirty-home

## Why

Following `read-result-and-catch-linter` (1/3) and `strict-null-brand-ratchet` (2/3), runtime error discrimination and core strict-null boundaries are enforced, yet two recurring blind spots remain (`BUG-187, 220, 222, 223`):
1. Upstream validators and downstream client renderers (`Brief`, `ProcessTab`, `Cases`, `SettingsTab`) can drift when an allowed validator branch lacks a matching rendered branch or a rendered failure state is unreachable through real projections.
2. Fresh-case test setup misses legacy upgrade and dirty-home states (`v7`–`v10` bundles, schema-1 `setup.json`, pre-upgrade `cwd`-is-run/blank viewer sessions, and stale dead-PID `.bsim.lock` claims) as well as cross-consumer divergence across CLI, Cockpit, Host, and Gates.

Card: [`2026-11-23-result-types-strict-null-and-reachability`](../../../_backlog/issues/2026-11-23-result-types-strict-null-and-reachability.md).

## 可观察断言

- 入口: `pnpm test` (`tests/lib/cockpit/`, `tests/cli/`, `tests/fixtures/`), `pnpm test:mutants`, and real product commands (`bsim status`, `bsim check`, `bsim doctor`) + Cockpit/Host evaluators.
- 看到: the bidirectional validator↔renderer reachability spec proves Brief/Process/Cases/RunSettings valid inputs pass validators and render expected UI states while failure/degraded states hit dedicated error branches; the cross-consumer dirty-home e2e matrix exercises materialized `legacy-homes` fixtures and shared hostile/valid bundles across CLI, Cockpit, Host, and Gates with consistent classification and zero silent degradation; new wiring mutants in `checks/mutants/run.mjs` kill cleanly.
- 反例: dropping `Cases` `row.error` unreadable handling, breaking Brief `ask.recommended` empty tolerance or unreadable fallback, removing `setup.json` schema-1 compatibility, or silently normalizing symlink/corrupt bundles fails the new suites and wiring mutants.

## What Changes

- Lightweight tracked dirty-home and legacy upgrade fixture corpus under `tests/fixtures/` (covering legacy v7 case bundles, schema-1 `setup.json`, pre-upgrade cwd-is-run/blank viewer session logs, and stale dead-PID `.bsim.lock` claims), registered in `tests/README.md`.
- Bidirectional validator↔renderer reachability suite in `tests/lib/cockpit/` (registered in `tests/lib/README.md`) enumerating Brief, Process, Cases, and RunSettings state/branch spaces across both upstream validators and real client components.
- Cross-consumer differential and dirty-home e2e suite in `tests/cli/` feeding identical valid, corrupt, `null`-JSON, symlink-escaped, and legacy-dirty bundles simultaneously to CLI (`bsim`), Cockpit (`buildProjection`, `processProjection`, `readCases`), Host (`resolveRunForSession`, `webEgressDecision`), and Gates (`checkFinal`, `checkStructure`, `checkAgentPack`).
- `checks/mutants/run.mjs` and `checks/test/suite-census.json`: register the new suites and add wiring mutants exercising reachability and dirty-home checks.
- 明确不做：modifying `packages/bizsim-pack/src/` or `packages/bizsim-pack/scripts/` (`skip_specs: true` — any newly discovered runtime defect is logged as an independent `BUG-*` card via `_backlog/methods/bug-fix.md`), or migrating `document.mjs` / adding grammar Fuzz (deferred to wave 3).

## Capabilities

### New Capabilities

- none: `skip_specs: true` test, fixture, and mutant-only change verifying existing contracts.

### Modified Capabilities

- none: `skip_specs: true` — runtime contracts were established in `read-result-and-catch-linter` (1/3) and `strict-null-brand-ratchet` (2/3).

## Impact

- Owner files: `tests/fixtures/`, `tests/README.md`, `tests/lib/cockpit/`, `tests/lib/README.md`, `tests/cli/`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`.
- Compatibility: zero edits to `packages/bizsim-pack/src/` or runtime behavior (`skip_specs: true`); purely additive fixtures, suites, and wiring mutants.
- Acceptance: AC5, AC6, and AC7 completion for `2026-11-23-result-types-strict-null-and-reachability`.

## Decomposition

- source_issue: `2026-11-23-result-types-strict-null-and-reachability`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Change 1/3 delivered discriminated `ReadResult` and catch/JSON-deref AST enforcement; Change 2/3 delivered `STRICT_FILES` `strictNullChecks` and `@typedef`/`assertNever` boundaries; Change 3/3 (`skip_specs: true`) adds the bidirectional validator↔renderer reachability suite, `legacy-homes` fixtures, cross-consumer differential e2e matrix, and wiring mutants without touching runtime `src/`.
- not_split_because: The reachability spec, cross-consumer differential assertions, and legacy dirty-home corpus verify the same validator-to-consumer alignment goal and close Issue 2 together.
- landing_order: `read-result-and-catch-linter` (1/3) -> `strict-null-brand-ratchet` (2/3) -> `reachability-and-dirty-home` (3/3)

## Change Focus

- primary owner: `checks/mutants/run.mjs` (and new test/fixture suites under `tests/fixtures/`, `tests/lib/cockpit/`, `tests/cli/`)
- seam: gate
- bounded question: Do valid and failure states align bidirectionally between validators and client renderers across Brief/Process/Cases/RunSettings, and do CLI/Cockpit/Host/Gates classify hostile and legacy dirty-home bundles identically without collapsing errors?
- adjacent contracts: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/client/surfaces/`, `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/src/host/`, `packages/bizsim-pack/src/lib/setup-record.mjs`.
- evidence seam: `pnpm test`, `pnpm test:mutants`, `pnpm verify`.
- not in scope: any edits inside `packages/bizsim-pack/src/` or `packages/bizsim-pack/scripts/`, grammar state machine / fuzzing.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/mutants/run.mjs` + `tests/lib/cockpit/` + `tests/cli/` + `tests/fixtures/`
- discovery entry: `pnpm test` (`reachability` + `cross-consumer-dirty-home`) and `pnpm test:mutants`
- earliest capture layer: headless test + mutant suite before commit
